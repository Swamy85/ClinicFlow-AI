import { useEffect, useState } from "react";
import {
  ArrowRight,
  ClipboardList,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  UsersRound,
} from "lucide-react";
import { Link } from "react-router-dom";

import useAuth from "../../hooks/useAuth";
import { getAdminUserSummary } from "../../services/adminUserService";
import { getApiError } from "./adminUtils";
import {
  ACCOUNT_TYPE_CONFIG,
  ADMIN_PERMISSIONS,
  canViewUserManagement,
  hasAdminPermission,
} from "./adminUserUtils";
import {
  AdminUserError,
  AdminUserLoading,
  AdminUserNotice,
} from "./AdminUserComponents";
import "../staff/StaffPages.css";
import "./AdminUserPages.css";

const ACCOUNT_ICONS = {
  patients: UsersRound,
  doctors: Stethoscope,
  staff: ClipboardList,
  admins: ShieldCheck,
};

const ACCOUNT_TONES = {
  patients: "green",
  doctors: "blue",
  staff: "amber",
  admins: "rose",
};

function AdminUsersOverviewPage() {
  const { user } = useAuth();
  const allowed = canViewUserManagement(user);
  const canSeeSummary = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.USERS_VIEW
  );

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!canSeeSummary) {
      return undefined;
    }

    let active = true;

    const load = async () => {
      setLoading(true);
      setError("");

      try {
        const response = await getAdminUserSummary();
        if (active) setData(response);
      } catch (requestError) {
        if (active) {
          setError(
            getApiError(requestError, "Could not load the user-management summary.")
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [canSeeSummary, refreshKey]);

  if (!allowed) {
    return (
      <div className="staff-page admin-users-page">
        <div className="staff-panel">
          <h2 className="staff-panel__title">Permission required</h2>
          <p className="staff-panel__subtitle">
            Your administrator account does not include user-management access.
          </p>
        </div>
      </div>
    );
  }

  const accounts = data?.accounts || [];
  const accessibleTypes = accounts.filter((account) =>
    hasAdminPermission(
      user,
      ACCOUNT_TYPE_CONFIG[account.accountType]?.permission
    )
  );

  return (
    <div className="staff-page admin-users-page">
      <header className="staff-page__intro">
        <div>
          <p className="staff-page__eyebrow">User management</p>
          <h2 className="staff-page__title">Accounts and access</h2>
          <p className="staff-page__subtitle">
            Review patient, doctor, staff and administrator accounts, monitor
            account status, and make controlled activation or deactivation
            changes without altering clinical records.
          </p>
        </div>
        <button
          type="button"
          className="staff-button staff-button--ghost"
          onClick={() => setRefreshKey((value) => value + 1)}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </header>

      <AdminUserNotice tone="info">
        Account status changes are server-validated. Deactivation preserves
        clinical, billing, appointment, staff activity and audit history, and a
        deactivated account cannot continue using protected workflows.
      </AdminUserNotice>

      {!canSeeSummary ? (
        <section className="staff-panel">
          <h3 className="staff-panel__title">Directory access</h3>
          <p className="staff-panel__subtitle">
            Use the navigation to open the account directories available to
            your administrator permissions.
          </p>
          <div className="admin-users-links">
            {Object.entries(ACCOUNT_TYPE_CONFIG).map(([accountType, config]) => (
              <Link
                key={accountType}
                className="staff-button staff-button--secondary"
                to={config.path}
              >
                {config.label}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      ) : loading ? (
        <section className="staff-panel">
          <AdminUserLoading label="Loading account summary..." />
        </section>
      ) : error ? (
        <section className="staff-panel">
          <AdminUserError message={error} />
        </section>
      ) : (
        <>
          <section className="staff-grid staff-grid--stats">
            {accounts.map((account) => {
              const config = ACCOUNT_TYPE_CONFIG[account.accountType];
              const Icon = ACCOUNT_ICONS[account.accountType] || UsersRound;
              const canOpen = hasAdminPermission(user, config?.permission);

              return (
                <article className="staff-stat" key={account.accountType}>
                  <span
                    className={`staff-stat__icon staff-stat__icon--${
                      ACCOUNT_TONES[account.accountType] || "green"
                    }`}
                  >
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <p className="staff-stat__label">{account.label}</p>
                  <p className="staff-stat__value">{account.total}</p>
                  <p className="staff-stat__hint">
                    {account.active} active · {account.inactive} inactive ·{" "}
                    {account.pendingVerification} pending
                  </p>
                  {canOpen && (
                    <Link
                      className="staff-panel__link admin-users-stat-link"
                      to={config.path}
                    >
                      Open directory
                      <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                  )}
                </article>
              );
            })}
          </section>

          <section className="staff-panel staff-panel--flush">
            <div className="admin-users-list-heading">
              <div>
                <h3 className="staff-panel__title">
                  Account status management
                </h3>
                <p className="staff-panel__subtitle">
                  Current lifecycle counts from the authoritative User status
                  field. Email verification is shown separately and is never
                  treated as equivalent to activation.
                </p>
              </div>
              <span className="staff-badge staff-badge--neutral">
                {data.totalAccounts} accounts
              </span>
            </div>

            <div className="admin-users-table-wrap">
              <table className="admin-users-table">
                <thead>
                  <tr>
                    <th>Account type</th>
                    <th className="admin-users-table__number">Active</th>
                    <th className="admin-users-table__number">Inactive</th>
                    <th className="admin-users-table__number">Suspended</th>
                    <th className="admin-users-table__number">
                      Pending verification
                    </th>
                    <th className="admin-users-table__number">Total</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {accessibleTypes.map((account) => {
                    const config = ACCOUNT_TYPE_CONFIG[account.accountType];
                    return (
                      <tr key={account.accountType}>
                        <td>
                          <strong>{config.label}</strong>
                        </td>
                        <td className="admin-users-table__number">
                          {account.active}
                        </td>
                        <td className="admin-users-table__number">
                          {account.inactive}
                        </td>
                        <td className="admin-users-table__number">
                          {account.suspended}
                        </td>
                        <td className="admin-users-table__number">
                          {account.pendingVerification}
                        </td>
                        <td className="admin-users-table__number">
                          {account.total}
                        </td>
                        <td>
                          <Link
                            className="staff-panel__link"
                            to={config.path}
                          >
                            Manage
                            <ArrowRight size={13} aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="staff-panel">
            <h3 className="staff-panel__title">Account safeguards</h3>
            <ul className="admin-users-safeguards">
              <li>
                Administrators cannot deactivate their own account through
                ordinary account management.
              </li>
              <li>
                The last active administrator cannot be deactivated, including
                during concurrent attempts.
              </li>
              <li>
                New administrator accounts receive only the dashboard baseline;
                elevated reporting and user-management permissions are not
                granted automatically.
              </li>
              <li>
                Deactivation revokes active sessions where supported and never
                cascade-deletes clinical, financial or audit records.
              </li>
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

export default AdminUsersOverviewPage;
