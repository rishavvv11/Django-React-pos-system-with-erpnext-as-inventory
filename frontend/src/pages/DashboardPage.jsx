import React, { useEffect, useState, useCallback } from "react";
import { BarChart, Bar, XAxis, ResponsiveContainer, Tooltip } from "recharts";
import client from "../api/client";

const MEDALS = ["🥇", "🥈", "🥉", "🏅", "🏅", "🏅"];

function StatCard({ icon, title, value, color }) {
  return (
    <div className="bg-white rounded-2xl border border-[#E8EDF3] p-4 flex-1 min-w-[150px]">
      <div className="w-9 h-9 rounded-lg flex items-center justify-center text-lg mb-2"
           style={{ background: `${color}22` }}>
        {icon}
      </div>
      <div className="text-xl font-bold" style={{ color }}>{value}</div>
      <div className="text-[11px] text-[#64748B]">{title}</div>
    </div>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [syncing, setSyncing] = useState(false);

  const load = useCallback(async () => {
    const res = await client.get("/dashboard/summary/");
    setData(res.data);
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  const retrySync = async () => {
    setSyncing(true);
    try {
      await client.post("/orders/retry_sync/");
    } finally {
      setSyncing(false);
      load();
    }
  };

  if (!data) return <div className="p-8 text-[#94A3B8]">Loading…</div>;

  return (
    <div className="p-6 space-y-5 max-w-[1300px]">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-navy">Dashboard</h1>
        <button onClick={load} className="h-[34px] px-4 rounded-lg border border-[#D1D5DB] text-sm text-[#374151] hover:bg-[#E5E7EB]">
          ↻ Refresh
        </button>
      </div>

      {data.pending_sync_count > 0 && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-4 py-2.5 flex items-center justify-between">
          <span className="text-[#92400E] text-sm font-semibold">
            ⚠ {data.pending_sync_count} order{data.pending_sync_count !== 1 ? "s" : ""} completed but didn't sync to ERPNext
          </span>
          <button
            onClick={retrySync}
            disabled={syncing}
            className="h-[30px] px-4 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-white text-xs font-bold disabled:opacity-60"
          >
            {syncing ? "Syncing…" : "↻ Retry Sync"}
          </button>
        </div>
      )}

      <div className="flex gap-3.5 flex-wrap">
        <StatCard icon="💰" title="Today's Sales" value={`Rs ${Number(data.today_sales).toLocaleString()}`} color="#00A99D" />
        <StatCard icon="🛒" title="Today's Orders" value={data.today_orders} color="#10B981" />
        <StatCard icon="📅" title="Month Revenue" value={`Rs ${Number(data.month_sales).toLocaleString()}`} color="#8B5CF6" />
        <StatCard icon="📊" title="Avg Order" value={`Rs ${Number(data.avg_order).toFixed(0)}`} color="#F59E0B" />
        <StatCard icon="⚠️" title="Low Stock" value={data.low_stock_count} color="#EF4444" />
      </div>

      <div className="flex gap-3.5">
        <div className="bg-white rounded-2xl border border-[#E8EDF3] p-4 flex-[2]">
          <div className="text-sm font-bold text-navy mb-2">📈 Weekly Sales (Last 7 Days)</div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={data.weekly_sales}>
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94A3B8" }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v) => `Rs ${v}`} />
              <Bar dataKey="total" fill="#00A99D" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-white rounded-2xl border border-[#E8EDF3] p-4 flex-1">
          <div className="text-sm font-bold text-navy mb-2">🏆 Top Products</div>
          {data.top_products.length === 0 ? (
            <p className="text-[#64748B] text-xs">No sales data yet.</p>
          ) : (
            <ul className="text-[#64748B] text-xs space-y-1.5">
              {data.top_products.map((p, i) => (
                <li key={p.name}>{MEDALS[i]} {p.name} — {p.qty} sold</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#E8EDF3] p-4">
        <div className="text-sm font-bold text-navy mb-3">🕐 Recent Orders</div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[#64748B] text-xs border-b border-[#E8EDF3]">
              <th className="py-2">Order #</th><th>Type</th><th>Items</th><th>Total</th><th>Status</th>
            </tr>
          </thead>
          <tbody>
            {data.recent_orders.map((o) => (
              <tr key={o.id} className="border-b border-[#F1F4F8]">
                <td className="py-2">{o.order_number.slice(-8)}</td>
                <td>{(o.order_type || "—").replace(/_/g, " ")}</td>
                <td>{o.items.length} item{o.items.length !== 1 ? "s" : ""}</td>
                <td>Rs {Number(o.total).toLocaleString()}</td>
                <td className="capitalize">{o.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-white rounded-2xl border border-[#E8EDF3] p-4">
        <div className="text-sm font-bold text-navy mb-3">⚠️ Low Stock Alerts</div>
        {data.low_stock_items.length === 0 ? (
          <p className="text-emerald-600 text-sm">✅ All stock levels OK</p>
        ) : (
          <div className="space-y-2">
            {data.low_stock_items.map((item) => (
              <div key={item.id} className="flex justify-between bg-[#FEF2F2] border border-[#FECACA] rounded-md px-3 py-1.5 text-sm">
                <span className="text-navy">{item.name}</span>
                <span className="text-red-500 font-bold">{item.stock} {item.unit}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
