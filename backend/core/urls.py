from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

from . import views

router = DefaultRouter()
router.register("users", views.UserViewSet, basename="users")
router.register("roles", views.RoleViewSet, basename="roles")
router.register("customers", views.CustomerViewSet, basename="customers")
router.register("categories", views.CategoryViewSet, basename="categories")
router.register("products", views.ProductViewSet, basename="products")
router.register("serials", views.ProductSerialViewSet, basename="serials")
router.register("orders", views.OrderViewSet, basename="orders")
router.register("inventory", views.InventoryItemViewSet, basename="inventory")

urlpatterns = [
    path("auth/login/", views.LoginView.as_view(), name="login"),
    path("auth/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("auth/me/", views.me, name="me"),
    path("checkout/", views.CheckoutView.as_view(), name="checkout"),
    path("sync/erpnext/", views.sync_erpnext, name="sync_erpnext"),
    path("dashboard/summary/", views.dashboard_summary, name="dashboard_summary"),
    path("", include(router.urls)),
]
