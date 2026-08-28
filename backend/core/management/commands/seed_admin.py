"""
python manage.py seed_admin
Same behaviour as the desktop app's seed_admin.py / main.py's
_create_admin(): creates the admin Role and a default admin user
(admin / admin123) only if no users exist yet.
"""
from django.core.management.base import BaseCommand
from core.models import Role, User


class Command(BaseCommand):
    help = "Create the admin role + default admin user if none exist."

    def handle(self, *args, **options):
        role, _ = Role.objects.get_or_create(name="admin")
        Role.objects.get_or_create(name="manager")
        Role.objects.get_or_create(name="cashier")

        if User.objects.count() == 0:
            user = User.objects.create_user(
                username="admin", password="admin123",
                full_name="System Administrator", role=role, is_active=True,
            )
            user.is_superuser = True
            user.is_staff = True
            user.save()
            self.stdout.write(self.style.SUCCESS(
                "✓ Default admin created (username: admin  password: admin123) "
                "— change the password after first login!"
            ))
        else:
            self.stdout.write("✓ Users already exist — skipping.")
