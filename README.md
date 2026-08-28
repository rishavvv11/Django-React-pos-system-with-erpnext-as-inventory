# N9 Mobile Store POS — React + Django port

A web port of the PySide6 desktop POS: same data model, same business
rules (IMEI/serial tracking, ERPNext sync status, loyalty points,
role-based access), rebuilt as a Django REST API + React SPA.

## Mapping from the desktop app

| Desktop (PySide6/SQLAlchemy)              | Web equivalent                                  |
|--------------------------------------------|--------------------------------------------------|
| `models/*.py` (SQLAlchemy)                 | `backend/core/models.py` (Django ORM)            |
| `services/order_service.py`                | `backend/core/services.py` (`create_order`, `retry_pending_sync`) |
| `services/product_service.py`              | `backend/core/services.py` (`sync_from_erpnext`)  |
| `core/erpnext_client.py`                   | `backend/core/erpnext_client.py`                  |
| `core/security.py` (passlib/bcrypt)        | Django's built-in password hashing + SimpleJWT   |
| `ui/windows/login_window.py`               | `frontend/src/pages/LoginPage.jsx`                |
| `ui/windows/dashboard_window.py`           | `frontend/src/pages/DashboardPage.jsx`            |
| `ui/windows/pos_window.py`                 | `frontend/src/pages/POSPage.jsx`                  |
| `ui/windows/product_window.py`             | `frontend/src/pages/ProductsPage.jsx`             |
| `ui/windows/employee_window.py`            | `frontend/src/pages/EmployeesPage.jsx`            |
| `ui/widgets/sidebar_widget.py`             | `frontend/src/components/Layout.jsx`              |
| `main.py` bootstrap (tables/admin seed)    | `python manage.py migrate` + `seed_admin`         |

## Backend setup

```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # fill in DB + ERPNext creds
python manage.py migrate
python manage.py seed_admin      # creates admin/admin123, same as the desktop app
python manage.py runserver
```

API base: `http://localhost:8000/api/`

Key endpoints:
- `POST /api/auth/login/` — JWT login (returns access/refresh + user+role)
- `GET/POST /api/products/`, `/api/categories/`, `/api/serials/`
- `GET /api/serials/available/?product=<id>` — serial picker
- `GET /api/serials/by_code/?code=...` / `GET /api/products/by_barcode/?code=...` — scanner resolution
- `GET /api/customers/lookup/?phone=...` — checkout phone lookup
- `POST /api/checkout/` — completes a sale (same logic as `OrderService.create_order`)
- `GET /api/orders/pending_sync/`, `POST /api/orders/retry_sync/`
- `POST /api/sync/erpnext/` — pulls catalog + serials from ERPNext
- `GET /api/dashboard/summary/`
- `GET/POST/PUT/DELETE /api/users/`, `POST /api/users/{id}/change_password/`

## Frontend setup

```bash
cd frontend
npm install
cp .env.example .env   # VITE_API_URL=http://localhost:8000/api
npm run dev
```

Opens at `http://localhost:5173`. Log in with `admin` / `admin123`
(or whatever `seed_admin` created).

## IMEI search + camera scanning (POS screen)

The POS search box now does three things at once:
- **Type to search** products by name/barcode (as before).
- **Type an IMEI/serial and press Enter** — resolves against
  `/api/serials/by_code/` first (exact physical unit), falling back to
  `/api/products/by_barcode/`. A live hint appears under the box as
  you type (debounced), confirming the match before you hit Enter —
  same idea as the customer-phone lookup on the cart panel.
- **📷 Scan button** — opens a camera modal (`CameraScannerModal.jsx`,
  using `html5-qrcode`) that reads CODE_128/EAN/QR labels via the
  device's camera (prefers the back camera on phones/tablets). A
  detected code is resolved through the same logic as manual entry,
  and the matched item is added straight to the cart.

This is additive to, not a replacement for, a physical USB/Bluetooth
barcode scanner — those still work by typing into the same box and
firing Enter, exactly as before.

Requires HTTPS (or `localhost`) for camera access, per browser
security requirements — `npm run dev`'s `localhost:5173` works out of
the box; a production deployment needs TLS for the scan button to
function.

## What's carried over 1:1

- **IMEI/serial tracking**: `ProductSerial` model, scan-or-pick flow
  in the POS grid, same "already scanned" / "no longer available"
  guards as the desktop app.
- **ERPNext sync**: pull (`sync_from_erpnext`) and push
  (`create_order` → Sales Invoice), with the same
  `erpnext_synced` / `erpnext_invoice` / `erpnext_sync_error` fields
  and the same persistent (not popup) pending-sync banner pattern.
- **Loyalty**: Rs 100 spent = 1 point, phone-number identified.
- **Role gating**: admin / manager / cashier, same page permissions
  as `sidebar_widget.py`'s `PAGE_PERMISSIONS`.
- **Delete guards**: a product with sale history can't be deleted
  (gets deactivated instead); a category with items can't be deleted.

## What's intentionally stubbed / left as TODO

- **Receipt printing**: the desktop app's ESC/POS thermal printer and
  terminal-print fallback don't have a web equivalent here — add a
  browser print stylesheet or a print microservice as needed.
- **PDF invoices**: `invoice_genertor.py`'s ReportLab PDF isn't
  ported; `GET /api/orders/{id}/` has everything needed to generate
  one (e.g. with `weasyprint` or `reportlab` on the Django side, or
  `jspdf` in React).
- **ERPNext REST calls**: `erpnext_client.py` uses the standard
  Frappe REST endpoints but hasn't been tested against a live
  instance — check field names (e.g. `price`, `stock_qty`, `image`
  on `get_items()`) against your ERPNext's actual Item list report.
- **Background auto-sync**: the desktop app's `ERPNEXT_SYNC_INTERVAL`
  timer isn't ported; wire it up with `django-crontab`/Celery beat,
  or a `setInterval` in the React app calling `/api/sync/erpnext/`.
