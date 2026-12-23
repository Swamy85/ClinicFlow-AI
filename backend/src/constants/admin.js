import { DEFAULT_DOCTOR_TIMEZONE } from "../utils/scheduleTime.js";

// Clinic-wide administration uses the same clinic timezone as scheduling so
// "today" and daily trend buckets match the rest of the application.
export const ADMIN_TIMEZONE = DEFAULT_DOCTOR_TIMEZONE;

// Granular administrator permissions. An administrator with no explicit
// permission list receives the non-financial dashboard baseline only; revenue
// and audit/activity access must be granted deliberately.
export const ADMIN_PERMISSIONS = Object.freeze({
  DASHBOARD_VIEW: "admin:dashboard:view",
  FINANCE_VIEW: "admin:finance:view",
  ACTIVITY_VIEW: "admin:activity:view",
  CLINICAL_AUDIT_VIEW: "admin:clinical-audit:view",
  APPOINTMENT_REPORTS_VIEW: "admin:appointment-reports:view",
  STAFF_ACTIVITY_VIEW: "admin:staff-activity:view",
  CONFIGURATION_HISTORY_VIEW: "admin:configuration-history:view",

  // Financial management. The legacy FINANCE_VIEW permission continues to
  // gate the compact dashboard revenue strip. Phase 8.6 adds independent
  // capabilities for each financial topic so invoice or payment review does
  // not imply refund approval or processing rights.
  FINANCE_OVERVIEW_VIEW: "admin:finance:overview:view",
  FINANCE_INVOICES_VIEW: "admin:finance:invoices:view",
  FINANCE_PAYMENTS_VIEW: "admin:finance:payments:view",
  FINANCE_REFUNDS_VIEW: "admin:finance:refunds:view",
  FINANCE_REFUNDS_APPROVE: "admin:finance:refunds:approve",
  FINANCE_REFUNDS_PROCESS: "admin:finance:refunds:process",
  FINANCE_REPORTS_VIEW: "admin:finance:reports:view",

  USERS_VIEW: "admin:users:view",
  PATIENTS_VIEW: "admin:patients:view",
  DOCTORS_VIEW: "admin:doctors:view",
  STAFF_VIEW: "admin:staff:view",
  ADMINS_VIEW: "admin:admins:view",
  ACCOUNTS_ACTIVATE: "admin:accounts:activate",
  ACCOUNTS_DEACTIVATE: "admin:accounts:deactivate",
  ADMINS_CREATE: "admin:admins:create",

  // Doctor and department management. Directory and fee visibility reuse
  // DOCTORS_VIEW; mutations and availability oversight are separately granted.
  DOCTORS_CREATE: "admin:doctors:create",
  DOCTORS_UPDATE: "admin:doctors:update",
  DOCTOR_FEES_UPDATE: "admin:doctors:fees:update",
  DOCTOR_AVAILABILITY_VIEW: "admin:doctors:availability:view",

  // Staff management. Directory and detail viewing reuse STAFF_VIEW; each
  // mutation has a dedicated capability so least privilege can be preserved.
  STAFF_CREATE: "admin:staff:create",
  STAFF_PROFILE_UPDATE: "admin:staff:profile:update",
  STAFF_PERMISSIONS_MANAGE: "admin:staff:permissions:manage",
  STAFF_STATUS_MANAGE: "admin:staff:status:manage",
  STAFF_TASKS_ASSIGN: "admin:staff:tasks:assign",

  // Clinic configuration is split by topic. Viewing and changing a topic are
  // separate capabilities so an administrator can inspect settings without
  // being allowed to alter booking, service or notification behavior.
  CLINIC_PROFILE_VIEW: "admin:clinic:profile:view",
  CLINIC_PROFILE_UPDATE: "admin:clinic:profile:update",
  OPERATING_HOURS_VIEW: "admin:clinic:operating-hours:view",
  OPERATING_HOURS_UPDATE: "admin:clinic:operating-hours:update",
  DEPARTMENTS_VIEW: "admin:clinic:departments:view",
  DEPARTMENTS_UPDATE: "admin:clinic:departments:update",
  SERVICES_VIEW: "admin:clinic:services:view",
  SERVICES_UPDATE: "admin:clinic:services:update",
  APPOINTMENT_SETTINGS_VIEW: "admin:clinic:appointment-settings:view",
  APPOINTMENT_SETTINGS_UPDATE: "admin:clinic:appointment-settings:update",
  NOTIFICATION_SETTINGS_VIEW: "admin:clinic:notification-settings:view",
  NOTIFICATION_SETTINGS_UPDATE: "admin:clinic:notification-settings:update",
});

export const ADMIN_PERMISSION_VALUES = Object.freeze(
  Object.values(ADMIN_PERMISSIONS)
);

// Account directories exposed by the user-management module. These are URL
// segments, not user roles; the service maps each one to its authoritative
// User role.
export const ADMIN_ACCOUNT_TYPES = Object.freeze({
  PATIENTS: "patients",
  DOCTORS: "doctors",
  STAFF: "staff",
  ADMINS: "admins",
});

export const ADMIN_ACCOUNT_TYPE_VALUES = Object.freeze(
  Object.values(ADMIN_ACCOUNT_TYPES)
);

export const ADMIN_PERMISSION_LABELS = Object.freeze({
  [ADMIN_PERMISSIONS.DASHBOARD_VIEW]: "Dashboard overview",
  [ADMIN_PERMISSIONS.FINANCE_VIEW]: "Revenue overview",
  [ADMIN_PERMISSIONS.ACTIVITY_VIEW]: "Operational activity",
  [ADMIN_PERMISSIONS.CLINICAL_AUDIT_VIEW]: "Clinical access audit",
  [ADMIN_PERMISSIONS.APPOINTMENT_REPORTS_VIEW]: "Appointment reports",
  [ADMIN_PERMISSIONS.STAFF_ACTIVITY_VIEW]: "Staff activity reports",
  [ADMIN_PERMISSIONS.CONFIGURATION_HISTORY_VIEW]: "Configuration history",
  [ADMIN_PERMISSIONS.FINANCE_OVERVIEW_VIEW]: "Billing overview viewing",
  [ADMIN_PERMISSIONS.FINANCE_INVOICES_VIEW]: "Invoice directory and details",
  [ADMIN_PERMISSIONS.FINANCE_PAYMENTS_VIEW]: "Payment directory and details",
  [ADMIN_PERMISSIONS.FINANCE_REFUNDS_VIEW]: "Refund directory and details",
  [ADMIN_PERMISSIONS.FINANCE_REFUNDS_APPROVE]: "Refund approval and rejection",
  [ADMIN_PERMISSIONS.FINANCE_REFUNDS_PROCESS]: "Refund processing, completion and failure",
  [ADMIN_PERMISSIONS.FINANCE_REPORTS_VIEW]: "Revenue report viewing",
  [ADMIN_PERMISSIONS.USERS_VIEW]: "User management overview",
  [ADMIN_PERMISSIONS.PATIENTS_VIEW]: "Patient account viewing",
  [ADMIN_PERMISSIONS.DOCTORS_VIEW]: "Doctor account viewing",
  [ADMIN_PERMISSIONS.STAFF_VIEW]: "Staff account viewing",
  [ADMIN_PERMISSIONS.ADMINS_VIEW]: "Administrator account viewing",
  [ADMIN_PERMISSIONS.ACCOUNTS_ACTIVATE]: "Account activation",
  [ADMIN_PERMISSIONS.ACCOUNTS_DEACTIVATE]: "Account deactivation",
  [ADMIN_PERMISSIONS.ADMINS_CREATE]: "Administrator account creation",
  [ADMIN_PERMISSIONS.DOCTORS_CREATE]: "Doctor account creation",
  [ADMIN_PERMISSIONS.DOCTORS_UPDATE]: "Doctor profile updates",
  [ADMIN_PERMISSIONS.DOCTOR_FEES_UPDATE]: "Consultation fee updates",
  [ADMIN_PERMISSIONS.DOCTOR_AVAILABILITY_VIEW]: "Doctor availability oversight",
  [ADMIN_PERMISSIONS.STAFF_CREATE]: "Staff account creation",
  [ADMIN_PERMISSIONS.STAFF_PROFILE_UPDATE]: "Staff profile and designation updates",
  [ADMIN_PERMISSIONS.STAFF_PERMISSIONS_MANAGE]: "Staff permission management",
  [ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE]: "Staff account status management",
  [ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN]: "Staff task assignment and reassignment",
  [ADMIN_PERMISSIONS.CLINIC_PROFILE_VIEW]: "Clinic profile viewing",
  [ADMIN_PERMISSIONS.CLINIC_PROFILE_UPDATE]: "Clinic profile updates",
  [ADMIN_PERMISSIONS.OPERATING_HOURS_VIEW]: "Operating hours viewing",
  [ADMIN_PERMISSIONS.OPERATING_HOURS_UPDATE]: "Operating hours updates",
  [ADMIN_PERMISSIONS.DEPARTMENTS_VIEW]: "Department configuration viewing",
  [ADMIN_PERMISSIONS.DEPARTMENTS_UPDATE]: "Department configuration updates",
  [ADMIN_PERMISSIONS.SERVICES_VIEW]: "Clinic service and fee viewing",
  [ADMIN_PERMISSIONS.SERVICES_UPDATE]: "Clinic service and lab price updates",
  [ADMIN_PERMISSIONS.APPOINTMENT_SETTINGS_VIEW]:
    "Appointment settings viewing",
  [ADMIN_PERMISSIONS.APPOINTMENT_SETTINGS_UPDATE]:
    "Appointment settings updates",
  [ADMIN_PERMISSIONS.NOTIFICATION_SETTINGS_VIEW]:
    "Notification settings viewing",
  [ADMIN_PERMISSIONS.NOTIFICATION_SETTINGS_UPDATE]:
    "Notification settings updates",
});

export const ADMIN_DEFAULT_PERMISSIONS = Object.freeze([
  ADMIN_PERMISSIONS.DASHBOARD_VIEW,
]);

// Existing reporting permissions remain unchanged for compatibility.
export const ADMIN_FULL_PERMISSIONS = Object.freeze([
  ADMIN_PERMISSIONS.DASHBOARD_VIEW,
  ADMIN_PERMISSIONS.FINANCE_VIEW,
  ADMIN_PERMISSIONS.ACTIVITY_VIEW,
]);

// User-management permissions are deliberately separate from financial and
// audit reporting so each capability can be granted independently.
export const ADMIN_USER_MANAGEMENT_PERMISSIONS = Object.freeze([
  ADMIN_PERMISSIONS.USERS_VIEW,
  ADMIN_PERMISSIONS.PATIENTS_VIEW,
  ADMIN_PERMISSIONS.DOCTORS_VIEW,
  ADMIN_PERMISSIONS.STAFF_VIEW,
  ADMIN_PERMISSIONS.ADMINS_VIEW,
  ADMIN_PERMISSIONS.ACCOUNTS_ACTIVATE,
  ADMIN_PERMISSIONS.ACCOUNTS_DEACTIVATE,
  ADMIN_PERMISSIONS.ADMINS_CREATE,
]);

// The development demo administrator keeps its existing reporting permissions
// and receives only the additional user-management and doctor-management
// permissions required to exercise these sections.
export const ADMIN_DOCTOR_MANAGEMENT_PERMISSIONS = Object.freeze([
  ADMIN_PERMISSIONS.DOCTORS_CREATE,
  ADMIN_PERMISSIONS.DOCTORS_UPDATE,
  ADMIN_PERMISSIONS.DOCTOR_FEES_UPDATE,
  ADMIN_PERMISSIONS.DOCTOR_AVAILABILITY_VIEW,
]);

export const ADMIN_STAFF_MANAGEMENT_PERMISSIONS = Object.freeze([
  ADMIN_PERMISSIONS.STAFF_CREATE,
  ADMIN_PERMISSIONS.STAFF_PROFILE_UPDATE,
  ADMIN_PERMISSIONS.STAFF_PERMISSIONS_MANAGE,
  ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE,
  ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN,
]);

export const ADMIN_CLINIC_CONFIGURATION_PERMISSIONS = Object.freeze([
  ADMIN_PERMISSIONS.CLINIC_PROFILE_VIEW,
  ADMIN_PERMISSIONS.CLINIC_PROFILE_UPDATE,
  ADMIN_PERMISSIONS.OPERATING_HOURS_VIEW,
  ADMIN_PERMISSIONS.OPERATING_HOURS_UPDATE,
  ADMIN_PERMISSIONS.DEPARTMENTS_VIEW,
  ADMIN_PERMISSIONS.DEPARTMENTS_UPDATE,
  ADMIN_PERMISSIONS.SERVICES_VIEW,
  ADMIN_PERMISSIONS.SERVICES_UPDATE,
  ADMIN_PERMISSIONS.APPOINTMENT_SETTINGS_VIEW,
  ADMIN_PERMISSIONS.APPOINTMENT_SETTINGS_UPDATE,
  ADMIN_PERMISSIONS.NOTIFICATION_SETTINGS_VIEW,
  ADMIN_PERMISSIONS.NOTIFICATION_SETTINGS_UPDATE,
]);

// Financial management capabilities are granted per topic. The development
// demo administrator receives all of them so the complete 8.6 workflow can be
// exercised locally; production administrators should receive only the
// capabilities required by their role.
export const ADMIN_FINANCIAL_MANAGEMENT_PERMISSIONS = Object.freeze([
  ADMIN_PERMISSIONS.FINANCE_OVERVIEW_VIEW,
  ADMIN_PERMISSIONS.FINANCE_INVOICES_VIEW,
  ADMIN_PERMISSIONS.FINANCE_PAYMENTS_VIEW,
  ADMIN_PERMISSIONS.FINANCE_REFUNDS_VIEW,
  ADMIN_PERMISSIONS.FINANCE_REFUNDS_APPROVE,
  ADMIN_PERMISSIONS.FINANCE_REFUNDS_PROCESS,
  ADMIN_PERMISSIONS.FINANCE_REPORTS_VIEW,
]);

export const ADMIN_DEMO_PERMISSIONS = Object.freeze([
  ...ADMIN_FULL_PERMISSIONS,
  ...ADMIN_USER_MANAGEMENT_PERMISSIONS,
  ...ADMIN_DOCTOR_MANAGEMENT_PERMISSIONS,
  ...ADMIN_STAFF_MANAGEMENT_PERMISSIONS,
  ...ADMIN_CLINIC_CONFIGURATION_PERMISSIONS,
  ...ADMIN_FINANCIAL_MANAGEMENT_PERMISSIONS,
  ADMIN_PERMISSIONS.CLINICAL_AUDIT_VIEW,
  ADMIN_PERMISSIONS.APPOINTMENT_REPORTS_VIEW,
  ADMIN_PERMISSIONS.STAFF_ACTIVITY_VIEW,
  ADMIN_PERMISSIONS.CONFIGURATION_HISTORY_VIEW,
]);

export const ADMIN_ACCOUNT_ACTIONS = Object.freeze({
  ACCOUNT_ACTIVATED: "account_activated",
  ACCOUNT_DEACTIVATED: "account_deactivated",
  ADMIN_ACCOUNT_CREATED: "admin_account_created",
  DOCTOR_ACCOUNT_CREATED: "doctor_account_created",
  DOCTOR_PROFILE_UPDATED: "doctor_profile_updated",
  DOCTOR_FEES_UPDATED: "doctor_consultation_fees_updated",
  STAFF_ACCOUNT_CREATED: "staff_account_created",
  STAFF_DESIGNATION_UPDATED: "staff_designation_updated",
  STAFF_PERMISSIONS_UPDATED: "staff_permissions_updated",
  STAFF_STATUS_UPDATED: "staff_status_updated",
  STAFF_TASK_ASSIGNED: "staff_task_assigned",
  STAFF_TASK_REASSIGNED: "staff_task_reassigned",
  CLINIC_PROFILE_UPDATED: "clinic_profile_updated",
  OPERATING_HOURS_UPDATED: "clinic_operating_hours_updated",
  DEPARTMENTS_UPDATED: "clinic_departments_updated",
  SERVICE_CREATED: "clinic_service_created",
  SERVICE_UPDATED: "clinic_service_updated",
  APPOINTMENT_SETTINGS_UPDATED: "clinic_appointment_settings_updated",
  NOTIFICATION_SETTINGS_UPDATED: "clinic_notification_settings_updated",
});

export const ADMIN_ACCOUNT_ACTION_LABELS = Object.freeze({
  [ADMIN_ACCOUNT_ACTIONS.ACCOUNT_ACTIVATED]: "Account activated",
  [ADMIN_ACCOUNT_ACTIONS.ACCOUNT_DEACTIVATED]: "Account deactivated",
  [ADMIN_ACCOUNT_ACTIONS.ADMIN_ACCOUNT_CREATED]:
    "Administrator account created",
  [ADMIN_ACCOUNT_ACTIONS.DOCTOR_ACCOUNT_CREATED]: "Doctor account created",
  [ADMIN_ACCOUNT_ACTIONS.DOCTOR_PROFILE_UPDATED]: "Doctor profile updated",
  [ADMIN_ACCOUNT_ACTIONS.DOCTOR_FEES_UPDATED]: "Consultation fees updated",
  [ADMIN_ACCOUNT_ACTIONS.STAFF_ACCOUNT_CREATED]: "Staff account created",
  [ADMIN_ACCOUNT_ACTIONS.STAFF_DESIGNATION_UPDATED]:
    "Staff designation updated",
  [ADMIN_ACCOUNT_ACTIONS.STAFF_PERMISSIONS_UPDATED]:
    "Staff permissions updated",
  [ADMIN_ACCOUNT_ACTIONS.STAFF_STATUS_UPDATED]: "Staff status updated",
  [ADMIN_ACCOUNT_ACTIONS.STAFF_TASK_ASSIGNED]: "Staff task assigned",
  [ADMIN_ACCOUNT_ACTIONS.STAFF_TASK_REASSIGNED]: "Staff task reassigned",
  [ADMIN_ACCOUNT_ACTIONS.CLINIC_PROFILE_UPDATED]: "Clinic profile updated",
  [ADMIN_ACCOUNT_ACTIONS.OPERATING_HOURS_UPDATED]:
    "Clinic operating hours updated",
  [ADMIN_ACCOUNT_ACTIONS.DEPARTMENTS_UPDATED]:
    "Clinic department settings updated",
  [ADMIN_ACCOUNT_ACTIONS.SERVICE_CREATED]: "Clinic service created",
  [ADMIN_ACCOUNT_ACTIONS.SERVICE_UPDATED]: "Clinic service updated",
  [ADMIN_ACCOUNT_ACTIONS.APPOINTMENT_SETTINGS_UPDATED]:
    "Clinic appointment settings updated",
  [ADMIN_ACCOUNT_ACTIONS.NOTIFICATION_SETTINGS_UPDATED]:
    "Clinic notification settings updated",
});

export const ADMIN_LIMITS = Object.freeze({
  DEFAULT_RANGE_DAYS: 30,
  MAX_RANGE_DAYS: 90,
  DEFAULT_ACTIVITY_LIMIT: 20,
  MAX_ACTIVITY_LIMIT: 50,
  DASHBOARD_ACTIVITY_LIMIT: 10,
  MAX_TOP_SPECIALTIES: 20,
  DEFAULT_USER_LIMIT: 20,
  MAX_USER_LIMIT: 50,
  MAX_USER_SEARCH_LENGTH: 100,
  MAX_STATUS_HISTORY: 50,
});

/**
 * Resolve the permissions that should actually be enforced for an admin.
 * Legacy administrator accounts without a stored list receive the safe,
 * non-financial dashboard baseline.
 */
export const getEffectiveAdminPermissions = (storedPermissions) => {
  const permissions =
    Array.isArray(storedPermissions) && storedPermissions.length > 0
      ? storedPermissions
      : ADMIN_DEFAULT_PERMISSIONS;

  return [...new Set(permissions)];
};
