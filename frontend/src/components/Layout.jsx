
import React from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import companyLogo from "../assets/company-logo.png";

// Same nav list + role gating as ui/widgets/sidebar_widget.py NAV_ITEMS
const NAV_ITEMS = [
  { icon: "🏠", label: "Dashboard", to: "/dashboard", key: "dashboard", roles: ["admin", "manager"] },
  { icon: "🛒", label: "POS", to: "/pos", key: "pos", roles: ["admin", "manager", "cashier"] },
  { icon: "📱", label: "Products & Stock", to: "/products", key: "products", roles: ["admin", "manager"] },
  { icon: "👥", label: "Employees", to: "/employees", key: "employees", roles: ["admin", "manager"] },
];

const TITLES = {
  "/dashboard": "Dashboard",
  "/pos": "Point of Sale",
  "/products": "Products & Stock",
  "/employees": "Employees",
};

export default function Layout({ children }) {
  const { user, role, logout } = useAuth();
  const location = useLocation();

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-surface">
      {/* Sidebar */}
      <aside className="w-[210px] bg-navy flex flex-col p-3 pt-4 shrink-0">

        {/* Company branding */}
        <div className="bg-[#162032] rounded-lg p-3 mb-4">
          <div className="w-full h-[70px] flex items-center justify-center mb-2">
            <img
              src={companyLogo}
              alt="Expert Mobile Solutions"
              className="max-w-full max-h-[70px] object-contain"
            />
          </div>

          <div className="text-[#00C4B4] text-xs font-black tracking-wide">
            Expert Mobile Solutions Pvt. Ltd.
          </div>

          <div className="text-[#64748B] text-[10px] font-semibold tracking-wide mt-1">
            The White House, Chabahil, Ganesthan Marg
          </div>
        </div>

        <nav className="flex-1 flex flex-col gap-0.5">
          {NAV_ITEMS
            .filter((item) => role === "admin" || item.roles.includes(role))
            .map((item) => (
              <NavLink
                key={item.key}
                to={item.to}
                className={({ isActive }) =>
                  `text-left rounded-lg px-3.5 py-2.5 text-sm ${
                    isActive
                      ? "bg-brand text-white font-bold"
                      : "text-[#A8B8CC] hover:bg-white/5"
                  }`
                }
              >
                {item.icon}&nbsp;&nbsp;{item.label}
              </NavLink>
            ))}
        </nav>

        <button
          onClick={logout}
          className="text-left rounded-lg px-3.5 py-2 text-sm font-semibold bg-[#3F1F1F] text-[#FCA5A5] hover:bg-[#7F1D1D] hover:text-white mb-2"
        >
          ⏻ Logout
        </button>

        <div className="text-[#475569] text-[11px] px-2">
          ● {role[0]?.toUpperCase() + role.slice(1)}
        </div>

        <div className="text-[#3D4E63] text-[9px] px-2 pt-1">
          made by n9 solutions
        </div>
      </aside>

      {/* Main column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-[54px] bg-white border-b border-[#E2E8F0] flex items-center px-6 justify-between shrink-0">
          <div className="text-lg font-bold text-navy">
            {TITLES[location.pathname] || ""}
          </div>

          <div className="flex items-center gap-3 text-sm">
            <span className="text-navy">
              👤 {user?.full_name || user?.username}
            </span>
            <span className="text-[#64748B] text-xs">
              ● {role}
            </span>
          </div>
        </header>

        <main className="flex-1 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

