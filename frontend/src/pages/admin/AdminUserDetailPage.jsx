import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Clock3,
  RefreshCw,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";

import useAuth from "../../hooks/useAuth";
import {
  activateAdminAccount,
  deactivateAdminAccount,
  getAdminAccountDetails,
} from "../../services/adminUserService";
import { getAdminDoctorDetails } from "../../services/adminDoctorService";
import { formatDate, formatDateTime, getApiError } from "./adminUtils";
import {
  ACCOUNT_TYPE_CONFIG,
  ADMIN_PERMISSIONS,
  canViewAccountType,
  hasAdminPermission,
  permissionLabels,
} from "./adminUserUtils";
import {
  AccountStatusBadge,
  AdminUserConfirmDialog,
  AdminUserEmpty,
  AdminUserError,
  AdminUserLoading,
  AdminUserNotice,
} from "./AdminUserComponents";
import { AdminDoctorManagementPanels } from "./AdminDoctorComponents";
import {
  AdminStaffActivityPanel,
  AdminStaffDesignationPanel,
  AdminStaffPermissionsPanel,
  AdminStaffStatusPanel,
  AdminStaffTasksPanel,
} from "./AdminStaffComponents";
import "../staff/StaffPages.css";
import "./AdminUserPages.css";

const FIELD_LABELS = {
  active: "Active",
  inactive: "Inactive",
  suspended: "Suspended",
  pending_verification: "Pending verification",
};

const statusExplanation = (status) =>
  ({
    active:
      "This account can sign in and use the permissions attached to its role.",
    inactive:
      "This account cannot sign in. Historical clinical, operational and audit records are preserved.",
    suspended:
      "This account cannot sign in until an authorized administrator reactivates it.",
    pending_verification:
      "This account must finish email verification before it can be activated.",
  })[status] || "The current account status is available for review.";

function Field({ label, children }) {
  return (
    <div className="staff-field">
      <span className="staff-field__label">{label}</span>
      <span className="staff-field__value">{children || "—"}</span>
    </div>
  );
}

function RoleSpecificFields({ accountType, account }) {
  if (accountType === "patients") {
    return (
      <>
        <Field label="Date of birth">
          {account.dateOfBirth ? formatDate(account.dateOfBirth) : null}
        </Field>
        <Field label="Phone">{account.phone}</Field>
        <Field label="Email verified">
          {account.isEmailVerified ? "Yes" : "No"}
        </Field>
      </>
    );
  }

  if (accountType === "doctors") {
    return (
      <>
        <Field label="Professional title">{account.professionalTitle}</Field>
        <Field label="Profile department">{account.department}</Field>
        <Field label="Primary specialty">{account.primarySpecialty}</Field>
        <Field label="Additional specialties">
          {(account.additionalSpecialties || []).join(", ")}
        </Field>
        <Field label="Profile completion">
          {account.profileCompletion
            ? `${account.profileCompletion.percentage}% (${account.profileCompletion.completedFields}/${account.profileCompletion.totalFields} fields)`
            : null}
        </Field>
        <Field label="Qualifications">
          {(account.qualifications || []).length} recorded
        </Field>
        <Field label="Experience entries">
          {(account.experience || []).length} recorded
        </Field>
        <Field label="Phone">{account.phone}</Field>
      </>
    );
  }

  if (accountType === "staff") {
    return (
      <>
        <Field label="Designation">{account.designationLabel}</Field>
        <Field label="Department">{account.departmentLabel}</Field>
        <Field label="Phone">{account.phone}</Field>
        <Field label="Email verified">
          {account.isEmailVerified ? "Yes" : "No"}
        </Field>
      </>
    );
  }

  return (
    <>
      <Field label="Administrative permissions">
        <span className="admin-users-permission-list">
          {permissionLabels(account.adminPermissions).map((label) => (
            <span className="staff-badge staff-badge--neutral" key={label}>
              {label}
            </span>
          ))}
        </span>
      </Field>
      <Field label="Phone">{account.phone}</Field>
      <Field label="Email verified">
        {account.isEmailVerified ? "Yes" : "No"}
      </Field>
    </>
  );
}

function AdminUserDetailPage() {
  const { accountType, userId } = useParams();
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

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [actionMode, setActionMode] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [managedDoctor, setManagedDoctor] = useState(null);
  const [staffActivityKey, setStaffActivityKey] = useState(0);
  const [managementLoading, setManagementLoading] = useState(
    accountType === "doctors"
  );
  const [managementError, setManagementError] = useState("");

  useEffect(() => {
    if (!allowed) {
      return undefined;
    }

    let active = true;

    const load = async () => {
      setLoading(true);
      setError("");

      try {
        const response = await getAdminAccountDetails(accountType, userId);
        if (active) setData(response);
      } catch (requestError) {
        if (active) {
          setError(
            getApiError(requestError, "Could not load the account details.")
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
  }, [accountType, userId, allowed, refreshKey]);

  useEffect(() => {
    if (!allowed || accountType !== "doctors") {
      return undefined;
    }

    let active = true;

    const load = async () => {
      setManagementLoading(true);
      setManagementError("");

      try {
        const response = await getAdminDoctorDetails(userId);
        if (active) setManagedDoctor(response.doctor);
      } catch (requestError) {
        if (active) {
          setManagementError(
            getApiError(requestError, "Could not load doctor management details.")
          );
        }
      } finally {
        if (active) setManagementLoading(false);
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [accountType, userId, allowed, refreshKey]);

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
          <h2 className="staff-panel__title">Permission required</h2>
          <p className="staff-panel__subtitle">
            Your administrator account does not include access to{" "}
            {config.label.toLowerCase()} accounts.
          </p>
          <Link
            className="staff-button staff-button--secondary"
            to="/admin/dashboard"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  const account = data?.account;
  const isSelf = accountType === "admins" && account?.id === user?.id;
  // Staff status is managed through the dedicated, audited staff workflow so
  // every change records a reason and respects the staff status transition
  // matrix. The shared account actions remain available for other roles.
  const canActivateNow =
    accountType !== "staff" &&
    canActivate &&
    account?.status !== "active" &&
    account?.isEmailVerified;
  const canDeactivateNow =
    accountType !== "staff" &&
    canDeactivate &&
    account?.status === "active" &&
    !isSelf;

  const canEditDoctorProfile = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.DOCTORS_UPDATE
  );
  const canEditDoctorFees = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.DOCTOR_FEES_UPDATE
  );
  const canViewDoctorAvailability = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.DOCTOR_AVAILABILITY_VIEW
  );

  const canUpdateStaffProfile = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.STAFF_PROFILE_UPDATE
  );
  const canManageStaffPermissions = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.STAFF_PERMISSIONS_MANAGE
  );
  const canManageStaffStatus = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE
  );
  const canAssignStaffTasks = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN
  );

  const handleStaffUpdated = () => {
    setRefreshKey((value) => value + 1);
    setStaffActivityKey((value) => value + 1);
  };

  const handleDoctorUpdated = (updated) => {
    if (!updated) return;

    setManagedDoctor((current) => {
      if (updated.professional || updated.specialties) return updated;
      if (updated.consultationFees) {
        return {
          ...current,
          consultationFees: updated.consultationFees,
          configuredFeeCount: updated.configuredFeeCount,
        };
      }
      return current;
    });
    setRefreshKey((value) => value + 1);
  };

  const confirmStatusChange = async () => {
    if (!account || !actionMode) return;

    setActionBusy(true);

    try {
      if (actionMode === "activate") {
        await activateAdminAccount(accountType, account.id);
      } else {
        await deactivateAdminAccount(accountType, account.id);
      }

      setNotice({
        tone: "success",
        message: `${
          actionMode === "activate" ? "Activated" : "Deactivated"
        } ${account.fullName}'s account.`,
      });
      setActionMode("");
      setRefreshKey((value) => value + 1);
    } catch (requestError) {
      setNotice({
        tone: "error",
        message: getApiError(
          requestError,
          "Could not change the account status."
        ),
      });
      setActionMode("");
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="staff-page admin-users-page">
      <header className="staff-page__intro">
        <div>
          <p className="staff-page__eyebrow">User management</p>
          <h2 className="staff-page__title">
            {account?.fullName || `${config.singular} details`}
          </h2>
          <p className="staff-page__subtitle">
            {account?.email || "Account details"} · {config.singular}
          </p>
        </div>

        <div className="admin-users-intro-actions">
          <Link
            className="staff-button staff-button--secondary"
            to={`/admin/users/${accountType}`}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Back to {config.label.toLowerCase()}
          </Link>
          <button
            type="button"
            className="staff-button staff-button--ghost"
            onClick={() => setRefreshKey((value) => value + 1)}
            disabled={loading}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </header>

      <AdminUserNotice tone={notice?.tone}>{notice?.message}</AdminUserNotice>

      {loading ? (
        <section className="staff-panel">
          <AdminUserLoading label="Loading account details..." />
        </section>
      ) : error ? (
        <section className="staff-panel">
          <AdminUserError message={error} />
        </section>
      ) : (
        <>
          <section className="staff-panel">
            <div className="staff-panel__header">
              <div>
                <h3 className="staff-panel__title">
                  Account overview{" "}
                  {account && (
                    <small>{account.email}</small>
                  )}
                </h3>
                <p className="staff-panel__subtitle">
                  Safe account identity and profile information. Authentication
                  secrets and clinical records are never shown here.
                </p>
              </div>
              {account && <AccountStatusBadge status={account.status} />}
            </div>

            {account && (
              <div className="staff-profile-grid">
                <Field label="Account role">{config.singular}</Field>
                <Field label="Status">
                  <AccountStatusBadge status={account.status} />
                </Field>
                <Field label="Registered">{formatDate(account.createdAt)}</Field>
                <Field label="Last login">
                  {account.lastLoginAt
                    ? formatDateTime(account.lastLoginAt)
                    : "No recorded login"}
                </Field>
                <Field label="Email verified">
                  {account.isEmailVerified ? "Yes" : "No"}
                </Field>
                <Field label="Email">{account.email}</Field>
                <RoleSpecificFields
                  accountType={accountType}
                  account={account}
                />
              </div>
            )}
          </section>

          <section className="staff-grid staff-grid--halves">
            <div className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Account status</h3>
                  <p className="staff-panel__subtitle">
                    {account ? statusExplanation(account.status) : ""}
                  </p>
                </div>
                {account && <AccountStatusBadge status={account.status} />}
              </div>

              {account && (
                <div className="admin-users-status-panel">
                  <dl className="admin-users-status-panel__facts">
                    <div>
                      <dt>Current status</dt>
                      <dd>{FIELD_LABELS[account.status] || account.status}</dd>
                    </div>
                    <div>
                      <dt>Verification</dt>
                      <dd>
                        {account.isEmailVerified
                          ? "Verified"
                          : "Not verified"}
                      </dd>
                    </div>
                  </dl>

                  {isSelf && (
                    <p className="admin-users-help">
                      <ShieldCheck size={15} aria-hidden="true" />
                      Self-deactivation is blocked. Another active
                      administrator must make this change if required.
                    </p>
                  )}

                  <div className="admin-users-status-actions">
                    {canActivateNow && (
                      <button
                        type="button"
                        className="staff-button staff-button--primary"
                        onClick={() => setActionMode("activate")}
                      >
                        Activate account
                      </button>
                    )}
                    {canDeactivateNow && (
                      <button
                        type="button"
                        className="staff-button staff-button--danger"
                        onClick={() => setActionMode("deactivate")}
                      >
                        Deactivate account
                      </button>
                    )}
                    {!canActivateNow && !canDeactivateNow && (
                      <p className="admin-users-help">
                        No status action is available with your permissions or
                        for this account's current state.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Status history</h3>
                  <p className="staff-panel__subtitle">
                    Append-only administrative account activity. Entries cannot
                    be edited or deleted here.
                  </p>
                </div>
                <Clock3 size={18} aria-hidden="true" />
              </div>

              {(data?.statusHistory || []).length === 0 ? (
                <AdminUserEmpty
                  title="No status changes recorded"
                  description="Activation, deactivation and administrator creation events will appear here."
                />
              ) : (
                <ol className="admin-users-history">
                  {data.statusHistory.map((entry) => (
                    <li key={entry.id}>
                      <span className="admin-users-history__icon" aria-hidden="true">
                        <UserRound size={14} />
                      </span>
                      <div>
                        <strong>{entry.description}</strong>
                        <span>
                          {formatDateTime(entry.createdAt)}
                          {entry.performedBy
                            ? ` · ${entry.performedBy.fullName}`
                            : ""}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>

          {accountType === "staff" && account && (
            <>
              <AdminStaffStatusPanel
                staffId={userId}
                staff={account}
                canManage={canManageStaffStatus}
                onUpdated={handleStaffUpdated}
              />
              <AdminStaffDesignationPanel
                staffId={userId}
                staff={account}
                canEdit={canUpdateStaffProfile}
                onUpdated={handleStaffUpdated}
              />
              <AdminStaffPermissionsPanel
                staffId={userId}
                canManage={canManageStaffPermissions}
                onUpdated={handleStaffUpdated}
              />
              <AdminStaffTasksPanel
                staffId={userId}
                staff={account}
                canAssign={canAssignStaffTasks}
                onActivity={handleStaffUpdated}
              />
              <AdminStaffActivityPanel
                staffId={userId}
                refreshKey={staffActivityKey}
              />
            </>
          )}

          {accountType === "doctors" && (
            managementLoading ? (
              <section className="staff-panel">
                <AdminUserLoading label="Loading doctor management details..." />
              </section>
            ) : managementError ? (
              <section className="staff-panel">
                <AdminUserError message={managementError} />
              </section>
            ) : managedDoctor ? (
              <AdminDoctorManagementPanels
                doctorId={userId}
                doctor={managedDoctor}
                canEditProfile={canEditDoctorProfile}
                canEditFees={canEditDoctorFees}
                canViewAvailability={canViewDoctorAvailability}
                onDoctorUpdated={handleDoctorUpdated}
              />
            ) : null
          )}
        </>
      )}

      <AdminUserConfirmDialog
        open={Boolean(actionMode) && Boolean(account)}
        title={
          actionMode === "activate"
            ? `Activate ${account?.fullName}'s account?`
            : `Deactivate ${account?.fullName}'s account?`
        }
        description={
          actionMode === "activate"
            ? "The account will be able to sign in again with its existing role and permissions. Historical records are unchanged."
            : "The account will be signed out and blocked from protected workflows. Clinical, billing, appointment and audit records are preserved."
        }
        confirmLabel={
          actionMode === "activate" ? "Activate account" : "Deactivate account"
        }
        tone={actionMode === "activate" ? "primary" : "danger"}
        busy={actionBusy}
        onConfirm={confirmStatusChange}
        onCancel={() => {
          if (!actionBusy) setActionMode("");
        }}
      />
    </div>
  );
}

export default AdminUserDetailPage;
