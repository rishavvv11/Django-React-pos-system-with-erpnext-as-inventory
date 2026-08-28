import React, { useEffect, useState, useCallback } from "react";
import client from "../api/client";

function ProductModal({ product, categories, onSave, onClose }) {
  const [name, setName] = useState(product?.name || "");
  const [categoryId, setCategoryId] = useState(product?.category || "");
  const [price, setPrice] = useState(product?.price || 0);
  const [stock, setStock] = useState(product?.stock || 0);
  const [barcode, setBarcode] = useState(product?.barcode || "");
  const [active, setActive] = useState(product ? product.is_active : true);

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl w-[440px] p-6">
        <h3 className="font-bold text-navy mb-1">{product ? "Edit Product" : "New Product (local)"}</h3>
        {product?.erpnext_item_code ? (
          <p className="text-xs bg-amber-50 text-amber-700 border border-amber-200 rounded-lg px-3 py-2 mb-3">
            ℹ Synced from ERPNext (item code: {product.erpnext_item_code}). Price/stock changes here
            will be overwritten on the next sync — edit this item in ERPNext instead.
          </p>
        ) : (
          <p className="text-xs bg-[#E3F8F6] text-[#00695E] border border-[#B7E8E3] rounded-lg px-3 py-2 mb-3">
            ℹ Local-only product — won't sync with ERPNext.
          </p>
        )}

        <label className="text-xs font-semibold text-[#6B7280]">Product Name *</label>
        <input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-[38px] mt-1 mb-3 px-3 border border-[#D1D5DB] rounded-lg" />

        <label className="text-xs font-semibold text-[#6B7280]">Category</label>
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="w-full h-[38px] mt-1 mb-3 px-3 border border-[#D1D5DB] rounded-lg">
          <option value="">— No Category —</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>

        <label className="text-xs font-semibold text-[#6B7280]">Price (Rs)</label>
        <input type="number" value={price} onChange={(e) => setPrice(e.target.value)} className="w-full h-[38px] mt-1 mb-3 px-3 border border-[#D1D5DB] rounded-lg" />

        <label className="text-xs font-semibold text-[#6B7280]">Stock on hand</label>
        <input type="number" value={stock} onChange={(e) => setStock(e.target.value)} className="w-full h-[38px] mt-1 mb-3 px-3 border border-[#D1D5DB] rounded-lg" />

        <label className="text-xs font-semibold text-[#6B7280]">Barcode / SKU (optional)</label>
        <input value={barcode} onChange={(e) => setBarcode(e.target.value)} className="w-full h-[38px] mt-1 mb-3 px-3 border border-[#D1D5DB] rounded-lg" />

        <label className="flex items-center gap-2 text-sm text-[#374151] mb-4">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Active — show in POS
        </label>

        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 h-9 rounded-lg border border-[#D1D5DB] text-sm">Cancel</button>
          <button
            onClick={() => onSave({ name, category: categoryId || null, price: parseFloat(price) || 0, stock: parseInt(stock) || 0, barcode, is_active: active })}
            className="flex-1 h-9 rounded-lg bg-brand hover:bg-brand-dark text-white text-sm font-bold"
          >
            ✓ Save
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ProductsPage() {
  const [tab, setTab] = useState("products");
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [serials, setSerials] = useState([]);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null); // { product } or {} for new
  const [syncStatus, setSyncStatus] = useState("");
  const [syncing, setSyncing] = useState(false);

  const loadAll = useCallback(async () => {
    const [p, c, s] = await Promise.all([
      client.get("/products/"), client.get("/categories/"), client.get("/serials/"),
    ]);
    setProducts(p.data); setCategories(c.data); setSerials(s.data);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const runSync = async () => {
    setSyncing(true);
    try {
      const res = await client.post("/sync/erpnext/");
      setSyncStatus(`Last sync: ${res.data.created} new, ${res.data.updated} updated`);
      loadAll();
    } catch (err) {
      setSyncStatus(`⚠ Sync failed: ${err.response?.data?.detail || "unknown error"}`);
    } finally {
      setSyncing(false);
    }
  };

  const saveProduct = async (payload) => {
    if (modal.product) {
      await client.put(`/products/${modal.product.id}/`, payload);
    } else {
      await client.post("/products/", payload);
    }
    setModal(null);
    loadAll();
  };

  const deleteProduct = async (product) => {
    if (!confirm(`Remove '${product.name}'?`)) return;
    await client.delete(`/products/${product.id}/`);
    loadAll();
  };

  const addCategory = async () => {
    const name = prompt("Category name (e.g. Phones, Chargers, Cases, Audio)");
    if (!name) return;
    await client.post("/categories/", { name });
    loadAll();
  };

  const deleteCategory = async (cat) => {
    if (!confirm(`Delete '${cat.name}'?`)) return;
    try {
      await client.delete(`/categories/${cat.id}/`);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.detail || "Could not delete category.");
    }
  };

  const filteredProducts = products.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="p-6 max-w-[1300px]">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-navy">📱 Products & Stock</h1>
        <div className="flex items-center gap-3">
          <span className="text-xs text-[#64748B]">{syncStatus}</span>
          <button
            onClick={runSync}
            disabled={syncing}
            className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-60"
          >
            🔄 {syncing ? "Syncing…" : "Sync from ERPNext"}
          </button>
        </div>
      </div>

      <div className="flex gap-1 border-b border-[#E2E8F0] mb-4">
        {[["products", "📋 Products"], ["categories", "🏷️ Categories"], ["serials", "📱 Serials / IMEI"]].map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-5 py-2 text-sm font-semibold rounded-t-lg border ${
              tab === k ? "bg-white border-[#E2E8F0] border-b-white text-navy" : "bg-[#F3F4F6] border-transparent text-[#6B7280]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-b-lg rounded-tr-lg p-4">
        {tab === "products" && (
          <>
            <div className="flex justify-between mb-3">
              <input
                value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products..." className="w-[220px] h-9 px-3 border border-[#D1D5DB] rounded-lg text-sm"
              />
              <button onClick={() => setModal({})} className="h-9 px-4 rounded-lg bg-brand hover:bg-brand-dark text-white text-sm font-bold">
                + Add Local Product
              </button>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[#6B7280] text-xs border-b border-[#E2E8F0]">
                  <th className="py-2">Name</th><th>Category</th><th>Price</th><th>Stock</th><th>Source</th><th>Active</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((p) => (
                  <tr key={p.id} className="border-b border-[#F1F4F8]">
                    <td className="py-2.5">{p.name}</td>
                    <td>{p.category_name || "—"}</td>
                    <td>Rs {Number(p.price).toFixed(0)}</td>
                    <td className={p.stock <= 3 ? "text-red-500 font-semibold" : ""}>{p.stock}</td>
                    <td>{p.erpnext_item_code ? "🔗 ERPNext" : "📍 Local"}</td>
                    <td className={p.is_active ? "text-emerald-600" : "text-red-500"}>{p.is_active ? "✓ Yes" : "✗ No"}</td>
                    <td className="space-x-2">
                      <button onClick={() => setModal({ product: p })} className="text-[#00695E] bg-[#E3F8F6] border border-[#B7E8E3] rounded px-2 py-1 text-xs font-semibold">✏️ Edit</button>
                      <button onClick={() => deleteProduct(p)} className="text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1 text-xs font-semibold">Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {tab === "categories" && (
          <>
            <div className="flex justify-between mb-3">
              <p className="text-sm text-[#64748B]">Categories filter products in the POS grid. Synced automatically from ERPNext's Item Group.</p>
              <button onClick={addCategory} className="h-9 px-4 rounded-lg bg-brand hover:bg-brand-dark text-white text-sm font-bold whitespace-nowrap">+ Add Category</button>
            </div>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[#6B7280] text-xs border-b border-[#E2E8F0]"><th className="py-2">Category</th><th>Items</th><th>Actions</th></tr></thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.id} className="border-b border-[#F1F4F8]">
                    <td className="py-2.5">{c.name}</td>
                    <td>{c.item_count} item{c.item_count !== 1 ? "s" : ""}</td>
                    <td><button onClick={() => deleteCategory(c)} className="text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1 text-xs font-semibold">Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {tab === "serials" && (
          <>
            <p className="text-sm text-[#64748B] mb-3">
              One row per physical unit. Synced automatically from ERPNext's Serial No records — add manually only for local-only products.
            </p>
            <p className="text-xs text-[#64748B] mb-3">
              Total units: {serials.length} · In stock: {serials.filter((s) => s.status === "in_stock").length} · Sold: {serials.filter((s) => s.status === "sold").length}
            </p>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[#6B7280] text-xs border-b border-[#E2E8F0]"><th className="py-2">Product</th><th>IMEI / Serial</th><th>Status</th></tr></thead>
              <tbody>
                {serials.map((s) => (
                  <tr key={s.id} className="border-b border-[#F1F4F8]">
                    <td className="py-2.5">{s.product_name}</td>
                    <td>{s.serial_no}</td>
                    <td className={s.status === "in_stock" ? "text-emerald-600" : "text-gray-400"}>
                      {s.status === "in_stock" ? "● In Stock" : "○ Sold"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>

      {modal && (
        <ProductModal product={modal.product} categories={categories} onSave={saveProduct} onClose={() => setModal(null)} />
      )}
    </div>
  );
}
