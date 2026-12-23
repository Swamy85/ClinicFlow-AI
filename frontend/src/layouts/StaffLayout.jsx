import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  ChevronRight,
  LogOut,
  Menu,
  RefreshCw,
  Stethoscope,
  X,
} from "lucide-react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import {
  STAFF_SHARED_NAVIGATION,
  getBillingNavigation,
  getCoordinatorNavigation,
  getLabNavigation,
  getNurseNavigation,
  getPharmacyNavigation,
  getReceptionistNavigation,
  getStaffPageTitle,
  getStaffRoleNavigation,
} from "../config/staffNavigation";
import useAuth from "../hooks/useAuth";
import { getStaffContext } from "../services/staffService";
import "../pages/staff/StaffPages.css";
import "./StaffLayout.css";

function StaffLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [context, setContext] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const pageTitle = getStaffPageTitle(location.pathname);
  const profile = context?.profile;
  const permissions = context?.permissions || [];
  const unreadCount = context?.unreadNotificationCount || 0;
  const roleNavigation = getStaffRoleNavigation(permissions);
  const isReceptionist = profile?.designation === "receptionist";
  const isNurse = profile?.designation === "nurse";
  const isLab =
    profile?.designation === "lab_technician" ||
    profile?.designation === "lab_supervisor";
  const isBilling =
    profile?.designation === "billing_executive" ||
    profile?.designation === "clinic_coordinator";
  const isPharmacist = profile?.designation === "pharmacist";
  const isCoordinator = profile?.designation === "clinic_coordinator";
  const receptionistNavigation = isReceptionist
    ? getReceptionistNavigation(permissions)
    : [];
  const nurseNavigation = isNurse ? getNurseNavigation(permissions) : [];
  const labNavigation = isLab ? getLabNavigation(permissions) : [];
  const billingNavigation = isBilling ? getBillingNavigation(permissions) : [];
  const pharmacyNavigation = isPharmacist
    ? getPharmacyNavigation(permissions)
    : [];
  const coordinatorNavigation = isCoordinator
    ? getCoordinatorNavigation(permissions)
    : [];
  const isLabPathActive = (path) => {
    if (path !== "/staff/lab/orders") return false;
    return /^\/staff\/lab\/orders\/[^/]+$/.test(location.pathname);
  };
  const isNursePathActive = (path) => {
    if (path === "/staff/nurse/vitals") {
      return /^\/staff\/nurse\/(vitals|appointments\/[^/]+\/vitals)$/.test(
        location.pathname
      );
    }
    if (path === "/staff/nurse/notes") {
      return /^\/staff\/nurse\/(notes|appointments\/[^/]+\/notes)$/.test(
        location.pathname
      );
    }
    return false;
  };
  const displayName = user?.fullName || profile?.fullName || "Staff";
  const designationLabel =
    profile?.designationLabel || user?.designation || "Clinic staff";

  useEffect(() => {
    let isCurrentRequest = true;

    getStaffContext()
      .then((data) => {
        if (isCurrentRequest) setContext(data);
      })
      .catch(() => {
        if (isCurrentRequest) setError(true);
      })
      .finally(() => {
        if (isCurrentRequest) setLoading(false);
      });

    return () => {
      isCurrentRequest = false;
    };
  }, [retryKey]);

  useEffect(() => {
    if (!mobileNavigationOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setMobileNavigationOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileNavigationOpen]);

  const retryContext = () => {
    setLoading(true);
    setError(false);
    setRetryKey((value) => value + 1);
  };

  const refreshUnreadCount = useCallback(async () => {
    try {
      const data = await getStaffContext();
      setContext((current) =>
        current
          ? {
              ...current,
              unreadNotificationCount: data.unreadNotificationCount,
            }
          : data
      );
    } catch {
      // A failed background refresh must not interrupt the current page.
    }
  }, []);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logout();
    } catch {
      // AuthContext clears local session state if the request fails.
    }
    navigate("/login", { replace: true });
  };

  return (
    <div className="staff-portal">
      {mobileNavigationOpen && (
        <button
          className="staff-portal__scrim"
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileNavigationOpen(false)}
        />
      )}

      <aside
        className={`staff-portal__sidebar${mobileNavigationOpen ? " is-open" : ""}`}
      >
        <NavLink
          className="staff-portal__brand"
          to="/staff/dashboard"
          aria-label="ClinicFlow Staff Portal home"
          onClick={() => setMobileNavigationOpen(false)}
        >
          <span className="staff-portal__brand-mark">
            <Stethoscope size={20} aria-hidden="true" />
          </span>
          <span>
            <strong>ClinicFlow</strong>
            <small>Staff Portal</small>
          </span>
        </NavLink>

        <p className="staff-portal__section-label">WORKSPACE</p>
        <nav
          id="staff-portal-navigation"
          className="staff-portal__navigation"
          aria-label="Staff portal navigation"
        >
          {STAFF_SHARED_NAVIGATION.map(({ id, label, path, Icon }) => (
            <NavLink
              key={id}
              to={path}
              onClick={() => setMobileNavigationOpen(false)}
              className={({ isActive }) =>
                `staff-portal__nav-item${isActive ? " is-active" : ""}`
              }
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
              {id === "notifications" && unreadCount > 0 && (
                <span className="staff-portal__nav-count" aria-label={`${unreadCount} unread`}>
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {coordinatorNavigation.length > 0 && (
          <>
            <p className="staff-portal__section-label staff-portal__section-label--spaced">
              CLINIC COORDINATION
            </p>
            <nav
              className="staff-portal__role-tools"
              aria-label="Clinic coordination tools"
            >
              {coordinatorNavigation.map(({ id, label, path, Icon }) => (
                <NavLink
                  key={id}
                  to={path}
                  onClick={() => setMobileNavigationOpen(false)}
                  className={({ isActive }) =>
                    `staff-portal__nav-item${isActive ? " is-active" : ""}`
                  }
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </>
        )}

        {receptionistNavigation.length > 0 && (
          <>
            <p className="staff-portal__section-label staff-portal__section-label--spaced">
              RECEPTION DESK
            </p>
            <nav
              className="staff-portal__role-tools"
              aria-label="Receptionist tools"
            >
              {receptionistNavigation.map(({ id, label, path, Icon }) => (
                <NavLink
                  key={id}
                  to={path}
                  onClick={() => setMobileNavigationOpen(false)}
                  className={({ isActive }) =>
                    `staff-portal__nav-item${isActive ? " is-active" : ""}`
                  }
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </>
        )}

        {nurseNavigation.length > 0 && (
          <>
            <p className="staff-portal__section-label staff-portal__section-label--spaced">
              NURSING
            </p>
            <nav
              className="staff-portal__role-tools"
              aria-label="Nursing tools"
            >
              {nurseNavigation.map(({ id, label, path, Icon }) => (
                <NavLink
                  key={id}
                  to={path}
                  onClick={() => setMobileNavigationOpen(false)}
                  className={({ isActive }) =>
                    `staff-portal__nav-item${
                      isActive || isNursePathActive(path) ? " is-active" : ""
                    }`
                  }
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </>
        )}

        {labNavigation.length > 0 && (
          <>
            <p className="staff-portal__section-label staff-portal__section-label--spaced">
              LABORATORY
            </p>
            <nav
              className="staff-portal__role-tools"
              aria-label="Laboratory tools"
            >
              {labNavigation.map(({ id, label, path, Icon }) => (
                <NavLink
                  key={id}
                  to={path}
                  onClick={() => setMobileNavigationOpen(false)}
                  className={({ isActive }) =>
                    `staff-portal__nav-item${
                      isActive || isLabPathActive(path) ? " is-active" : ""
                    }`
                  }
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </>
        )}

        {billingNavigation.length > 0 && (
          <>
            <p className="staff-portal__section-label staff-portal__section-label--spaced">
              BILLING
            </p>
            <nav
              className="staff-portal__role-tools"
              aria-label="Billing tools"
            >
              {billingNavigation.map(({ id, label, path, Icon }) => (
                <NavLink
                  key={id}
                  to={path}
                  onClick={() => setMobileNavigationOpen(false)}
                  className={({ isActive }) =>
                    `staff-portal__nav-item${isActive ? " is-active" : ""}`
                  }
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </>
        )}

        {pharmacyNavigation.length > 0 && (
          <>
            <p className="staff-portal__section-label staff-portal__section-label--spaced">
              PHARMACY
            </p>
            <nav
              className="staff-portal__role-tools"
              aria-label="Pharmacy tools"
            >
              {pharmacyNavigation.map(({ id, label, path, Icon }) => (
                <NavLink
                  key={id}
                  to={path}
                  onClick={() => setMobileNavigationOpen(false)}
                  className={({ isActive }) =>
                    `staff-portal__nav-item${isActive ? " is-active" : ""}`
                  }
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </>
        )}

        {!isReceptionist &&
          !isNurse &&
          !isLab &&
          !isBilling &&
          !isPharmacist &&
          roleNavigation.length > 0 && (
          <>
            <p className="staff-portal__section-label staff-portal__section-label--spaced">
              ROLE TOOLS
            </p>
            <div className="staff-portal__role-tools" aria-label="Role tools">
              {roleNavigation.map(({ id, label, Icon }) => (
                <span
                  key={id}
                  className="staff-portal__nav-item is-coming-soon"
                  aria-disabled="true"
                  title="Available in a later staff module"
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{label}</span>
                  <small>Soon</small>
                </span>
              ))}
            </div>
          </>
        )}

        <div className="staff-portal__sidebar-footer">
          <div className="staff-portal__sidebar-identity">
            <strong>{displayName}</strong>
            <span>{designationLabel}</span>
          </div>
          <button
            type="button"
            className="staff-portal__logout"
            onClick={handleLogout}
            disabled={isLoggingOut}
          >
            <LogOut size={16} aria-hidden="true" />
            {isLoggingOut ? "Signing out…" : "Log out"}
          </button>
        </div>
      </aside>

      <div className="staff-portal__main">
        <header className="staff-portal__topbar">
          <button
            className="staff-portal__menu-button"
            type="button"
            aria-label={mobileNavigationOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileNavigationOpen}
            aria-controls="staff-portal-navigation"
            onClick={() => setMobileNavigationOpen((open) => !open)}
          >
            {mobileNavigationOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          <div className="staff-portal__page-heading">
            <span>STAFF PORTAL</span>
            <h1>{pageTitle}</h1>
          </div>

          <div className="staff-portal__header-actions">
            <Link
              to="/staff/notifications"
              className="staff-portal__notifications"
              aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
              title="Notifications"
            >
              <Bell size={19} aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="staff-portal__notification-count">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </Link>

            <Link
              to="/staff/profile"
              className="staff-portal__account"
              aria-label="Open staff profile"
              title="Open staff profile"
            >
              <span className="staff-portal__avatar">
                {profile?.profilePhotoUrl || user?.profilePhotoUrl ? (
                  <img
                    src={profile?.profilePhotoUrl || user?.profilePhotoUrl}
                    alt=""
                  />
                ) : (
                  displayName.trim().charAt(0).toUpperCase() || "S"
                )}
              </span>
              <span className="staff-portal__account-copy">
                <strong>{displayName}</strong>
                <small>{designationLabel}</small>
              </span>
              <ChevronRight
                className="staff-portal__account-chevron"
                size={16}
                aria-hidden="true"
              />
            </Link>
          </div>
        </header>

        <div className="staff-portal__content">
          {loading ? (
            <section className="staff-panel staff-state" role="status">
              <span className="staff-spinner" aria-hidden="true" />
              <p>Preparing your staff workspace…</p>
            </section>
          ) : error ? (
            <section className="staff-panel staff-state staff-state--error" role="alert">
              <strong>We couldn’t load your staff workspace</strong>
              <p>Please check your connection and try again.</p>
              <button
                type="button"
                className="staff-button staff-button--secondary"
                onClick={retryContext}
              >
                <RefreshCw size={15} aria-hidden="true" />
                Try again
              </button>
            </section>
          ) : (
            <Outlet
              context={{
                profile,
                permissions,
                unreadCount,
                refreshUnreadCount,
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default StaffLayout;
