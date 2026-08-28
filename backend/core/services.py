"""
Business logic layer — same rules as the desktop app's services/
order_service.py and services/product_service.py, reimplemented
against Django's ORM. Kept as plain functions/classes (not tied to
DRF) so the same logic is reusable from a management command, a
Celery task, etc.
"""
from django.db import transaction
from django.utils import timezone

from .erpnext_client import get_client, ERPNextError
from .models import (
    Order, OrderItem, Customer, ProductSerial, Product, ProductVariant,
    Category,
)

NO_LINKED_ITEMS_ERROR = "No ERPNext-linked items on this order."
TAX_RATE = 0.13


class OrderValidationError(Exception):
    """Raised before any writes — e.g. a scanned IMEI/serial that's no
    longer available. Mirrors order_service.py's exception of the
    same name."""
    pass


def get_customer_by_phone(phone):
    phone = (phone or "").strip()
    if not phone:
        return None
    return Customer.objects.filter(phone=phone).first()


def _get_or_create_customer(phone, name):
    phone = (phone or "").strip()
    if not phone:
        return None
    customer, created = Customer.objects.get_or_create(
        phone=phone, defaults={"name": (name or "").strip() or phone, "points": 0}
    )
    return customer


def _validate_serials_available(cart_items):
    for item in cart_items:
        serial_no = item.get("serial_no")
        if not serial_no:
            continue
        exists = ProductSerial.objects.filter(serial_no=serial_no, status="in_stock").exists()
        if not exists:
            raise OrderValidationError(
                f"'{item.get('name', 'This item')}' (IMEI/Serial {serial_no}) "
                f"is no longer available — it may have just been sold."
            )


def _deduct_variant_stock(product_id, quantity):
    variant = ProductVariant.objects.filter(product_id=product_id).first()
    if variant:
        variant.stock = max(0, (variant.stock or 0) - quantity)
        variant.save(update_fields=["stock"])


def _consume_serial(product_id, serial_no, order_item):
    serial = ProductSerial.objects.filter(
        product_id=product_id, serial_no=serial_no, status="in_stock"
    ).first()
    if serial:
        serial.status = "sold"
        serial.order_item = order_item
        serial.save(update_fields=["status", "order_item"])
    _deduct_variant_stock(product_id, 1)


def add_loyalty_points(customer, total):
    customer.points += int(total / 100)
    customer.save(update_fields=["points"])


@transaction.atomic
def create_order(cart_items, payment_method=None, customer_phone=None, customer_name=None):
    """
    cart_items: list of dicts — product_id, name, price, qty,
    erpnext_item_code (optional), serial_no (optional, qty always 1
    for serialized lines). Mirrors OrderService.create_order exactly.

    Raises OrderValidationError (no writes made) if a scanned serial
    is no longer available.
    """
    _validate_serials_available(cart_items)

    customer = _get_or_create_customer(customer_phone, customer_name)

    order = Order.objects.create(
        order_number=timezone.now().strftime("%Y%m%d%H%M%S%f")[:20],
        order_type="retail_sale",
        status="pending",
        customer=customer,
    )

    subtotal = 0
    erpnext_lines = []

    for item in cart_items:
        subtotal += item["price"] * item["qty"]
        product = Product.objects.get(id=item["product_id"])
        order_item = OrderItem.objects.create(
            order=order, product=product, quantity=item["qty"],
            price=item["price"], serial_no=item.get("serial_no"),
        )
        if item.get("serial_no"):
            _consume_serial(item["product_id"], item["serial_no"], order_item)
        else:
            _deduct_variant_stock(item["product_id"], item["qty"])

        if item.get("erpnext_item_code"):
            erpnext_lines.append({
                "item_code": item["erpnext_item_code"], "qty": item["qty"],
                "rate": item["price"], "serial_no": item.get("serial_no"),
            })

    order.subtotal = subtotal
    order.tax = subtotal * TAX_RATE
    order.total = subtotal + order.tax
    order.status = "completed"
    if payment_method:
        order.order_type = f"retail_sale:{payment_method}"
    order.save()

    if customer:
        try:
            add_loyalty_points(customer, order.total)
        except Exception as e:
            print(f"[OrderService] Loyalty points not added: {e}")

    _push_to_erpnext(order, erpnext_lines)
    return order


def _push_to_erpnext(order, erpnext_lines):
    if not erpnext_lines:
        order.erpnext_synced = False
        order.erpnext_sync_error = NO_LINKED_ITEMS_ERROR
        order.save(update_fields=["erpnext_synced", "erpnext_sync_error"])
        return

    client = get_client()
    if client is None:
        order.erpnext_synced = False
        order.erpnext_sync_error = "ERPNext is not configured."
        order.save(update_fields=["erpnext_synced", "erpnext_sync_error"])
        return

    erpnext_customer = None
    if order.customer:
        try:
            erpnext_customer = client.get_or_create_customer(order.customer.name, order.customer.phone)
        except ERPNextError as e:
            print(f"[OrderService] Customer sync to ERPNext failed, falling back: {e}")

    try:
        invoice_name = client.push_sale_stock_deduction(order, erpnext_lines, erpnext_customer=erpnext_customer)
        order.erpnext_synced = True
        order.erpnext_invoice = invoice_name
        order.erpnext_sync_error = None
    except ERPNextError as e:
        order.erpnext_synced = False
        order.erpnext_sync_error = str(e)[:500]
    order.save()


def retry_pending_sync(limit=20):
    pending = (
        Order.objects.filter(status="completed", erpnext_synced=False)
        .exclude(erpnext_sync_error=NO_LINKED_ITEMS_ERROR)
        .order_by("created_at")[:limit]
    )
    results = []
    for order in pending:
        lines = []
        for oi in order.items.all():
            if oi.product.erpnext_item_code:
                lines.append({
                    "item_code": oi.product.erpnext_item_code, "qty": oi.quantity,
                    "rate": oi.price, "serial_no": oi.serial_no,
                })
        _push_to_erpnext(order, lines)
        results.append({
            "order_number": order.order_number,
            "synced": order.erpnext_synced,
            "error": order.erpnext_sync_error,
        })
    return results


def sync_from_erpnext():
    """Mirrors ProductService.sync_from_erpnext — upserts Product/
    ProductVariant/Category and reconciles ProductSerial rows."""
    client = get_client()
    if client is None:
        raise ERPNextError(
            "ERPNext is not configured. Set ERPNEXT_URL, ERPNEXT_API_KEY "
            "and ERPNEXT_API_SECRET in .env."
        )

    items = client.get_items()
    try:
        serials_by_item = client.get_serial_numbers()
        serial_sync_error = None
    except ERPNextError as e:
        serials_by_item = {}
        serial_sync_error = str(e)

    created, updated, errors = 0, 0, []
    serials_added, serials_marked_sold = 0, 0
    category_cache = {}

    for it in items:
        try:
            cat_name = it["item_group"]
            category = category_cache.get(cat_name)
            if category is None:
                category, _ = Category.objects.get_or_create(name=cat_name)
                category_cache[cat_name] = category

            product, is_new = Product.objects.get_or_create(
                erpnext_item_code=it["item_code"], defaults={"name": it["item_name"]}
            )
            product.name = it["item_name"]
            product.category = category
            product.is_active = True
            product.save()

            variant = product.variants.first()
            if not variant:
                variant = ProductVariant(product=product, name="Standard")
            variant.price = it.get("price") or 0
            if it.get("stock_qty") is not None:
                variant.stock = it["stock_qty"]
            if it.get("image"):
                variant.image_path = it["image"]
            variant.save()

            created += 1 if is_new else 0
            updated += 0 if is_new else 1

            added, marked_sold = _sync_serials(product, serials_by_item.get(it["item_code"], []))
            serials_added += added
            serials_marked_sold += marked_sold
        except Exception as e:
            errors.append(f"{it.get('item_code', '?')}: {e}")

    if serial_sync_error:
        errors.append(f"Serial numbers: {serial_sync_error}")

    return {
        "created": created, "updated": updated, "errors": errors,
        "serials_added": serials_added, "serials_marked_sold": serials_marked_sold,
    }


def _sync_serials(product, erpnext_serials):
    erpnext_set = set(erpnext_serials)
    existing = {s.serial_no: s for s in ProductSerial.objects.filter(product=product)}

    added = 0
    for serial_no in erpnext_set:
        if serial_no not in existing:
            ProductSerial.objects.create(product=product, serial_no=serial_no, status="in_stock")
            added += 1

    marked_sold = 0
    for serial_no, row in existing.items():
        if row.status == "in_stock" and serial_no not in erpnext_set:
            row.status = "sold"
            row.save(update_fields=["status"])
            marked_sold += 1

    return added, marked_sold
