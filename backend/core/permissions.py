"""
Role gates — mirrors ui/widgets/sidebar_widget.py's PAGE_PERMISSIONS:
  dashboard: admin, manager
  pos:       admin, manager, cashier
  products:  admin, manager
  employees: admin, manager (admin only for actually creating/deleting users)
"""
from rest_framework.permissions import BasePermission


def _role(user):
    return (getattr(getattr(user, "role", None), "name", "") or "").lower()


class IsAdmin(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and _role(request.user) == "admin"


class IsManagerOrAdmin(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and _role(request.user) in ("admin", "manager")


class IsStaff(BasePermission):
    """Any logged-in role — cashier/manager/admin (POS access)."""
    def has_permission(self, request, view):
        return request.user.is_authenticated and _role(request.user) in ("admin", "manager", "cashier")
