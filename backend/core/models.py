"""
Django ORM models — 1:1 port of the desktop app's SQLAlchemy models
(models/*.py). Field names and relationships are kept identical so
the business logic in services.py reads the same way OrderService /
ProductService / etc. did in the desktop app.
"""
from django.contrib.auth.models import AbstractUser
from django.db import models


class Role(models.Model):
    name = models.CharField(max_length=50, unique=True)  # admin | manager | cashier

    def __str__(self):
        return self.name


class User(AbstractUser):
    """Same shape as models/user.py — username, full_name, role, is_active
    (is_active already exists on AbstractUser)."""
    full_name = models.CharField(max_length=200, blank=True)
    role = models.ForeignKey(Role, null=True, blank=True, on_delete=models.SET_NULL, related_name="users")

    def __str__(self):
        return self.username


class Customer(models.Model):
    """models/customer.py — loyalty points, Rs 100 spent = 1 point."""
    name = models.CharField(max_length=100, blank=True)
    phone = models.CharField(max_length=20, unique=True)
    points = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.name or self.phone} ({self.phone})"


class Category(models.Model):
    name = models.CharField(max_length=100, unique=True)

    def __str__(self):
        return self.name


class Product(models.Model):
    """models/product.py — erpnext_item_code links back to the ERPNext
    Item that is this product's source of truth (nullable for
    local-only products)."""
    name = models.CharField(max_length=200)
    barcode = models.CharField(max_length=100, unique=True, null=True, blank=True)
    description = models.CharField(max_length=500, blank=True)
    category = models.ForeignKey(Category, null=True, blank=True, on_delete=models.SET_NULL, related_name="products")
    is_active = models.BooleanField(default=True)
    erpnext_item_code = models.CharField(max_length=140, unique=True, null=True, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


class ProductVariant(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="variants")
    name = models.CharField(max_length=100, default="Standard")
    price = models.FloatField()
    stock = models.IntegerField(default=0)
    image_path = models.CharField(max_length=255, null=True, blank=True)

    def __str__(self):
        return f"{self.product.name} — {self.name}"


class ProductSerial(models.Model):
    """models/serial.py — one row per physical unit (IMEI/serial),
    mirrored from ERPNext's own Serial No doctype."""
    STATUS_CHOICES = [("in_stock", "In Stock"), ("sold", "Sold")]

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="serials")
    serial_no = models.CharField(max_length=100, unique=True, db_index=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="in_stock")
    order_item = models.OneToOneField(
        "OrderItem", null=True, blank=True, on_delete=models.SET_NULL, related_name="serial"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.serial_no


class Order(models.Model):
    """models/order.py — the retail sale. erpnext_synced/erpnext_invoice/
    erpnext_sync_error track the best-effort push to ERPNext."""
    order_number = models.CharField(max_length=50, unique=True)
    customer = models.ForeignKey(Customer, null=True, blank=True, on_delete=models.SET_NULL, related_name="orders")
    table_number = models.IntegerField(null=True, blank=True)
    order_type = models.CharField(max_length=50, default="retail_sale")
    status = models.CharField(max_length=50, default="pending")
    subtotal = models.FloatField(default=0)
    tax = models.FloatField(default=0)
    total = models.FloatField(default=0)
    erpnext_synced = models.BooleanField(default=False)
    erpnext_invoice = models.CharField(max_length=140, null=True, blank=True)
    erpnext_sync_error = models.CharField(max_length=500, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.order_number


class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="order_items")
    quantity = models.IntegerField(default=1)
    price = models.FloatField()
    serial_no = models.CharField(max_length=100, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.order.order_number} · {self.product.name} x{self.quantity}"


class InventoryItem(models.Model):
    name = models.CharField(max_length=100, unique=True)
    stock = models.FloatField(default=0)
    unit = models.CharField(max_length=20, default="pcs")
    low_stock_alert = models.FloatField(default=5)

    def __str__(self):
        return self.name


class Recipe(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="recipes")
    inventory_item = models.ForeignKey(InventoryItem, on_delete=models.CASCADE, related_name="recipes")
    quantity_needed = models.FloatField()


class Employee(models.Model):
    name = models.CharField(max_length=100)
    role = models.CharField(max_length=50)


class Attendance(models.Model):
    employee_id = models.CharField(max_length=50)
    clock_in = models.DateTimeField(auto_now_add=True)
    clock_out = models.DateTimeField(null=True, blank=True)


class Expense(models.Model):
    title = models.CharField(max_length=100)
    amount = models.FloatField()
    created_at = models.DateTimeField(auto_now_add=True)


class AuditLog(models.Model):
    action = models.CharField(max_length=255)
    username = models.CharField(max_length=150)
    details = models.CharField(max_length=1000, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
