import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import companyLogo from "../assets/company-logo.png";

// Two-panel layout, same copy/structure as ui/windows/login_window.py
export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!username || !password) {
      setError("Please enter username and password");
      return;
    }
    setLoading(true);
    try {
      const user = await login(username, password);
      const role = (user.role_name || "cashier").toLowerCase();
      navigate(role === "cashier" ? "/pos" : "/dashboard");
    } catch (err) {
      const status = err.response?.status;
      if (status === 401) setError("Invalid username or password");
      else setError("Cannot reach the server. Check the API is running.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-screen w-screen">
      {/* Left brand panel */}
      <div className="flex-1 bg-navy flex flex-col items-center justify-center text-center px-10">
        <div className="w-[128px] h-[128px] rounded-full bg-white flex items-center justify-center shadow-xl mb-6 overflow-hidden">
        <img
          src={companyLogo}
          alt="Expert Mobile Solutions"
          className="w-[105px] h-[105px] object-contain"
        />
</div>
        <div className="text-white text-2xl font-bold mb-2">Expert Mobile Solutions Pvt. Ltd.</div>
        <div className="text-[#64748B] text-sm mb-1">The White House, Chabahil, Ganesthan Marg</div>
        <div className="text-[#64748B] text-sm mb-4">Catalog & stock synced with ERPNext</div>
        <div className="text-[#02AEA2] text-xs font-semibold mt-2">🟢 ERPNext Connected</div>
        <div className="text-[#3D4E63] text-[10px] mt-16"> by n9 solutions</div>
      </div>

      {/* Right form panel */}
      <div className="flex-1 bg-surface flex items-center justify-center">
        <form onSubmit={handleSubmit} className="w-[380px] bg-white rounded-2xl shadow-sm px-9 py-10">
          <h1 className="text-xl font-bold text-navy text-center mb-1">Welcome back</h1>
          <p className="text-sm text-[#64748B] text-center mb-6">Sign in to your POS account</p>

          <label className="text-xs font-semibold text-[#6B7280]">Username</label>
          <input
            className="w-full h-[42px] mt-1 mb-4 px-3 border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-brand"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Enter username"
          />

          <label className="text-xs font-semibold text-[#6B7280]">Password</label>
          <input
            type="password"
            className="w-full h-[42px] mt-1 mb-5 px-3 border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-brand"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
          />

          <button
            type="submit"
            disabled={loading}
            className="w-full h-[46px] rounded-xl bg-brand hover:bg-brand-dark text-white font-bold disabled:opacity-60"
          >
            {loading ? "Signing in…" : "Sign In"}
          </button>

          {error && <p className="text-center text-red-500 text-xs mt-3">⚠ {error}</p>}
        </form>
      </div>
    </div>
  );
}
