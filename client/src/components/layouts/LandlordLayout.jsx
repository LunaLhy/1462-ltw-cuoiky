import React, { useEffect, useRef, useState } from "react";
import { NavLink, Link, Outlet, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { LandlordBrandLogo } from "../common/LandlordBrandLogo";

// Nested Route Layout cho Chủ trọ có sử dụng <Outlet /> và NavLink active, giống hệt 100% landlord.html
export const LandlordLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const sidebarRef = useRef(null);
  const toggleRef = useRef(null);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sidebarRef.current?.querySelector(".sidebar-nav a")?.focus();
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setSidebarOpen(false);
        toggleRef.current?.focus();
      } else if (event.key === "Tab") {
        const items = Array.from(sidebarRef.current?.querySelectorAll('a[href], button:not([disabled])') || [])
          .filter((element) => element.getClientRects().length > 0);
        if (!items.length) return;
        if (event.shiftKey && document.activeElement === items[0]) {
          event.preventDefault();
          items[items.length - 1].focus();
        } else if (!event.shiftKey && document.activeElement === items[items.length - 1]) {
          event.preventDefault();
          items[0].focus();
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [sidebarOpen]);

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  return (
    <div className="dashboard-body">
      <div className="dashboard-shell">
        <aside ref={sidebarRef} className={`dashboard-sidebar landlord-sidebar ${sidebarOpen ? "is-open" : ""}`}>
          <Link to="/" className="dashboard-brand">
            <LandlordBrandLogo />
          </Link>

          <div className="sidebar-label">Chủ trọ</div>
          <nav className="sidebar-nav">
            <NavLink
              to="/landlord/dashboard"
              className={({ isActive }) => (isActive ? "active" : "")}
            >
              <i className="bi bi-grid-1x2"></i> Tổng quan
            </NavLink>
            <a href="/landlord/dashboard#rooms">
              <i className="bi bi-house-door"></i> Phòng của tôi
            </a>
            <a href="/landlord/dashboard#history">
              <i className="bi bi-clock-history"></i> Lịch sử thuê
            </a>
            <NavLink
              to="/landlord/blocks"
              className={({ isActive }) => (isActive ? "active" : "")}
            >
              <i className="bi bi-buildings"></i> Quản lý dãy trọ
            </NavLink>
            <NavLink
              to="/landlord/rooms"
              className={({ isActive }) => (isActive ? "active" : "")}
            >
              <i className="bi bi-door-open"></i> Phòng &amp; trạng thái
            </NavLink>
            <NavLink
              to="/landlord/contracts"
              className={({ isActive }) => (isActive ? "active" : "")}
            >
              <i className="bi bi-file-earmark-text"></i> Hợp đồng thuê
            </NavLink>
            <NavLink
              to="/landlord/meters"
              className={({ isActive }) => (isActive ? "active" : "")}
            >
              <i className="bi bi-lightning-charge"></i> Chỉ số điện nước
            </NavLink>
            <NavLink
              to="/landlord/invoices"
              className={({ isActive }) => (isActive ? "active" : "")}
            >
              <i className="bi bi-receipt-cutoff"></i> Hóa đơn &amp; thu tiền
            </NavLink>
            <NavLink
              to="/landlord/repairs"
              className={({ isActive }) => (isActive ? "active" : "")}
            >
              <i className="bi bi-tools"></i> Yêu cầu sửa chữa
            </NavLink>
            <NavLink
              to="/landlord/contacts"
              className={({ isActive }) => (isActive ? "active" : "")}
            >
              <i className="bi bi-person-lines-fill"></i> Khách liên hệ
            </NavLink>
            <Link to="/">
              <i className="bi bi-box-arrow-up-right"></i> Trang thuê trọ
            </Link>
          </nav>

          <button
            type="button"
            onClick={handleLogout}
            className="btn btn-outline-light mt-auto"
          >
            <i className="bi bi-box-arrow-right"></i> Đăng xuất
          </button>
        </aside>

        {sidebarOpen && (
          <button
            type="button"
            className="dashboard-sidebar-backdrop"
            aria-label="Đóng menu quản lý"
            onClick={() => {
              setSidebarOpen(false);
              toggleRef.current?.focus();
            }}
          />
        )}

        <main className="dashboard-main">
          <button
            ref={toggleRef}
            type="button"
            className="dashboard-menu-toggle"
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen((open) => !open)}
          >
            <i className={`bi ${sidebarOpen ? "bi-x-lg" : "bi-list"}`} aria-hidden="true" />
            <span>{sidebarOpen ? "Đóng menu" : "Mở menu"}</span>
          </button>
          <header className="dashboard-topbar">
            <div>
              <p className="dashboard-kicker">Khu vực chủ trọ</p>
              <h1>Quản lý phòng trọ</h1>
            </div>
            <div className="dashboard-user">
              <i className="bi bi-person-circle"></i>
              <span id="dashboard-user-name">{user?.name || "Chủ trọ"}</span>
            </div>
          </header>

          <Outlet />
        </main>
      </div>
    </div>
  );
};
