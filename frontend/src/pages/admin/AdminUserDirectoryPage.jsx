import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Filter,
  Plus,
  RefreshCw,
  Search,
  UserRound,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";

import useAuth from "../../hooks/useAuth";
import {
  activateAdminAccount,
  deactivateAdminAccount,
  getAdminAccounts,
} from "../../services/adminUserService";
import { getAdminDoctors } from "../../services/adminDoctorService";
import { formatDate, getApiError } from "./adminUtils";
import {
  ACCOUNT_STATUS_OPTIONS,
  ACCOUNT_TYPE_CONFIG,
  ADMIN_PERMISSIONS,
  DEPARTMENT_OPTIONS,
  DESIGNATION_OPTIONS,
  DOCTOR_DEPARTMENT_OPTIONS,
  DOCTOR_SPECIALTY_OPTIONS,
  canViewAccountType,
  hasAdminPermission,
} from "./adminUserUtils";
import {
  AccountStatusBadge,
  AdminUserConfirmDialog,
  AdminUserCreateDialog,
  AdminUserEmpty,
  AdminUserError,
  AdminUserLoading,
  AdminUserNotice,
  AdminUserPagination,
} from "./AdminUserComponents";
import {
  AdminDoctorCreateButton,
  AdminDoctorCreateDialog,
} from "./AdminDoctorComponents";
import {
  AdminStaffCreateDialog,
  AdminStaffWorkloadStrip,
} from "./AdminStaffComponents";
import "../staff/StaffPages.css";
import "./AdminUserPages.css";

const EMPTY_FILTERS = Object.freeze({
  q: "",
  status: "all",
  designation: "",
  department: "",
  specialty: "",
  from: "",
  to: "",
});

const PAGE_SIZE = 10;

function AccountIdentity({ account, accountType }) {
  return (
    <div className="admin-users-person">
      <span className="admin-users-person__avatar" aria-hidden="true">
        <UserRound size={16} />
      </span>
      <span>
        <strong>{account.fullName}</strong>
        <small>{account.email}</small>
        {accountType === "staff" && (
          <small>
            {account.designationLabel} · {account.departmentLabel}
          </small>
        )}
        {accountType === "doctors" && (
          <small>
            {(account.specialties || []).join(", ") || "No specialty recorded"}
          </small>
        )}
        {accountType === "admins" && (
          <small>
            {(account.adminPermissionLabels || []).length} administrative{" "}
            {account.adminPermissionLabels?.length === 1
              ? "permission"
              : "permissions"}
          </small>
        )}
      </span>
    </div>
  );
}

function DirectoryTable({
  accountType,
  accounts,
  activatingId,
  canActivate,
  canDeactivate,
  currentUserId,
  onRequestStatusChange,
}) {
  return (
    <div className="admin-users-table-wrap">
      <table className="admin-users-table">
        <thead>
          <tr>
            <th>Account</th>
            {accountType === "patients" && <th>Contact</th>}
            {accountType === "doctors" && <th>Profile</th>}
            {accountType === "doctors" && <th>Fees</th>}
            {accountType === "admins" && <th>Access</th>}
            <th>Status</th>
            <th>Registered</th>
            <th className="admin-users-table__actions-heading">Actions</th>
          </tr>
        </thead>
        <tbody>
          {accounts.map((account) => {
            const isSelf =
              accountType === "admins" && account.id === currentUserId;
            // Staff status uses the dedicated staff management workflow so a
            // reason is captured and the server-side staff transition matrix is
            // enforced. Other account types keep the shared status actions.
            const activateVisible =
              accountType !== "staff" &&
              canActivate &&
              account.status !== "active";
            const deactivateVisible =
              accountType !== "staff" &&
              canDeactivate &&
              account.status === "active" &&
              !isSelf;

            return (
              <tr key={account.id}>
                <td>
                  <AccountIdentity account={account} accountType={accountType} />
                </td>
                {accountType === "patients" && (
                  <td className="admin-users-table__muted">
                    {account.phone || "No phone recorded"}
                  </td>
                )}
                {accountType === "doctors" && (
                  <td className="admin-users-table__muted">
                    {account.profileCompletion
                      ? `${account.profileCompletion.percentage}% complete`
                      : "No profile data"}
                  </td>
                )}
                {accountType === "doctors" && (
                  <td className="admin-users-table__muted">
                    {account.configuredFeeCount ?? 0} configured
                  </td>
                )}
                {accountType === "admins" && (
                  <td className="admin-users-table__muted">
                    {(account.adminPermissionLabels || [])
                      .slice(0, 2)
                      .join(", ") || "Dashboard overview"}
                    {(account.adminPermissionLabels || []).length > 2
                      ? ` +${account.adminPermissionLabels.length - 2}`
                      : ""}
                  </td>
                )}
                <td>
                  <AccountStatusBadge status={account.status} />
                </td>
                <td className="admin-users-table__muted">
                  {formatDate(account.createdAt)}
                </td>
                <td>
                  <div className="admin-users-row-actions">
                    <Link
                      className="staff-button staff-button--secondary staff-button--small"
                      to={`/admin/users/${accountType}/${account.id}`}
                    >
                      View
                    </Link>

                    {activateVisible && (
                      <button
                        type="button"
                        className="staff-button staff-button--primary staff-button--small"
                        onClick={() =>
                          onRequestStatusChange(account, "activate")
                        }
                        disabled={
                          activatingId === `${account.id}-activate` ||
                          !account.isEmailVerified
                        }
                        title={
                          account.isEmailVerified
                            ? "Activate this account"
                            : "The account email must be verified before activation"
                        }
                      >
                        {activatingId === `${account.id}-activate`
                          ? "Activating..."
                          : "Activate"}
                      </button>
                    )}

                    {deactivateVisible && (
                      <button
                        type="button"
                        className="staff-button staff-button--danger staff-button--small"
                        onClick={() =>
                          onRequestStatusChange(account, "deactivate")
                        }
                        disabled={activatingId === `${account.id}-deactivate`}
                      >
                        {activatingId === `${account.id}-deactivate`
                          ? "Deactivating..."
                          : "Deactivate"}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function AdminUserDirectoryView({ accountType }) {
  const { user } = useAuth();
  const config = ACCOUNT_TYPE_CONFIG[accountType];
  const allowed = Boolean(config) && canViewAccountType(user, accountType);
  const canActivate = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.ACCOUNTS_ACTIVATE
  );
  const canDeactivate = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.ACCOUNTS_DEACTIVATE
  );
  const canCreateAdmin = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.ADMINS_CREATE
  );
  const canCreateDoctor = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.DOCTORS_CREATE
  );
  const canCreateStaff = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.STAFF_CREATE
  );

  const [draft, setDraft] = useState({ ...EMPTY_FILTERS });
  const [applied, setApplied] = useState({ ...EMPTY_FILTERS });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [actionTarget, setActionTarget] = useState(null);
  const [actionBusy, setActionBusy] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [createDoctorOpen, setCreateDoctorOpen] = useState(false);
  const [createStaffOpen, setCreateStaffOpen] = useState(false);

  useEffect(() => {
    if (!allowed) {
      return undefined;
    }

    let active = true;

    const load = async () => {
      setLoading(true);
      setError("");

      try {
        const response =
          accountType === "doctors"
            ? await getAdminDoctors({
                ...applied,
                page,
                limit: PAGE_SIZE,
              })
            : await getAdminAccounts(accountType, {
                ...applied,
                page,
                limit: PAGE_SIZE,
              });

        if (active) setData(response);
      } catch (requestError) {
        if (active) {
          setError(
            getApiError(requestError, "Could not load the account directory.")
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
  }, [accountType, allowed, applied, page, refreshKey]);

  if (!config) {
    return (
      <div className="staff-page admin-users-page">
        <AdminUserError message="This account directory does not exist." />
        <Link className="staff-button staff-button--secondary" to="/admin/users">
          <ArrowLeft size={15} aria-hidden="true" />
          Back to user management
        </Link>
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="staff-page admin-users-page">
        <div className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h2 className="staff-panel__title">Permission required</h2>
              <p className="staff-panel__subtitle">
                Your administrator account does not include access to the{" "}
                {config.label.toLowerCase()} directory.
              </p>
            </div>
          </div>
          <Link className="staff-button staff-button--secondary" to="/admin/dashboard">
            <ArrowLeft size={15} aria-hidden="true" />
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  const updateDraft = (field) => (event) =>
    setDraft((current) => ({ ...current, [field]: event.target.value }));

  const applyFilters = (event) => {
    event.preventDefault();
    setPage(1);
    setApplied({ ...draft });
  };

  const clearFilters = () => {
    setDraft({ ...EMPTY_FILTERS });
    setApplied({ ...EMPTY_FILTERS });
    setPage(1);
  };

  const confirmStatusChange = async () => {
    if (!actionTarget) return;

    const { account, mode } = actionTarget;
    const key = `${account.id}-${mode}`;
    setActionBusy(key);

    try {
      if (mode === "activate") {
        await activateAdminAccount(accountType, account.id);
      } else {
        await deactivateAdminAccount(accountType, account.id);
      }

      setNotice({
        tone: "success",
        message: `${
          mode === "activate" ? "Activated" : "Deactivated"
        } ${account.fullName}'s account.`,
      });
      setActionTarget(null);
      setRefreshKey((value) => value + 1);
    } catch (requestError) {
      setNotice({
        tone: "error",
        message: getApiError(
          requestError,
          "Could not change the account status."
        ),
      });
      setActionTarget(null);
    } finally {
      setActionBusy("");
    }
  };

  const handleCreated = (account) => {
    setCreateOpen(false);
    setNotice({
      tone: "success",
      message: `Created the administrator account for ${
        account?.fullName || "the new administrator"
      }.`,
    });
    setPage(1);
    setRefreshKey((value) => value + 1);
  };

  const handleDoctorCreated = (doctor, result) => {
    setCreateDoctorOpen(false);
    setNotice({
      tone: "success",
      message: `Created the doctor account for ${
        doctor?.fullName || "the new doctor"
      }. ${
        result?.verificationEmailSent
          ? "A verification email was sent."
          : "The verification email could not be sent; the doctor can request a resend from the sign-in page."
      } The account can sign in after email verification.`,
    });
    setPage(1);
    setRefreshKey((value) => value + 1);
  };

  const handleStaffCreated = (result) => {
    setCreateStaffOpen(false);
    setNotice({
      tone: "success",
      message: `Created the staff account for ${
        result?.staff?.fullName || "the new staff member"
      }. ${
        result?.verificationEmailSent
          ? "A verification email was sent."
          : "The verification email could not be sent; the staff member can request a resend from the sign-in page."
      } The account can sign in after email verification.`,
    });
    setPage(1);
    setRefreshKey((value) => value + 1);
  };

  const accounts = data?.items || [];
  const isSelf =
    actionTarget?.account?.id === user?.id && accountType === "admins";

  return (
    <div className="staff-page admin-users-page">
      <header className="staff-page__intro">
        <div>
          <p className="staff-page__eyebrow">User management</p>
          <h2 className="staff-page__title">{config.label}</h2>
          <p className="staff-page__subtitle">
            Search and filter {config.label.toLowerCase()}, review account
            status, and make controlled activation or deactivation changes.
          </p>
        </div>

        <div className="admin-users-intro-actions">
          <Link className="staff-button staff-button--secondary" to="/admin/users">
            <ArrowLeft size={15} aria-hidden="true" />
            User management
          </Link>

          {accountType === "admins" && canCreateAdmin && (
            <button
              type="button"
              className="staff-button staff-button--primary"
              onClick={() => setCreateOpen(true)}
            >
              <Plus size={15} aria-hidden="true" />
              Create administrator
            </button>
          )}

          {accountType === "doctors" && canCreateDoctor && (
            <AdminDoctorCreateButton onClick={() => setCreateDoctorOpen(true)} />
          )}

          {accountType === "staff" && (
            <div>
              <button
                type="button"
                className={`staff-button ${canCreateStaff ? "staff-button--primary" : "staff-button--secondary"}`}
                onClick={() => canCreateStaff && setCreateStaffOpen(true)}
                disabled={!canCreateStaff}
                title={
                  canCreateStaff
                    ? "Create a staff account"
                    : "Your administrator account needs the admin:staff:create permission."
                }
                aria-describedby={!canCreateStaff ? "staff-create-permission-help" : undefined}
              >
                <Plus size={15} aria-hidden="true" />
                Create staff account
              </button>
              {!canCreateStaff && (
                <small id="staff-create-permission-help" role="status">
                  Requires the admin:staff:create permission.
                </small>
              )}
            </div>
          )}
        </div>
      </header>

      <AdminUserNotice tone={notice?.tone}>{notice?.message}</AdminUserNotice>

      {accountType === "staff" && <AdminStaffWorkloadStrip />}

      <section className="staff-panel">
        <form className="admin-users-filters" onSubmit={applyFilters}>
          <label className="staff-label admin-users-filters__search">
            <span>Search by name or email</span>
            <span className="admin-users-search">
              <Search size={15} aria-hidden="true" />
              <input
                className="staff-input"
                type="search"
                value={draft.q}
                onChange={updateDraft("q")}
                maxLength={100}
                placeholder={`Search ${config.label.toLowerCase()}...`}
              />
            </span>
          </label>

          <label className="staff-label">
            <span>Account status</span>
            <select
              className="staff-input"
              value={draft.status}
              onChange={updateDraft("status")}
            >
              {ACCOUNT_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          {accountType === "staff" && (
            <>
              <label className="staff-label">
                <span>Designation</span>
                <select
                  className="staff-input"
                  value={draft.designation}
                  onChange={updateDraft("designation")}
                >
                  <option value="">All designations</option>
                  {DESIGNATION_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="staff-label">
                <span>Department</span>
                <select
                  className="staff-input"
                  value={draft.department}
                  onChange={updateDraft("department")}
                >
                  <option value="">All departments</option>
                  {DEPARTMENT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          {accountType === "doctors" && (
            <>
              <label className="staff-label">
                <span>Specialty</span>
                <select
                  className="staff-input"
                  value={draft.specialty}
                  onChange={updateDraft("specialty")}
                >
                  <option value="">All specialties</option>
                  {DOCTOR_SPECIALTY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="staff-label">
                <span>Clinical department</span>
                <select
                  className="staff-input"
                  value={draft.department}
                  onChange={updateDraft("department")}
                >
                  <option value="">All departments</option>
                  {DOCTOR_DEPARTMENT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          <label className="staff-label">
            <span>Registered from</span>
            <input
              className="staff-input"
              type="date"
              value={draft.from}
              onChange={updateDraft("from")}
            />
          </label>

          <label className="staff-label">
            <span>Registered to</span>
            <input
              className="staff-input"
              type="date"
              value={draft.to}
              onChange={updateDraft("to")}
            />
          </label>

          <div className="admin-users-filters__actions">
            <button
              type="submit"
              className="staff-button staff-button--primary"
              disabled={loading}
            >
              <Filter size={14} aria-hidden="true" />
              Apply filters
            </button>
            <button
              type="button"
              className="staff-button staff-button--secondary"
              onClick={clearFilters}
              disabled={loading}
            >
              Clear
            </button>
            <button
              type="button"
              className="staff-button staff-button--ghost"
              onClick={() => setRefreshKey((value) => value + 1)}
              disabled={loading}
              title="Refresh directory"
            >
              <RefreshCw size={14} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </form>
      </section>

      <section className="staff-panel staff-panel--flush">
        <div className="admin-users-list-heading">
          <div>
            <h3 className="staff-panel__title">{config.label} directory</h3>
            <p className="staff-panel__subtitle">
              {data?.pagination?.total ?? 0} matching account
              {(data?.pagination?.total ?? 0) === 1 ? "" : "s"}. Contact details
              are limited to what account management requires.
            </p>
          </div>
          {data?.pagination?.total > 0 && (
            <span className="staff-badge staff-badge--neutral">
              {data.pagination.total} total
            </span>
          )}
        </div>

        {loading ? (
          <AdminUserLoading label={`Loading ${config.label.toLowerCase()}...`} />
        ) : error ? (
          <AdminUserError message={error} />
        ) : accounts.length === 0 ? (
          <AdminUserEmpty
            title={`No ${config.label.toLowerCase()} found`}
            description="Adjust the search or filters and try again."
          />
        ) : (
          <DirectoryTable
            accountType={accountType}
            accounts={accounts}
            activatingId={actionBusy}
            canActivate={canActivate}
            canDeactivate={canDeactivate}
            currentUserId={user?.id}
            onRequestStatusChange={(account, mode) =>
              setActionTarget({ account, mode })
            }
          />
        )}

        <AdminUserPagination
          pagination={data?.pagination}
          onPageChange={(nextPage) => setPage(nextPage)}
        />
      </section>

      <AdminUserConfirmDialog
        open={Boolean(actionTarget)}
        title={
          actionTarget?.mode === "activate"
            ? `Activate ${actionTarget?.account?.fullName}?`
            : `Deactivate ${actionTarget?.account?.fullName}?`
        }
        description={
          actionTarget?.mode === "activate"
            ? "The account will be able to sign in and use its existing role permissions again. Historical records are unchanged."
            : isSelf
              ? "You cannot deactivate your own administrator account."
              : "The account will be signed out and blocked from protected workflows. Clinical, billing, appointment and audit records are preserved."
        }
        confirmLabel={
          actionTarget?.mode === "activate" ? "Activate account" : "Deactivate account"
        }
        tone={actionTarget?.mode === "activate" ? "primary" : "danger"}
        busy={Boolean(actionBusy)}
        onConfirm={confirmStatusChange}
        onCancel={() => {
          if (!actionBusy) setActionTarget(null);
        }}
      />

      {createOpen && (
        <AdminUserCreateDialog
          open
          onClose={() => setCreateOpen(false)}
          onCreated={handleCreated}
        />
      )}

      {createDoctorOpen && (
        <AdminDoctorCreateDialog
          open
          onClose={() => setCreateDoctorOpen(false)}
          onCreated={handleDoctorCreated}
        />
      )}

      {createStaffOpen && (
        <AdminStaffCreateDialog
          open
          onClose={() => setCreateStaffOpen(false)}
          onCreated={handleStaffCreated}
        />
      )}
    </div>
  );
}

function AdminUserDirectoryPage() {
  const { accountType } = useParams();

  return <AdminUserDirectoryView key={accountType} accountType={accountType} />;
}

export default AdminUserDirectoryPage;
