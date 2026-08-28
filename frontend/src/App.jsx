import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext.jsx";
import Layout from "./components/Layout.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import POSPage from "./pages/POSPage.jsx";
import ProductsPage from "./pages/ProductsPage.jsx";
import EmployeesPage from "./pages/EmployeesPage.jsx";

// Same page permission map as ui/widgets/sidebar_widget.py PAGE_PERMISSIONS
const PAGE_PERMISSIONS = {
  dashboard: ["admin", "manager"],
  pos: ["admin", "manager", "cashier"],
  products: ["admin", "manager"],
  employees: ["admin", "manager"],
};

function Protected({ page, children }) {
  const { user, role } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  const allowed = PAGE_PERMISSIONS[page] || [];
  if (role !== "admin" && !allowed.includes(role)) {
    return <Navigate to="/pos" replace />;
  }
  return children;
}

function AppRoutes() {
  const { user, role } = useAuth();
  const defaultPage = { admin: "/dashboard", manager: "/dashboard", cashier: "/pos" }[role] || "/pos";

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to={defaultPage} replace /> : <LoginPage />} />
      <Route
        path="/"
        element={
          user ? (
            <Layout>
              <Navigate to={defaultPage} replace />
            </Layout>
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />
      <Route
        path="/dashboard"
        element={
          <Protected page="dashboard">
            <Layout><DashboardPage /></Layout>
          </Protected>
        }
      />
      <Route
        path="/pos"
        element={
          <Protected page="pos">
            <Layout><POSPage /></Layout>
          </Protected>
        }
      />
      <Route
        path="/products"
        element={
          <Protected page="products">
            <Layout><ProductsPage /></Layout>
          </Protected>
        }
      />
      <Route
        path="/employees"
        element={
          <Protected page="employees">
            <Layout><EmployeesPage /></Layout>
          </Protected>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}
