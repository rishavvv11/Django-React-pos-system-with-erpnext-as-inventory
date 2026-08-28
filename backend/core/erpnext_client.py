
"""
ERPNext REST client for the Django POS.

Responsibilities:
- Get ERPNext Items
- Get actual stock and warehouse information
- Get selling prices from Item Price
- Get active Serial Numbers
- Get or create customers
- Push POS sales to ERPNext as Sales Invoices
"""

import requests
from django.conf import settings


class ERPNextError(Exception):
    pass


def _configured():
    return bool(
        settings.ERPNEXT_URL
        and settings.ERPNEXT_API_KEY
        and settings.ERPNEXT_API_SECRET
    )


def _headers():
    return {
        "Authorization": (
            f"token {settings.ERPNEXT_API_KEY}:"
            f"{settings.ERPNEXT_API_SECRET}"
        ),
        "Content-Type": "application/json",
    }


class ERPNextClient:

    def __init__(self):
        if not _configured():
            raise ERPNextError(
                "ERPNext is not configured. Set ERPNEXT_URL, "
                "ERPNEXT_API_KEY and ERPNEXT_API_SECRET in .env."
            )

        self.base_url = settings.ERPNEXT_URL.rstrip("/")

    # ============================================================
    # ITEMS + STOCK + WAREHOUSE + PRICE
    # ============================================================

    def get_items(self):
        """
        Get ERPNext Items together with:

        - item_code
        - item_name
        - item_group
        - stock_uom
        - image
        - selling price
        - actual stock
        - warehouse stock breakdown
        """

        try:
            # ----------------------------------------------------
            # 1. GET ITEMS
            # ----------------------------------------------------

            item_resp = requests.get(
                f"{self.base_url}/api/method/frappe.client.get_list",
                params={
                    "doctype": "Item",
                    "fields": (
                        '["name","item_code","item_name",'
                        '"item_group","stock_uom","image"]'
                    ),
                    "limit_page_length": 0,
                },
                headers=_headers(),
                timeout=30,
            )

            item_resp.raise_for_status()

            items = item_resp.json().get("message", [])

            # ----------------------------------------------------
            # 2. GET STOCK FROM BIN
            # ----------------------------------------------------

            stock_resp = requests.get(
                f"{self.base_url}/api/method/frappe.client.get_list",
                params={
                    "doctype": "Bin",
                    "fields": (
                        '["item_code","warehouse",'
                        '"actual_qty","reserved_qty"]'
                    ),
                    "limit_page_length": 0,
                },
                headers=_headers(),
                timeout=30,
            )

            stock_resp.raise_for_status()

            stock_rows = stock_resp.json().get("message", [])

            stock_by_item = {}

            for row in stock_rows:

                item_code = row.get("item_code")

                if not item_code:
                    continue

                warehouse = row.get("warehouse")

                actual_qty = float(
                    row.get("actual_qty") or 0
                )

                reserved_qty = float(
                    row.get("reserved_qty") or 0
                )

                stock_by_item.setdefault(
                    item_code,
                    []
                ).append(
                    {
                        "warehouse": warehouse,
                        "actual_qty": actual_qty,
                        "reserved_qty": reserved_qty,
                    }
                )

            # ----------------------------------------------------
            # 3. GET SELLING PRICES
            # ----------------------------------------------------

            price_resp = requests.get(
                f"{self.base_url}/api/method/frappe.client.get_list",
                params={
                    "doctype": "Item Price",
                    "fields": (
                        '["item_code","price_list",'
                        '"price_list_rate","currency"]'
                    ),
                    "filters": '[["selling","=",1]]',
                    "limit_page_length": 0,
                },
                headers=_headers(),
                timeout=30,
            )

            price_resp.raise_for_status()

            price_rows = price_resp.json().get("message", [])

            configured_price_list = getattr(
                settings,
                "ERPNEXT_PRICE_LIST",
                "Standard Selling",
            )

            price_by_item = {}

            # First preference:
            # configured ERPNext price list
            for row in price_rows:

                item_code = row.get("item_code")

                if not item_code:
                    continue

                if row.get("price_list") == configured_price_list:

                    price_by_item[item_code] = float(
                        row.get("price_list_rate") or 0
                    )

            # ----------------------------------------------------
            # 4. FALLBACK PRICE
            # ----------------------------------------------------
            # If an item doesn't have the configured price list,
            # use another selling price if one exists.

            for row in price_rows:

                item_code = row.get("item_code")

                if not item_code:
                    continue

                if item_code not in price_by_item:

                    price_by_item[item_code] = float(
                        row.get("price_list_rate") or 0
                    )

            # ----------------------------------------------------
            # 5. COMBINE ITEM + STOCK + PRICE
            # ----------------------------------------------------

            result = []

            for item in items:

                item_code = (
                    item.get("item_code")
                    or item.get("name")
                )

                item_name = (
                    item.get("item_name")
                    or item_code
                )

                warehouses = stock_by_item.get(
                    item_code,
                    []
                )

                # Total stock across all warehouses
                total_stock = sum(
                    warehouse["actual_qty"]
                    for warehouse in warehouses
                )

                result.append(
                    {
                        "name": item.get("name"),

                        "item_code": item_code,

                        "item_name": item_name,

                        "item_group": item.get(
                            "item_group"
                        ),

                        "stock_uom": item.get(
                            "stock_uom"
                        ),

                        "image": item.get(
                            "image"
                        ),

                        # ERPNext selling price
                        "price": price_by_item.get(
                            item_code,
                            0
                        ),

                        # Total actual stock
                        "stock_qty": total_stock,

                        # Warehouse-by-warehouse stock
                        "warehouses": warehouses,
                    }
                )

            return result

        except requests.RequestException as e:
            raise ERPNextError(str(e))

    # ============================================================
    # SERIAL NUMBERS
    # ============================================================

    def get_serial_numbers(self):
        """
        Returns:

        {
            "ITEM-CODE": [
                "SERIAL-001",
                "SERIAL-002"
            ]
        }

        Only Active serial numbers are returned.
        """

        try:

            resp = requests.get(
                f"{self.base_url}/api/resource/Serial No",
                params={
                    "filters": (
                        '[["status","=","Active"]]'
                    ),
                    "limit_page_length": 0,
                },
                headers=_headers(),
                timeout=30,
            )

            resp.raise_for_status()

            rows = resp.json().get(
                "data",
                []
            )

            output = {}

            for row in rows:

                item_code = row.get(
                    "item_code"
                )

                serial_no = row.get(
                    "name"
                )

                if not item_code or not serial_no:
                    continue

                output.setdefault(
                    item_code,
                    []
                ).append(
                    serial_no
                )

            return output

        except requests.RequestException as e:
            raise ERPNextError(str(e))

    # ============================================================
    # CUSTOMER
    # ============================================================

    def get_or_create_customer(
        self,
        name,
        phone
    ):
        """
        Find customer by mobile number.
        Create customer if it doesn't exist.
        """

        try:

            # ----------------------------------------------------
            # FIND CUSTOMER
            # ----------------------------------------------------

            resp = requests.get(
                f"{self.base_url}/api/resource/Customer",
                params={
                    "filters": (
                        f'[["mobile_no","=","{phone}"]]'
                    )
                },
                headers=_headers(),
                timeout=15,
            )

            resp.raise_for_status()

            data = resp.json().get(
                "data",
                []
            )

            if data:

                return data[0]["name"]

            # ----------------------------------------------------
            # CREATE CUSTOMER
            # ----------------------------------------------------

            create = requests.post(
                f"{self.base_url}/api/resource/Customer",
                json={
                    "customer_name": (
                        name or phone
                    ),
                    "mobile_no": phone,
                    "customer_group": "Individual",
                    "territory": "All Territories",
                },
                headers=_headers(),
                timeout=15,
            )

            create.raise_for_status()

            return create.json()["data"]["name"]

        except requests.RequestException as e:
            raise ERPNextError(str(e))

    # ============================================================
    # SALES INVOICE + STOCK DEDUCTION
    # ============================================================

    def push_sale_stock_deduction(
        self,
        order,
        lines,
        erpnext_customer=None
    ):
        """
        Creates a Sales Invoice in ERPNext.

        update_stock = 1 means ERPNext will deduct stock.

        Each line can contain:

        item_code
        qty
        rate
        serial_no
        """

        payload = {
            "customer": (
                erpnext_customer
                or settings.ERPNEXT_DEFAULT_CUSTOMER
            ),

            "company": settings.ERPNEXT_COMPANY,

            "update_stock": 1,

            "set_warehouse": settings.ERPNEXT_WAREHOUSE,

            "items": [
                {
                    "item_code": line["item_code"],

                    "qty": line["qty"],

                    "rate": line["rate"],

                    **(
                        {
                            "serial_no": line[
                                "serial_no"
                            ]
                        }
                        if line.get("serial_no")
                        else {}
                    ),
                }
                for line in lines
            ],
        }

        try:

            # ----------------------------------------------------
            # CREATE SALES INVOICE
            # ----------------------------------------------------

            resp = requests.post(
                f"{self.base_url}/api/resource/Sales Invoice",
                json=payload,
                headers=_headers(),
                timeout=30,
            )

            resp.raise_for_status()

            invoice_data = resp.json()["data"]

            invoice_name = invoice_data["name"]

            # ----------------------------------------------------
            # SUBMIT SALES INVOICE
            # ----------------------------------------------------

            submit = requests.put(
                (
                    f"{self.base_url}/api/resource/"
                    f"Sales Invoice/{invoice_name}"
                ),
                json={
                    "docstatus": 1
                },
                headers=_headers(),
                timeout=30,
            )

            submit.raise_for_status()

            return invoice_name

        except requests.RequestException as e:
            raise ERPNextError(str(e))


# ================================================================
# CLIENT FACTORY
# ================================================================

def get_client():

    if not _configured():
        return None

    return ERPNextClient()
