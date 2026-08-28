import React, { useEffect, useState, useMemo, useRef, useCallback } from "react";
import client from "../api/client";
import CameraScannerModal from "../components/CameraScannerModal.jsx";
import companyLogo from "../assets/company-logo.png";

const TAX_RATE = 0.13;

function ProductCard({ product, onAdd }) {
  const outOfStock = product.stock !== null && product.stock <= 0 && !product.is_serialized;
  const low = product.stock !== null && product.stock <= 3;
  return (
    <button
      onClick={() => !outOfStock && onAdd(product)}
      disabled={outOfStock}
      className={`w-[168px] h-[220px] bg-white rounded-xl border border-[#E8EDF3] flex flex-col text-left overflow-hidden ${
        outOfStock ? "opacity-50 cursor-not-allowed" : "hover:shadow-md"
      }`}
    >
      <div className="h-[100px] bg-[#F1F4F8] flex items-center justify-center text-4xl">📦</div>
      <div className="px-2 pt-2 text-xs font-semibold text-navy line-clamp-2 flex-1">{product.name}</div>
      {product.stock !== null && (
        <div className={`px-2 text-[10px] font-semibold ${low ? "text-red-500" : "text-emerald-600"}`}>
          {low ? "⚠ " : ""}{product.stock} in stock
        </div>
      )}
      <div className="bg-navy px-2 py-1.5 flex items-center justify-between mt-1">
        <span className="text-white text-xs font-bold">Rs {Number(product.price).toFixed(0)}</span>
        <span className={`w-6 h-6 rounded-md flex items-center justify-center text-sm font-bold ${
          outOfStock ? "bg-gray-400 text-gray-200" : "bg-brand text-white"
        }`}>
          {outOfStock ? "✕" : "+"}
        </span>
      </div>
    </button>
  );
}

function SerialPickerModal({ product, serials, onPick, onClose }) {
  const [scan, setScan] = useState("");
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl w-[420px] p-6">
        <h3 className="font-bold text-navy mb-1">Which {product.name}?</h3>
        <p className="text-xs text-[#64748B] mb-3">{serials.length} unit(s) in stock. Scan or pick below.</p>
        <input
          autoFocus
          value={scan}
          onChange={(e) => setScan(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              const match = serials.find((s) => s.serial_no === scan.trim());
              if (match) onPick(match);
            }
          }}
          placeholder="🔍 Scan IMEI/Serial barcode…"
          className="w-full h-[38px] px-3 border border-[#D1D5DB] rounded-lg mb-3"
        />
        <div className="max-h-[220px] overflow-auto border border-[#E2E8F0] rounded-lg mb-3">
          {serials.map((s) => (
            <button
              key={s.id}
              onClick={() => onPick(s)}
              className="w-full text-left px-3 py-2 text-sm hover:bg-[#E3F8F6] border-b border-[#F1F4F8] last:border-0"
            >
              📱 {s.serial_no}
            </button>
          ))}
        </div>
        <button onClick={onClose} className="w-full h-[36px] rounded-lg border border-[#D1D5DB] text-sm text-[#374151]">
          Cancel
        </button>
      </div>
    </div>
  );
}

function PaymentModal({ total, onConfirm, onClose }) {
  const [method, setMethod] = useState(null);
  const [cash, setCash] = useState("");
  const change = (parseFloat(cash) || 0) - total;

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl w-[420px] p-7">
        <h3 className="font-bold text-navy text-lg mb-4">Select Payment Method</h3>
        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-4 py-3 flex justify-between mb-4">
          <span className="text-[#64748B] text-sm">Total Amount</span>
          <span className="text-xl font-bold text-navy">Rs {total.toFixed(2)}</span>
        </div>

        {method === "cash" && (
          <div className="mb-4">
            <label className="text-xs font-semibold text-[#64748B]">Cash Tendered</label>
            <input
              autoFocus
              value={cash}
              onChange={(e) => setCash(e.target.value)}
              placeholder={`Min Rs ${total.toFixed(0)}`}
              className="w-full h-[38px] mt-1 px-3 border border-[#D1D5DB] rounded-lg"
            />
            <p className={`text-sm font-bold mt-1 ${change >= 0 ? "text-emerald-600" : "text-red-500"}`}>
              {change >= 0 ? `Change: Rs ${change.toFixed(2)}` : `Short: Rs ${Math.abs(change).toFixed(2)}`}
            </p>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2.5 mb-4">
          <button onClick={() => setMethod("cash")} className="rounded-lg py-3.5 text-white font-bold text-sm bg-emerald-600 hover:bg-emerald-700">💵 Cash</button>
          <button onClick={() => onConfirm("card", total, 0)} className="rounded-lg py-3.5 text-white font-bold text-sm bg-violet-600 hover:bg-violet-700">💳 Card</button>
          <button onClick={() => onConfirm("qr", total, 0)} className="rounded-lg py-3.5 text-white font-bold text-sm bg-amber-600 hover:bg-amber-700">📱 QR/eSewa</button>
        </div>

        {method === "cash" && (
          <button
            disabled={change < 0}
            onClick={() => onConfirm("cash", parseFloat(cash) || total, change)}
            className="w-full h-[42px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:bg-gray-400 mb-2"
          >
            ✓ Confirm Cash Payment
          </button>
        )}
        <button onClick={onClose} className="w-full h-[36px] rounded-lg border border-[#D1D5DB] text-sm text-[#374151]">Cancel</button>
      </div>
    </div>
  );
}

export default function POSPage() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(["All"]);
  const [activeCategory, setActiveCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState("");
  const [phone, setPhone] = useState("");
  const [customer, setCustomer] = useState(null);
  const [customerName, setCustomerName] = useState("");
  const [payOpen, setPayOpen] = useState(false);
  const [serialPicker, setSerialPicker] = useState(null); // { product, serials }
  const [pendingCount, setPendingCount] = useState(0);
  const [banner, setBanner] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [searchHint, setSearchHint] = useState(null); // { type: "serial"|"product"|"none", label }
  const searchRef = useRef(null);

  const loadProducts = useCallback(async () => {
    const res = await client.get("/products/");
    setProducts(res.data);
    const cats = ["All", ...new Set(res.data.filter((p) => p.category_name).map((p) => p.category_name))];
    setCategories(cats);
  }, []);

  const loadPending = useCallback(async () => {
    const res = await client.get("/orders/pending_sync/");
    setPendingCount(res.data.count);
    setBanner(
      res.data.count > 0
        ? `⚠ ${res.data.count} sale${res.data.count !== 1 ? "s" : ""} completed but didn't sync to ERPNext — customer was still served, this just needs retrying.`
        : ""
    );
  }, []);

  useEffect(() => { loadProducts(); loadPending(); }, [loadProducts, loadPending]);

  // Live customer phone lookup — same as POSWindow._on_customer_phone_changed
  useEffect(() => {
    if (phone.trim().length < 7) { setCustomer(null); return; }
    const t = setTimeout(async () => {
      const res = await client.get("/customers/lookup/", { params: { phone: phone.trim() } });
      setCustomer(res.data);
      if (res.data) setCustomerName("");
    }, 300);
    return () => clearTimeout(t);
  }, [phone]);

  const filtered = useMemo(() => {
    const text = search.toLowerCase().trim();
    return products.filter(
      (p) =>
        (activeCategory === "All" || p.category_name === activeCategory) &&
        (!text || p.name.toLowerCase().includes(text) || (p.barcode || "").toLowerCase().includes(text))
    );
  }, [products, activeCategory, search]);

  const addToCart = (product, serial = null) => {
    if (serial) {
      if (cart.some((i) => i.serial_no === serial.serial_no)) return;
      setCart((c) => [...c, {
        product_id: product.id, name: product.name, price: product.price, qty: 1,
        serial_no: serial.serial_no, erpnext_item_code: product.erpnext_item_code,
      }]);
      return;
    }
    if (product.is_serialized) {
      client.get("/serials/available/", { params: { product: product.id } }).then((res) => {
        const serials = res.data;
        if (serials.length === 0) return alert(`'${product.name}' is out of stock.`);
        if (serials.length === 1) return addToCart(product, serials[0]);
        setSerialPicker({ product, serials });
      });
      return;
    }
    setCart((c) => {
      const existing = c.find((i) => i.product_id === product.id && !i.serial_no);
      if (existing) {
        if (product.stock !== null && existing.qty + 1 > product.stock) return c;
        return c.map((i) => (i === existing ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...c, {
        product_id: product.id, name: product.name, price: product.price, qty: 1,
        serial_no: null, erpnext_item_code: product.erpnext_item_code,
      }];
    });
  };

  // Shared code resolver — used by the search box's Enter key AND by
  // the camera scanner, so typing an IMEI and scanning one with the
  // camera both end up adding the exact same line to the cart. Tries
  // an IMEI/serial match first (identifies one exact physical unit),
  // then falls back to a plain product barcode.
  const resolveCode = useCallback(
    async (code) => {
      code = (code || "").trim();
      if (!code) return { ok: false };

      const serialRes = await client.get("/serials/by_code/", { params: { code } });
      if (serialRes.data) {
        const product =
          products.find((p) => p.id === serialRes.data.product) ||
          (await client.get(`/products/${serialRes.data.product}/`)).data;
        if (product) {
          addToCart(product, serialRes.data);
          return { ok: true, type: "serial", label: `${product.name} — IMEI ${serialRes.data.serial_no}` };
        }
      }

      const prodRes = await client.get("/products/by_barcode/", { params: { code } });
      if (prodRes.data) {
        addToCart(prodRes.data);
        return { ok: true, type: "product", label: prodRes.data.name };
      }

      return { ok: false };
    },
    [products, addToCart]
  );

  const onSearchEnter = async () => {
    const code = search.trim();
    if (!code) return;
    const result = await resolveCode(code);
    setSearch("");
    setSearchHint(null);
    if (!result.ok) {
      alert(`No product or IMEI/Serial matches '${code}'.`);
    }
  };

  // Live hint as the cashier types — same idea as the customer-phone
  // lookup: confirm a match before they hit Enter, so a mistyped
  // IMEI is obvious immediately instead of only after submitting.
  useEffect(() => {
    const code = search.trim();
    if (code.length < 4) { setSearchHint(null); return; }
    const t = setTimeout(async () => {
      const serialRes = await client.get("/serials/by_code/", { params: { code } });
      if (serialRes.data) {
        setSearchHint({ type: "serial", label: `📱 IMEI match — ${serialRes.data.serial_no}. Press Enter to add.` });
        return;
      }
      const prodRes = await client.get("/products/by_barcode/", { params: { code } });
      if (prodRes.data) {
        setSearchHint({ type: "product", label: `Barcode match — ${prodRes.data.name}. Press Enter to add.` });
        return;
      }
      setSearchHint({ type: "none", label: "No IMEI/Serial or barcode matches this yet." });
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const handleCameraDetected = useCallback(
    async (code) => {
      setScannerOpen(false);
      const result = await resolveCode(code);
      if (result.ok) {
        setSearchHint({ type: result.type, label: `✓ Scanned: ${result.label}` });
      } else {
        alert(`No product or IMEI/Serial matches the scanned code '${code}'.`);
      }
    },
    [resolveCode]
  );

  const updateQty = (idx, delta) => {
    setCart((c) => {
      const item = c[idx];
      const qty = item.qty + delta;
      if (qty <= 0) return c.filter((_, i) => i !== idx);
      return c.map((it, i) => (i === idx ? { ...it, qty } : it));
    });
  };
  const removeItem = (idx) => setCart((c) => c.filter((_, i) => i !== idx));

  const discountPct = parseFloat(discount) || 0;
  const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const discountAmt = subtotal * discountPct / 100;
  const afterDiscount = subtotal - discountAmt;
  const tax = afterDiscount * TAX_RATE;
  const total = afterDiscount + tax;

  const canPay = cart.length > 0;

  const handlePayNow = () => {
    if (!canPay) return;
    if (phone.trim() && !customer && !customerName.trim()) {
      alert("This phone number hasn't been used before — please enter the customer's name to continue.");
      return;
    }
    setPayOpen(true);
  };

  const confirmPayment = async (method, cashTendered, change) => {
    try {
      const res = await client.post("/checkout/", {
        items: cart.map((i) => ({
          product_id: i.product_id, name: i.name, price: i.price, qty: i.qty,
          erpnext_item_code: i.erpnext_item_code, serial_no: i.serial_no,
        })),
        payment_method: method,
        cash_tendered: cashTendered,
        customer_phone: phone.trim(),
        customer_name: customerName.trim(),
        discount_percent: discountPct,
      });
      const order = res.data;
      setPayOpen(false);

      if (order.erpnext_synced) {
        alert(`✓ Sale Complete\nOrder #${order.order_number}\nTotal: Rs ${order.total.toFixed(2)}\n✓ Synced to ERPNext (${order.erpnext_invoice})`);
      } else {
        alert(`Sale Complete — ERPNext Sync Failed\nOrder #${order.order_number}\nTotal: Rs ${order.total.toFixed(2)}\n\n⚠ The sale is saved and the customer can leave — but it didn't sync to ERPNext:\n(${order.erpnext_sync_error || "unknown reason"})`);
      }

      setCart([]); setDiscount(""); setPhone(""); setCustomerName(""); setCustomer(null);
      loadProducts(); loadPending();
    } catch (err) {
      if (err.response?.status === 409) {
        alert(`Item No Longer Available\n${err.response.data.detail}`);
      } else {
        alert("Sale Failed — Could not complete the sale. Please try again.");
      }
      setPayOpen(false);
    }
  };

  const retrySync = async () => {
    await client.post("/orders/retry_sync/");
    loadPending();
  };

  return (
    <div className="flex h-full">
      {/* LEFT — product browser */}
      <div className="flex-1 flex flex-col p-4 pl-5 min-w-0">
        <div className="flex items-center gap-3 mb-2">
          <h2 className="text-base font-bold text-navy">🛒 New Sale</h2>
          <button onClick={loadProducts} className="w-9 h-9 rounded-lg border border-[#D1D5DB] text-[#374151]">↻</button>
          <input
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && onSearchEnter()}
            placeholder="🔍 Search products, type/scan an IMEI, or scan a barcode…"
            className="flex-1 h-[38px] px-3 border border-[#D1D5DB] rounded-lg"
          />
          <button
            onClick={() => setScannerOpen(true)}
            title="Scan IMEI / barcode with camera"
            className="h-[38px] px-3 rounded-lg bg-navy hover:bg-[#162032] text-white text-sm font-semibold whitespace-nowrap"
          >
            📷 Scan
          </button>
        </div>

        {searchHint && (
          <p
            className={`text-xs mb-2 -mt-1 ${
              searchHint.type === "none" ? "text-[#94A3B8]" : "text-emerald-600 font-medium"
            }`}
          >
            {searchHint.label}
          </p>
        )}

        {banner && (
          <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2 mb-2 flex items-center justify-between gap-3">
            <span className="text-[#92400E] text-xs font-semibold">{banner}</span>
            <button onClick={retrySync} className="h-[30px] px-3 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-white text-xs font-bold whitespace-nowrap">
              ↻ Retry Sync
            </button>
          </div>
        )}

        <div className="flex gap-1 border-b border-[#E2E8F0] mb-3 overflow-x-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-4 py-1.5 text-sm whitespace-nowrap border-b-2 ${
                activeCategory === cat ? "border-brand text-brand font-bold" : "border-transparent text-[#64748B] hover:text-navy"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-auto">
          {filtered.length === 0 ? (
            <p className="text-center text-[#94A3B8] py-16">No products found.<br />Try Products & Stock → Sync from ERPNext.</p>
          ) : (
            <div className="flex flex-wrap gap-3.5">
              {filtered.map((p) => <ProductCard key={p.id} product={p} onAdd={addToCart} />)}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT — cart */}
      <div className="w-[320px] bg-white border-l border-[#E2E8F0] flex flex-col shrink-0">
        <div className="h-[52px] bg-navy flex items-center justify-between px-4">
          <span className="text-white text-sm font-bold">🧾 Current Sale</span>
          <span className="text-[#94A3B8] text-xs">{cart.reduce((s, i) => s + i.qty, 0)} items</span>
        </div>

        <div className="bg-[#F8FAFC] border-b border-[#E2E8F0] px-4 py-2.5">
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="📞 Customer phone (optional)"
            className="w-full h-[36px] px-3 border border-[#D1D5DB] rounded-lg text-sm"
          />
          {phone.trim().length >= 7 && (
            <p className={`text-[11px] font-semibold mt-1 ${customer ? "text-emerald-600" : "text-[#94A3B8]"}`}>
              {customer ? `✓ ${customer.name || "Returning customer"} — ${customer.points} points` : "New customer"}
            </p>
          )}
          {phone.trim().length >= 7 && !customer && (
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer name (new customer)"
              className="w-full h-[34px] mt-1.5 px-3 border border-[#D1D5DB] rounded-lg text-sm"
            />
          )}
        </div>

        <div className="flex-1 overflow-auto">
          {cart.length === 0 ? (
            <p className="text-center text-[#94A3B8] text-sm py-16">Cart is empty<br />Tap a product to add it</p>
          ) : (
            cart.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2 px-3 py-2 border-b border-[#F1F4F8]">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-navy truncate">{item.name}</div>
                  {item.serial_no ? (
                    <div className="text-[11px] text-brand-dark font-semibold">IMEI/Serial: {item.serial_no}</div>
                  ) : (
                    <div className="text-[11px] text-[#94A3B8]">Regular</div>
                  )}
                </div>
                {item.serial_no ? (
                  <span className="text-[11px] text-[#94A3B8] w-14 text-center">1 unit</span>
                ) : (
                  <div className="flex items-center gap-1">
                    <button onClick={() => updateQty(idx, -1)} className="w-6 h-6 rounded bg-[#F1F4F8] text-sm">−</button>
                    <span className="text-sm w-4 text-center">{item.qty}</span>
                    <button onClick={() => updateQty(idx, 1)} className="w-6 h-6 rounded bg-[#F1F4F8] text-sm">+</button>
                  </div>
                )}
                <div className="text-right">
                  <div className="text-sm font-semibold text-navy">Rs {(item.price * item.qty).toFixed(0)}</div>
                  <button onClick={() => removeItem(idx)} className="text-red-400 text-xs">✕</button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="bg-[#F8FAFC] border-t border-[#E2E8F0] px-4 pt-3 pb-2">
          <input
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
            placeholder="Discount % (optional)"
            className="w-full h-[34px] px-3 border border-[#D1D5DB] rounded-lg text-sm mb-2"
          />
          <div className="flex justify-between text-xs text-[#64748B] mb-1">
            <span>Subtotal</span><span className="text-navy font-medium">Rs {subtotal.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-xs text-[#64748B] mb-1">
            <span>Discount</span><span className="text-navy font-medium">- Rs {discountAmt.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-xs text-[#64748B] mb-2">
            <span>Tax (13%)</span><span className="text-navy font-medium">Rs {tax.toFixed(2)}</span>
          </div>
          <div className="border-t border-[#E2E8F0] pt-2 flex justify-between text-sm font-bold text-navy">
            <span>Total</span><span>Rs {total.toFixed(2)}</span>
          </div>
        </div>

        <div className="p-3 space-y-2">
          <button
            onClick={() => { setCart([]); setDiscount(""); }}
            className="w-full h-9 rounded-lg border border-[#D1D5DB] text-sm text-[#374151]"
          >
            🗑 Clear Cart
          </button>
          <button
            onClick={handlePayNow}
            disabled={!canPay}
            className={`w-full h-[46px] rounded-lg font-bold text-white ${canPay ? "bg-brand hover:bg-brand-dark" : "bg-blue-300"}`}
          >
            💳 Pay Now &nbsp; Rs {total.toFixed(2)}
          </button>
        </div>
      </div>

      {serialPicker && (
        <SerialPickerModal
          product={serialPicker.product}
          serials={serialPicker.serials}
          onPick={(s) => { addToCart(serialPicker.product, s); setSerialPicker(null); }}
          onClose={() => setSerialPicker(null)}
        />
      )}

      {payOpen && (
        <PaymentModal total={total} onConfirm={confirmPayment} onClose={() => setPayOpen(false)} />
      )}

      {scannerOpen && (
        <CameraScannerModal
          onDetected={handleCameraDetected}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </div>
  );
}
