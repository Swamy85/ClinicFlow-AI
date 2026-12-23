import { useEffect, useState } from "react";
import {
  ClipboardList,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Stethoscope,
  TrendingUp,
  ScrollText,
  UsersRound,
  Wallet,
  X,
} from "lucide-react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import useAuth from "../hooks/useAuth";
import {
  ACCOUNT_TYPE_CONFIG,
  ADMIN_CLINIC_CONFIGURATION_PERMISSIONS,
  ADMIN_PERMISSIONS,
  ACCOUNT_TYPES,
  accountTypeFromPath,
} from "../pages/admin/adminUserUtils";
import "../pages/staff/StaffPages.css";
import "./AdminLayout.css";

const ADMIN_NAVIGATION = [
  {
    id: "dashboard",
    label: "Dashboard",
    path: "/admin/dashboard",
    Icon: LayoutDashboard,
  },
];

const USER_ACCOUNT_ICONS = {
  patients: UsersRound,
  doctors: Stethoscope,
  staff: ClipboardList,
  admins: ShieldCheck,
};

const USER_MANAGEMENT_NAVIGATION = [
  {
    id: "users-overview",
    label: "Overview",
    path: "/admin/users",
    Icon: UsersRound,
    permission: ADMIN_PERMISSIONS.USERS_VIEW,
    end: true,
  },
  ...ACCOUNT_TYPES.map((accountType) => {
    const config = ACCOUNT_TYPE_CONFIG[accountType];

    return {
      id: `users-${accountType}`,
      label: config.label,
      path: config.path,
      Icon: USER_ACCOUNT_ICONS[accountType] || UsersRound,
      permission: config.permission,
    };
  }),
];

const CLINIC_CONFIGURATION_NAVIGATION = [
  {
    id: "clinic-configuration",
    label: "Clinic configuration",
    path: "/admin/clinic-configuration",
    Icon: Settings2,
    permissions: ADMIN_CLINIC_CONFIGURATION_PERMISSIONS,
  },
];

const FINANCE_NAVIGATION = [
  {
    id: "finance-overview",
    label: "Billing overview",
    path: "/admin/finance",
    Icon: Wallet,
    permission: ADMIN_PERMISSIONS.FINANCE_OVERVIEW_VIEW,
    end: true,
  },
  {
    id: "finance-invoices",
    label: "Invoices",
    path: "/admin/finance/invoices",
    Icon: FileText,
    permission: ADMIN_PERMISSIONS.FINANCE_INVOICES_VIEW,
  },
  {
    id: "finance-payments",
    label: "Payments",
    path: "/admin/finance/payments",
    Icon: Receipt,
    permission: ADMIN_PERMISSIONS.FINANCE_PAYMENTS_VIEW,
  },
  {
    id: "finance-refunds",
    label: "Refunds",
    path: "/admin/finance/refunds",
    Icon: RotateCcw,
    permission: ADMIN_PERMISSIONS.FINANCE_REFUNDS_VIEW,
  },
  {
    id: "finance-reports",
    label: "Revenue reports",
    path: "/admin/finance/reports",
    Icon: TrendingUp,
    permission: ADMIN_PERMISSIONS.FINANCE_REPORTS_VIEW,
  },
];

const PAGE_TITLES = {
  "/admin/dashboard": "Clinic overview",
  "/admin/users": "User management",
  "/admin/clinic-configuration": "Clinic configuration",
  "/admin/finance": "Billing overview",
  "/admin/finance/invoices": "Invoice management",
  "/admin/finance/payments": "Payment management",
  "/admin/finance/refunds": "Refund management",
  "/admin/finance/reports": "Revenue reports",
};

const pageTitleFor = (pathname) => {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname];

  if (/^\/admin\/finance\/invoices\/[^/]+$/.test(pathname)) {
    return "Invoice details";
  }
  if (/^\/admin\/finance\/payments\/[^/]+$/.test(pathname)) {
    return "Payment details";
  }
  if (/^\/admin\/finance\/refunds\/[^/]+$/.test(pathname)) {
    return "Refund details";
  }

  const accountType = accountTypeFromPath(pathname);

  if (accountType) {
    const config = ACCOUNT_TYPE_CONFIG[accountType];
    const isDetail = /^\/admin\/users\/[^/]+\/[^/]+$/.test(pathname);
    return isDetail
      ? `${config.singular} details`
      : `${config.label} directory`;
  }

  return "Administration overview";
};

function AdminLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const pageTitle = pageTitleFor(location.pathname);
  const displayName = user?.fullName || "Administrator";
  const adminPermissions = Array.isArray(user?.adminPermissions)
    ? user.adminPermissions
    : [];
  const visibleUserNavigation = USER_MANAGEMENT_NAVIGATION.filter(
    ({ permission }) => adminPermissions.includes(permission)
  );
  const visibleFinanceNavigation = FINANCE_NAVIGATION.filter(
    ({ permission }) => adminPermissions.includes(permission)
  );
  const visibleClinicNavigation = CLINIC_CONFIGURATION_NAVIGATION.filter(
    ({ permissions }) =>
      permissions.some((permission) => adminPermissions.includes(permission))
  );
  const canViewAuditReports = [ADMIN_PERMISSIONS.ACTIVITY_VIEW, "admin:clinical-audit:view", "admin:appointment-reports:view", "admin:staff-activity:view", "admin:configuration-history:view", ADMIN_PERMISSIONS.FINANCE_REPORTS_VIEW].some((permission) => adminPermissions.includes(permission));

  useEffect(() => {
    if (!mobileNavigationOpen) return undefined;

    const closeOnEscape = (event) => {
      if (event.key === "Escape") setMobileNavigationOpen(false);
    };

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileNavigationOpen]);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);

    try {
      await logout();
    } catch {
      // AuthContext clears the local session if the request fails.
    }

    navigate("/login", { replace: true });
  };

  return (
    <div className="admin-portal">
      {mobileNavigationOpen && (
        <button
          className="admin-portal__scrim"
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileNavigationOpen(false)}
        />
      )}

      <aside
        className={`admin-portal__sidebar${mobileNavigationOpen ? " is-open" : ""}`}
      >
        <NavLink
          className="admin-portal__brand"
          to="/admin/dashboard"
          aria-label="ClinicFlow Administration home"
          onClick={() => setMobileNavigationOpen(false)}
        >
          <span className="admin-portal__brand-mark">
            <Stethoscope size={20} aria-hidden="true" />
          </span>
          <span>
            <strong>ClinicFlow</strong>
            <small>Administration</small>
          </span>
        </NavLink>

        <p className="admin-portal__section-label">ADMINISTRATION</p>
        <nav
          id="admin-portal-navigation"
          className="admin-portal__navigation"
          aria-label="Administration navigation"
        >
          {ADMIN_NAVIGATION.map(({ id, label, path, Icon }) => (
            <NavLink
              key={id}
              to={path}
              onClick={() => setMobileNavigationOpen(false)}
              className={({ isActive }) =>
                `admin-portal__nav-item${isActive ? " is-active" : ""}`
              }
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        {canViewAuditReports && <>
          <p className="admin-portal__section-label admin-portal__section-label--spaced">REPORTING</p>
          <nav className="admin-portal__navigation" aria-label="Audit and reports navigation">
            <NavLink to="/admin/audit-reports" onClick={() => setMobileNavigationOpen(false)} className={({ isActive }) => `admin-portal__nav-item${isActive ? " is-active" : ""}`}><ScrollText size={18} aria-hidden="true" /><span>Audit and reports</span></NavLink>
          </nav>
        </>}

        {visibleUserNavigation.length > 0 && (
          <>
            <p className="admin-portal__section-label admin-portal__section-label--spaced">
              USER MANAGEMENT
            </p>
            <nav
              className="admin-portal__navigation"
              aria-label="User management navigation"
            >
              {visibleUserNavigation.map(
                ({ id, label, path, Icon, end }) => (
                  <NavLink
                    key={id}
                    to={path}
                    end={end}
                    onClick={() => setMobileNavigationOpen(false)}
                    className={({ isActive }) =>
                      `admin-portal__nav-item${isActive ? " is-active" : ""}`
                    }
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span>{label}</span>
                  </NavLink>
                )
              )}
            </nav>
          </>
        )}

        {visibleFinanceNavigation.length > 0 && (
          <>
            <p className="admin-portal__section-label admin-portal__section-label--spaced">
              FINANCE
            </p>
            <nav
              className="admin-portal__navigation"
              aria-label="Financial management navigation"
            >
              {visibleFinanceNavigation.map(
                ({ id, label, path, Icon, end }) => (
                  <NavLink
                    key={id}
                    to={path}
                    end={end}
                    onClick={() => setMobileNavigationOpen(false)}
                    className={({ isActive }) =>
                      `admin-portal__nav-item${isActive ? " is-active" : ""}`
                    }
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span>{label}</span>
                  </NavLink>
                )
              )}
            </nav>
          </>
        )}

        {visibleClinicNavigation.length > 0 && (
          <>
            <p className="admin-portal__section-label admin-portal__section-label--spaced">
              CLINIC SETTINGS
            </p>
            <nav
              className="admin-portal__navigation"
              aria-label="Clinic settings navigation"
            >
              {visibleClinicNavigation.map(({ id, label, path, Icon }) => (
                <NavLink
                  key={id}
                  to={path}
                  onClick={() => setMobileNavigationOpen(false)}
                  className={({ isActive }) =>
                    `admin-portal__nav-item${isActive ? " is-active" : ""}`
                  }
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </>
        )}

        <div className="admin-portal__sidebar-footer">
          <div className="admin-portal__sidebar-identity">
            <strong>{displayName}</strong>
            <span>Administrator</span>
          </div>
          <button
            type="button"
            className="admin-portal__logout"
            onClick={handleLogout}
            disabled={isLoggingOut}
          >
            <LogOut size={16} aria-hidden="true" />
            {isLoggingOut ? "Signing out…" : "Log out"}
          </button>
        </div>
      </aside>

      <div className="admin-portal__main">
        <header className="admin-portal__topbar">
          <button
            className="admin-portal__menu-button"
            type="button"
            aria-label={
              mobileNavigationOpen ? "Close navigation" : "Open navigation"
            }
            aria-expanded={mobileNavigationOpen}
            aria-controls="admin-portal-navigation"
            onClick={() => setMobileNavigationOpen((open) => !open)}
          >
            {mobileNavigationOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          <div className="admin-portal__page-heading">
            <span>ADMINISTRATION</span>
            <h1>{pageTitle}</h1>
          </div>

          <div className="admin-portal__header-actions">
            <span className="admin-portal__account" title="Signed in administrator">
              <span className="admin-portal__avatar" aria-hidden="true">
                <ShieldCheck size={18} />
              </span>
              <span className="admin-portal__account-copy">
                <strong>{displayName}</strong>
                <small>Administrator</small>
              </span>
            </span>
          </div>
        </header>

        <div className="admin-portal__content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

export default AdminLayout;
