from django.contrib import admin
from .models import (
    Role, User, Customer, Category, Product, ProductVariant, ProductSerial,
    Order, OrderItem, InventoryItem, Recipe, Employee, Attendance, Expense, AuditLog,
)

admin.site.register(Role)
admin.site.register(User)
admin.site.register(Customer)
admin.site.register(Category)
admin.site.register(Product)
admin.site.register(ProductVariant)
admin.site.register(ProductSerial)
admin.site.register(Order)
admin.site.register(OrderItem)
admin.site.register(InventoryItem)
admin.site.register(Recipe)
admin.site.register(Employee)
admin.site.register(Attendance)
admin.site.register(Expense)
admin.site.register(AuditLog)
