from django.contrib.auth.hashers import make_password
from rest_framework import serializers

from .models import (
    Role, User, Customer, Category, Product, ProductVariant, ProductSerial,
    Order, OrderItem, InventoryItem, Employee, Attendance, Expense,
)


class RoleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Role
        fields = ["id", "name"]


class UserSerializer(serializers.ModelSerializer):
    role_name = serializers.CharField(source="role.name", read_only=True)
    password = serializers.CharField(write_only=True, required=False, min_length=4)

    class Meta:
        model = User
        fields = ["id", "username", "full_name", "role", "role_name", "is_active", "password", "date_joined"]

    def create(self, validated_data):
        password = validated_data.pop("password")
        validated_data["password"] = make_password(password)
        return super().create(validated_data)

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        if password:
            instance.password = make_password(password)
        return super().update(instance, validated_data)


class ChangePasswordSerializer(serializers.Serializer):
    new_password = serializers.CharField(min_length=4)


class CustomerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Customer
        fields = ["id", "name", "phone", "points", "created_at"]


class CategorySerializer(serializers.ModelSerializer):
    item_count = serializers.IntegerField(source="products.count", read_only=True)

    class Meta:
        model = Category
        fields = ["id", "name", "item_count"]


class ProductVariantSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductVariant
        fields = ["id", "name", "price", "stock", "image_path"]


class ProductSerializer(serializers.ModelSerializer):
    variants = ProductVariantSerializer(many=True, read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True, default=None)
    price = serializers.SerializerMethodField()
    stock = serializers.SerializerMethodField()
    is_serialized = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id", "name", "barcode", "description", "category", "category_name",
            "is_active", "erpnext_item_code", "variants", "price", "stock", "is_serialized",
        ]

    def get_price(self, obj):
        v = obj.variants.first()
        return v.price if v else 0

    def get_stock(self, obj):
        v = obj.variants.first()
        return v.stock if v else 0

    def get_is_serialized(self, obj):
        return obj.serials.exists()


class ProductWriteSerializer(serializers.Serializer):
    """Flat payload used by the Add/Edit Product dialog equivalent —
    mirrors ProductDialog in product_window.py (name/category/price/
    stock/barcode/active all on one form)."""
    name = serializers.CharField()
    category = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all(), required=False, allow_null=True)
    price = serializers.FloatField()
    stock = serializers.IntegerField()
    barcode = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    is_active = serializers.BooleanField(default=True)


class ProductSerialSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)

    class Meta:
        model = ProductSerial
        fields = ["id", "product", "product_name", "serial_no", "status"]


class OrderItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)

    class Meta:
        model = OrderItem
        fields = ["id", "product", "product_name", "quantity", "price", "serial_no"]


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    customer_name = serializers.CharField(source="customer.name", read_only=True, default=None)
    customer_phone = serializers.CharField(source="customer.phone", read_only=True, default=None)

    class Meta:
        model = Order
        fields = [
            "id", "order_number", "customer", "customer_name", "customer_phone",
            "order_type", "status", "subtotal", "tax", "total",
            "erpnext_synced", "erpnext_invoice", "erpnext_sync_error",
            "items", "created_at",
        ]


class CheckoutLineSerializer(serializers.Serializer):
    """One cart line from the React POS screen — mirrors the dict shape
    OrderService.create_order expects."""
    product_id = serializers.IntegerField()
    name = serializers.CharField()
    price = serializers.FloatField()
    qty = serializers.IntegerField(min_value=1)
    erpnext_item_code = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    serial_no = serializers.CharField(required=False, allow_null=True, allow_blank=True)


class CheckoutSerializer(serializers.Serializer):
    items = CheckoutLineSerializer(many=True)
    payment_method = serializers.ChoiceField(choices=["cash", "card", "qr"])
    cash_tendered = serializers.FloatField(required=False)
    customer_phone = serializers.CharField(required=False, allow_blank=True)
    customer_name = serializers.CharField(required=False, allow_blank=True)
    discount_percent = serializers.FloatField(required=False, default=0)


class InventoryItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = InventoryItem
        fields = ["id", "name", "stock", "unit", "low_stock_alert"]


class EmployeeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Employee
        fields = ["id", "name", "role"]


class ExpenseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Expense
        fields = ["id", "title", "amount", "created_at"]
