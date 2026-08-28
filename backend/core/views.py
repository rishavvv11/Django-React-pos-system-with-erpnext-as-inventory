from datetime import timedelta

from django.contrib.auth.hashers import make_password
from django.db.models import Sum, Count, F
from django.db.models.functions import TruncDate
from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.decorators import api_view, permission_classes, action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from . import services
from .erpnext_client import ERPNextError
from .models import (
    Role, User, Customer, Category, Product, ProductVariant, ProductSerial,
    Order, OrderItem, InventoryItem, Employee, Attendance, Expense,
)
from .permissions import IsAdmin, IsManagerOrAdmin, IsStaff
from .serializers import (
    RoleSerializer, UserSerializer, ChangePasswordSerializer, CustomerSerializer,
    CategorySerializer, ProductSerializer, ProductWriteSerializer,
    ProductSerialSerializer, OrderSerializer, CheckoutSerializer,
    InventoryItemSerializer, EmployeeSerializer, ExpenseSerializer,
)


# ── Auth ─────────────────────────────────────────────────────────────

class LoginSerializer(TokenObtainPairSerializer):
    """Same behaviour as auth_service.py's AuthService.authenticate,
    plus embeds the user's role in the token response so the React
    app can route/gate on it immediately after login (see
    login_window.py -> main_window.py role handoff)."""
    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = UserSerializer(self.user).data
        return data


class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def me(request):
    return Response(UserSerializer(request.user).data)


# ── Users / Employees (EmployeeWindow) ──────────────────────────────

class UserViewSet(viewsets.ModelViewSet):
    """Add/edit/delete accounts — mirrors add_user_dialog.py + the
    edit/delete actions in employee_window.py. List/retrieve open to
    managers+; create/update/delete admin-only, matching the desktop
    sidebar's "Add User" gating."""
    queryset = User.objects.select_related("role").order_by("full_name")
    serializer_class = UserSerializer

    def get_permissions(self):
        if self.action in ("create", "destroy"):
            return [IsAdmin()]
        return [IsManagerOrAdmin()]

    def destroy(self, request, *args, **kwargs):
        user = self.get_object()
        if user.id == request.user.id:
            return Response({"detail": "Cannot delete your own account."}, status=400)
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=["post"], permission_classes=[IsAdmin])
    def change_password(self, request, pk=None):
        user = self.get_object()
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user.password = make_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        return Response({"detail": "Password updated."})


class RoleViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Role.objects.all()
    serializer_class = RoleSerializer
    permission_classes = [IsAuthenticated]


# ── Customers (checkout phone lookup / loyalty) ─────────────────────

class CustomerViewSet(viewsets.ModelViewSet):
    queryset = Customer.objects.all().order_by("-created_at")
    serializer_class = CustomerSerializer
    permission_classes = [IsStaff]

    @action(detail=False, methods=["get"])
    def lookup(self, request):
        """GET /api/customers/lookup/?phone=... — same live lookup as
        POSWindow._on_customer_phone_changed."""
        phone = request.query_params.get("phone", "").strip()
        customer = services.get_customer_by_phone(phone)
        if not customer:
            return Response(None, status=200)
        return Response(CustomerSerializer(customer).data)


# ── Categories / Products / Serials (ProductWindow) ─────────────────

class CategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.all().order_by("name")
    serializer_class = CategorySerializer
    permission_classes = [IsManagerOrAdmin]

    def destroy(self, request, *args, **kwargs):
        cat = self.get_object()
        count = cat.products.count()
        if count:
            return Response(
                {"detail": f"'{cat.name}' has {count} item(s). Reassign or delete them first."},
                status=400,
            )
        return super().destroy(request, *args, **kwargs)


class ProductViewSet(viewsets.ModelViewSet):
    """Read access for POS (any staff); write access manager/admin
    only, same as sidebar_widget.py PAGE_PERMISSIONS['products']."""
    queryset = Product.objects.select_related("category").prefetch_related("variants").order_by("name")
    serializer_class = ProductSerializer

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [IsStaff()]
        return [IsManagerOrAdmin()]

    def create(self, request, *args, **kwargs):
        s = ProductWriteSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        if d.get("barcode") and Product.objects.filter(barcode=d["barcode"]).exists():
            return Response({"detail": f"Barcode '{d['barcode']}' already exists."}, status=400)
        product = Product.objects.create(
            name=d["name"], barcode=d.get("barcode") or None,
            category=d.get("category"), is_active=d["is_active"],
        )
        ProductVariant.objects.create(product=product, name="Standard", price=d["price"], stock=d["stock"])
        return Response(ProductSerializer(product).data, status=201)

    def update(self, request, *args, **kwargs):
        product = self.get_object()
        s = ProductWriteSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        product.name = d["name"]
        product.barcode = d.get("barcode") or None
        product.category = d.get("category")
        product.is_active = d["is_active"]
        product.save()
        variant = product.variants.first()
        if variant:
            variant.price = d["price"]
            variant.stock = d["stock"]
            variant.save()
        else:
            ProductVariant.objects.create(product=product, name="Standard", price=d["price"], stock=d["stock"])
        return Response(ProductSerializer(product).data)

    def destroy(self, request, *args, **kwargs):
        """Same guard as ProductWindow._delete_product: a product with
        sale history can't be hard-deleted (OrderItem.product is
        PROTECT) — offer to deactivate instead."""
        product = self.get_object()
        has_sales = OrderItem.objects.filter(product=product).exists()
        if has_sales:
            product.is_active = False
            product.save(update_fields=["is_active"])
            return Response(
                {"detail": "Product has sale history — deactivated instead of deleted.",
                 "deactivated": True},
                status=200,
            )
        return super().destroy(request, *args, **kwargs)

    @action(detail=False, methods=["get"])
    def by_barcode(self, request):
        code = request.query_params.get("code", "").strip()
        product = Product.objects.filter(barcode=code).first()
        if not product:
            return Response(None, status=200)
        return Response(ProductSerializer(product).data)


class ProductSerialViewSet(viewsets.ModelViewSet):
    queryset = ProductSerial.objects.select_related("product").order_by("product__name", "-created_at")
    serializer_class = ProductSerialSerializer
    permission_classes = [IsManagerOrAdmin]

    @action(detail=False, methods=["get"], permission_classes=[IsStaff])
    def available(self, request):
        """GET /api/serials/available/?product=<id> — powers
        SerialPickerDialog / _add_serialized_product."""
        product_id = request.query_params.get("product")
        qs = self.queryset.filter(status="in_stock")
        if product_id:
            qs = qs.filter(product_id=product_id)
        return Response(ProductSerialSerializer(qs, many=True).data)

    @action(detail=False, methods=["get"], permission_classes=[IsStaff])
    def by_code(self, request):
        """GET /api/serials/by_code/?code=... — barcode/IMEI scan
        resolution, same priority order as POSWindow._on_search_enter."""
        code = request.query_params.get("code", "").strip()
        serial = ProductSerial.objects.filter(serial_no=code, status="in_stock").select_related("product").first()
        if not serial:
            return Response(None, status=200)
        return Response(ProductSerialSerializer(serial).data)


# ── ERPNext sync (ProductWindow "Sync from ERPNext" button) ─────────

@api_view(["POST"])
@permission_classes([IsManagerOrAdmin])
def sync_erpnext(request):
    try:
        result = services.sync_from_erpnext()
    except ERPNextError as e:
        return Response({"detail": str(e)}, status=400)
    return Response(result)


# ── Orders / Checkout (POSWindow "Pay Now") ─────────────────────────

class OrderViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Order.objects.select_related("customer").prefetch_related("items__product").order_by("-created_at")
    serializer_class = OrderSerializer
    permission_classes = [IsStaff]

    @action(detail=False, methods=["get"])
    def pending_sync(self, request):
        pending = self.get_queryset().filter(status="completed", erpnext_synced=False).exclude(
            erpnext_sync_error=services.NO_LINKED_ITEMS_ERROR
        )
        return Response({"count": pending.count(), "orders": OrderSerializer(pending, many=True).data})

    @action(detail=False, methods=["post"])
    def retry_sync(self, request):
        results = services.retry_pending_sync()
        return Response({"results": results})


class CheckoutView(APIView):
    """POST /api/checkout/ — the web equivalent of POSWindow._pay_now
    -> OrderService.create_order. Applies the discount to compute
    server-side pricing (same rule as billing_service.py: 13% tax on
    the post-discount subtotal), then delegates to services.create_order
    for the actual write + stock deduction + ERPNext push."""
    permission_classes = [IsStaff]

    def post(self, request):
        s = CheckoutSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data

        discount_pct = d.get("discount_percent") or 0
        cart_items = []
        for line in d["items"]:
            price = line["price"]
            if discount_pct:
                price = round(price * (1 - discount_pct / 100), 2)
            cart_items.append({
                "product_id": line["product_id"], "name": line["name"],
                "price": price, "qty": line["qty"],
                "erpnext_item_code": line.get("erpnext_item_code"),
                "serial_no": line.get("serial_no"),
            })

        try:
            order = services.create_order(
                cart_items=cart_items,
                payment_method=d["payment_method"],
                customer_phone=d.get("customer_phone", ""),
                customer_name=d.get("customer_name", ""),
            )
        except services.OrderValidationError as e:
            return Response({"detail": str(e)}, status=409)
        except Exception as e:
            return Response({"detail": f"Sale failed: {e}"}, status=400)

        change = 0
        if d["payment_method"] == "cash" and d.get("cash_tendered"):
            change = round(d["cash_tendered"] - order.total, 2)

        payload = OrderSerializer(order).data
        payload["change"] = change
        return Response(payload, status=201)


# ── Inventory (InventoryWindow) ──────────────────────────────────────

class InventoryItemViewSet(viewsets.ModelViewSet):
    queryset = InventoryItem.objects.all().order_by("name")
    serializer_class = InventoryItemSerializer
    permission_classes = [IsManagerOrAdmin]


# ── Dashboard (DashboardWindow) ──────────────────────────────────────

@api_view(["GET"])
@permission_classes([IsManagerOrAdmin])
def dashboard_summary(request):
    today = timezone.now().date()
    month_start = today.replace(day=1)

    completed = Order.objects.filter(status="completed")
    today_orders_qs = completed.filter(created_at__date=today)
    today_sales = today_orders_qs.aggregate(s=Sum("total"))["s"] or 0
    today_count = today_orders_qs.count()
    month_sales = completed.filter(created_at__date__gte=month_start).aggregate(s=Sum("total"))["s"] or 0
    total_sales = completed.aggregate(s=Sum("total"))["s"] or 0
    total_orders = completed.count()
    avg_order = (total_sales / total_orders) if total_orders else 0

    weekly = []
    for i in range(6, -1, -1):
        day = today - timedelta(days=i)
        total = completed.filter(created_at__date=day).aggregate(s=Sum("total"))["s"] or 0
        weekly.append({"label": day.strftime("%a"), "total": float(total)})

    top_products = (
        OrderItem.objects.filter(order__status="completed")
        .values("product__name")
        .annotate(qty=Sum("quantity"))
        .order_by("-qty")[:6]
    )

    low_stock = InventoryItem.objects.filter(stock__lte=F("low_stock_alert"))

    recent_orders = completed.order_by("-created_at")[:20]

    pending_sync = completed.filter(erpnext_synced=False).exclude(
        erpnext_sync_error=services.NO_LINKED_ITEMS_ERROR
    ).count()

    return Response({
        "today_sales": today_sales, "today_orders": today_count,
        "month_sales": month_sales, "avg_order": avg_order,
        "low_stock_count": low_stock.count(),
        "weekly_sales": weekly,
        "top_products": [{"name": r["product__name"], "qty": r["qty"]} for r in top_products],
        "low_stock_items": InventoryItemSerializer(low_stock, many=True).data,
        "recent_orders": OrderSerializer(recent_orders, many=True).data,
        "pending_sync_count": pending_sync,
    })
