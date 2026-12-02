import React, { useState, useEffect, useRef } from "react";
import { NavLink, Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useTheme } from "../../contexts/ThemeContext";
import { BrandLogo } from "./BrandLogo";

export const Header = ({ onToggleChat }) => {
  const { user, isAuthenticated, openAuthModal, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const dropdownRef = useRef(null);
  const menuButtonRef = useRef(null);
  const navigationRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setMobileMenuOpen(false);
    setSupportOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    navigationRef.current?.querySelector(".nav-link")?.focus();
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
      } else if (event.key === "Tab") {
        const focusable = Array.from(
          navigationRef.current?.querySelectorAll('a[href], button:not([disabled])') || []
        ).filter((element) => element.getClientRects().length > 0);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileMenuOpen]);

  // Đóng dropdown khi click ra ngoài (useEffect có cleanup listener - Tiêu chí 4)
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, []);

  const getUserRole = (u) => {
    if (!u) return "guest";
    if (u.role) return u.role;
    if (u.email === "Vu69@gmail.com") return "admin";
    if (u.email === "landlord@example.com") return "landlord";
    return "user";
  };

  const role = getUserRole(user);
  const name = user?.name || "Người dùng";
  const letter = name.trim().charAt(0).toUpperCase() || "A";
  const roleLabels = {
    admin: "Quản trị viên",
    landlord: "Chủ trọ",
    user: "Người thuê",
  };

  const handleLogout = () => {
    if (window.confirm("Bạn có chắc chắn muốn đăng xuất không?")) {
      setDropdownOpen(false);
      logout();
      navigate("/");
    }
  };

  const handleToggleChat = (e) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    if (typeof onToggleChat === "function") {
      onToggleChat();
    } else {
      window.dispatchEvent(new CustomEvent("toggle-ai-chat"));
    }
  };

  return (
    <header className={mobileMenuOpen ? "mobile-menu-active" : ""}>
      <div className="navbar navbar-expand-lg app-navbar">
        <BrandLogo variant="light" className="navbar-brand" />

        <button
          ref={menuButtonRef}
          type="button"
          className="mobile-menu-toggle"
          aria-label={mobileMenuOpen ? "Đóng menu điều hướng" : "Mở menu điều hướng"}
          aria-expanded={mobileMenuOpen}
          aria-controls="primary-navigation"
          onClick={() => setMobileMenuOpen((open) => !open)}
        >
          <i className={`bi ${mobileMenuOpen ? "bi-x-lg" : "bi-list"}`} aria-hidden="true" />
        </button>

        {mobileMenuOpen && (
          <button
            type="button"
            className="mobile-menu-backdrop"
            aria-label="Đóng menu điều hướng"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        <ul id="primary-navigation" ref={navigationRef} aria-label="Điều hướng chính" className={`nav-links navbar-nav ${mobileMenuOpen ? "is-open" : ""}`}>
          <li className="mobile-menu-heading">
            <span>Điều hướng</span>
            <button type="button" className="mobile-menu-close" aria-label="Đóng menu" onClick={() => setMobileMenuOpen(false)}>
              <i className="bi bi-x-lg" aria-hidden="true" />
            </button>
          </li>
          <li className="nav-item">
            <NavLink
              to="/"
              end
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              Trang chủ
            </NavLink>
          </li>
          <li className="nav-item">
            <NavLink
              to="/search"
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              Tìm phòng
            </NavLink>
          </li>
          <li className="nav-item">
            <NavLink
              to="/bookmarks"
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              <i className="bi bi-bookmark-heart"></i> Đã lưu
            </NavLink>
          </li>
          <li className="nav-item">
            <NavLink
              to="/compare"
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              So sánh
            </NavLink>
          </li>
          <li className="nav-item">
            <NavLink to="/about" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
              Giới thiệu
            </NavLink>
          </li>
          <li className="nav-item">
            <NavLink to="/blog" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
              Cẩm nang
            </NavLink>
          </li>
          <li className="nav-item">
            <NavLink to="/contact" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
              Liên hệ
            </NavLink>
          </li>
          <li className={`dropdown nav-item ${supportOpen ? "support-open" : ""}`}>
            <a
              href="#support"
              onClick={(e) => { e.preventDefault(); setSupportOpen((open) => !open); }}
              aria-expanded={supportOpen}
              className="dropbtn nav-link"
            >
              Hỗ trợ ▾
            </a>
            <div className="dropdown-content">
              <a href="#chat-ai" onClick={handleToggleChat}>
                <i className="bi bi-chat-dots"></i> Chat với AI
              </a>
              <Link to="/contact">
                <i className="bi bi-envelope"></i> Gửi yêu cầu hỗ trợ
              </Link>
              <a
                href="#theme"
                onClick={(e) => {
                  e.preventDefault();
                  toggleTheme();
                }}
              >
                <i
                  className={`bi ${
                    theme === "dark" ? "bi-sun-fill text-warning" : "bi-moon-stars-fill"
                  }`}
                ></i>{" "}
                Giao diện: {theme === "dark" ? "Tối" : "Sáng"}
              </a>
            </div>
          </li>
          <li className="mobile-user-item">
            <div className="user-icons">
              {!isAuthenticated ? (
                <a
                  href="#login"
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileMenuOpen(false);
                    openAuthModal();
                  }}
                  className="btn btn-primary btn-header"
                  id="btn-login"
                >
                  <i className="bi bi-person-circle"></i> Đăng ký / Đăng nhập
                </a>
              ) : (
                <div className="user-dropdown" id="user-dropdown" ref={dropdownRef}>
                  <button
                    type="button"
                    className="user-dropdown-trigger"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDropdownOpen((prev) => !prev);
                    }}
                  >
                    <span className="user-avatar-circle" id="user-avatar-letter">
                      {letter}
                    </span>
                    <span className="user-display-name" id="user-display-name">
                      {name}
                    </span>
                    <i
                      className={`bi bi-chevron-down user-chevron ${
                        dropdownOpen ? "open" : ""
                      }`}
                      id="user-chevron"
                    ></i>
                  </button>

                  <div
                    className={`user-dropdown-menu ${dropdownOpen ? "open" : ""}`}
                    id="user-dropdown-menu"
                  >
                    <div className="user-dropdown-info">
                      <div
                        className="user-dropdown-info-avatar"
                        id="user-dropdown-avatar-letter"
                      >
                        {letter}
                      </div>
                      <div className="user-dropdown-info-text">
                        <span className="user-dropdown-name" id="user-dropdown-fullname">
                          {name}
                        </span>
                        <span className="user-dropdown-role" id="user-dropdown-role">
                          {roleLabels[role] || "Người dùng"}
                        </span>
                      </div>
                    </div>
                    <hr className="user-dropdown-divider" />

                    {role === "admin" && (
                      <Link
                        to="/admin"
                        id="user-dropdown-admin"
                        onClick={() => setDropdownOpen(false)}
                      >
                        <i className="bi bi-speedometer2"></i> Quản trị Admin
                      </Link>
                    )}

                    {(role === "landlord" || role === "admin") && (
                      <Link
                        to="/landlord/dashboard"
                        id="user-dropdown-landlord"
                        onClick={() => setDropdownOpen(false)}
                      >
                        <i className="bi bi-houses"></i> Quản lý phòng
                      </Link>
                    )}

                    <Link
                      to="/tenant/my-room"
                      onClick={() => setDropdownOpen(false)}
                    >
                      <i className="bi bi-receipt-cutoff"></i> Phòng & Hóa đơn của tôi
                    </Link>

                    <a
                      href="#logout"
                      onClick={(e) => {
                        e.preventDefault();
                        handleLogout();
                      }}
                    >
                      <i className="bi bi-box-arrow-right"></i> Đăng xuất
                    </a>
                  </div>
                </div>
              )}
            </div>
          </li>
        </ul>
      </div>
    </header>
  );
};
