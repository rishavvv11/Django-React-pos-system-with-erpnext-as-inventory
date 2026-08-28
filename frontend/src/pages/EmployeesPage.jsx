import React, { useEffect, useState, useCallback } from "react";
import client from "../api/client";
import { useAuth } from "../context/AuthContext.jsx";

const ROLE_COLORS = {
  admin: "bg-amber-100 text-amber-700",
  manager: "bg-violet-100 text-violet-700",
  cashier: "bg-[#CFF2EE] text-[#00695E]",
};

function UserModal({ user, roles, onSave, onClose }) {
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [username, setUsername] = useState(user?.username || "");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState(user?.role || roles.find((r) => r.name === "cashier")?.id || "");
  const [active, setActive] = useState(user ? user.is_active : true);

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl w-[440px] p-7">
        <h3 className="font-bold text-navy text-lg mb-1">{user ? `Edit User: ${user.username}` : "Create New User Account"}</h3>
        <p className="text-xs text-[#64748B] mb-4">Assign a role to control what this user can access.</p>

        <label className="text-xs font-semibold text-[#6B7280]">Full Name</label>
        <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full h-[38px] mt-1 mb-3 px-3 border border-[#D1D5DB] rounded-lg" />

        <label className="text-xs font-semibold text-[#6B7280]">Username</label>
        <input value={username} onChange={(e) => setUsername(e.target.value)} className="w-full h-[38px] mt-1 mb-3 px-3 border border-[#D1D5DB] rounded-lg" />

        <label className="text-xs font-semibold text-[#6B7280]">{user ? "New Password (leave blank to keep current)" : "Password"}</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Min 4 characters" className="w-full h-[38px] mt-1 mb-3 px-3 border border-[#D1D5DB] rounded-lg" />

        <label className="text-xs font-semibold text-[#6B7280]">Role</label>
        <select value={roleId} onChange={(e) => setRoleId(e.target.value)} className="w-full h-[38px] mt-1 mb-4 px-3 border border-[#D1D5DB] rounded-lg">
          {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>

        <label className="flex items-center gap-2 text-sm text-[#374151] mb-5">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Active — user can log in
        </label>

        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 h-9 rounded-lg border border-[#D1D5DB] text-sm">Cancel</button>
          <button
            onClick={() => onSave({ full_name: fullName, username, role: roleId, is_active: active, ...(password ? { password } : {}) })}
            className="flex-1 h-9 rounded-lg bg-brand hover:bg-brand-dark text-white text-sm font-bold"
          >
            ✓ Save
          </button>
        </div>
      </div>
    </div>
  );
}

export default function EmployeesPage() {
  const { user: currentUser, role } = useAuth();
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);

  const loadAll = useCallback(async () => {
    const [u, r] = await Promise.all([client.get("/users/"), client.get("/roles/")]);
    setUsers(u.data); setRoles(r.data);
  }, []);
  useEffect(() => { loadAll(); }, [loadAll]);

  const save = async (payload) => {
    if (modal.user) {
      await client.put(`/users/${modal.user.id}/`, payload);
    } else {
      if (!payload.password) return alert("Password is required for a new user.");
      await client.post("/users/", payload);
    }
    setModal(null);
    loadAll();
  };

  const remove = async (u) => {
    if (u.username === currentUser?.username) return alert("You cannot delete your own account.");
    if (!confirm(`Remove '${u.full_name || u.username}'? This cannot be undone.`)) return;
    await client.delete(`/users/${u.id}/`);
    loadAll();
  };

  const changePassword = async (u) => {
    const pw = prompt(`New password for ${u.username} (min 4 characters):`);
    if (!pw) return;
    if (pw.length < 4) return alert("Password must be at least 4 characters.");
    await client.post(`/users/${u.id}/change_password/`, { new_password: pw });
    alert("Password updated.");
  };

  const filtered = users.filter(
    (u) => u.full_name?.toLowerCase().includes(search.toLowerCase()) || u.username.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6 max-w-[1200px]">
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-xl font-bold text-navy">👥 Employee Accounts</h1>
        <div className="flex items-center gap-3">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or username..." className="w-[240px] h-9 px-3 border border-[#D1D5DB] rounded-lg text-sm" />
          {role === "admin" && (
            <button onClick={() => setModal({})} className="h-9 px-4 rounded-lg bg-brand hover:bg-brand-dark text-white text-sm font-bold whitespace-nowrap">+ Add User</button>
          )}
        </div>
      </div>
      <p className="text-xs text-[#64748B] mb-4">
        Total: {users.length} · Active: {users.filter((u) => u.is_active).length} · Inactive: {users.filter((u) => !u.is_active).length}
      </p>

      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[#6B7280] text-xs border-b border-[#E2E8F0]">
              <th className="py-2 px-3">Full Name</th><th>Username</th><th>Role</th><th>Status</th><th className="px-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((u) => {
              const isMe = u.username === currentUser?.username;
              const roleColor = ROLE_COLORS[u.role_name] || "bg-gray-100 text-gray-600";
              return (
                <tr key={u.id} className="border-b border-[#F1F4F8]">
                  <td className="py-2.5 px-3">{u.full_name || "—"}</td>
                  <td className="text-[#64748B]">@{u.username}</td>
                  <td><span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${roleColor}`}>{u.role_name}</span></td>
                  <td className={u.is_active ? "text-emerald-600" : "text-gray-400"}>
                    {u.is_active ? "● Active" : "○ Inactive"}{isMe ? " (you)" : ""}
                  </td>
                  <td className="px-3 space-x-2">
                    <button onClick={() => setModal({ user: u })} className="text-[#00695E] bg-[#E3F8F6] border border-[#93C5FD] rounded px-2 py-1 text-xs font-semibold">✏️ Edit</button>
                    <button onClick={() => changePassword(u)} className="text-orange-700 bg-orange-50 border border-orange-300 rounded px-2 py-1 text-xs font-semibold">🔑 Password</button>
                    <button
                      onClick={() => remove(u)}
                      disabled={isMe}
                      className={`rounded px-2 py-1 text-xs font-semibold border ${isMe ? "text-gray-400 bg-gray-100 border-gray-200" : "text-red-600 bg-red-50 border-red-300"}`}
                    >
                      🗑 Remove
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {modal && <UserModal user={modal.user} roles={roles} onSave={save} onClose={() => setModal(null)} />}
    </div>
  );
}
