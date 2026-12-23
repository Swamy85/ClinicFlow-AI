export const ADMIN_PERMISSIONS = Object.freeze({
  DASHBOARD_VIEW: "admin:dashboard:view",
  FINANCE_VIEW: "admin:finance:view",
  ACTIVITY_VIEW: "admin:activity:view",
  CLINICAL_AUDIT_VIEW: "admin:clinical-audit:view",
  APPOINTMENT_REPORTS_VIEW: "admin:appointment-reports:view",
  STAFF_ACTIVITY_VIEW: "admin:staff-activity:view",
  CONFIGURATION_HISTORY_VIEW: "admin:configuration-history:view",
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
  DOCTORS_CREATE: "admin:doctors:create",
  DOCTORS_UPDATE: "admin:doctors:update",
  DOCTOR_FEES_UPDATE: "admin:doctors:fees:update",
  DOCTOR_AVAILABILITY_VIEW: "admin:doctors:availability:view",
  STAFF_CREATE: "admin:staff:create",
  STAFF_PROFILE_UPDATE: "admin:staff:profile:update",
  STAFF_PERMISSIONS_MANAGE: "admin:staff:permissions:manage",
  STAFF_STATUS_MANAGE: "admin:staff:status:manage",
  STAFF_TASKS_ASSIGN: "admin:staff:tasks:assign",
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

export const ADMIN_FINANCIAL_MANAGEMENT_PERMISSIONS = Object.freeze([
  ADMIN_PERMISSIONS.FINANCE_OVERVIEW_VIEW,
  ADMIN_PERMISSIONS.FINANCE_INVOICES_VIEW,
  ADMIN_PERMISSIONS.FINANCE_PAYMENTS_VIEW,
  ADMIN_PERMISSIONS.FINANCE_REFUNDS_VIEW,
  ADMIN_PERMISSIONS.FINANCE_REFUNDS_APPROVE,
  ADMIN_PERMISSIONS.FINANCE_REFUNDS_PROCESS,
  ADMIN_PERMISSIONS.FINANCE_REPORTS_VIEW,
]);

export const canViewClinicConfiguration = (user) =>
  ADMIN_CLINIC_CONFIGURATION_PERMISSIONS.some((permission) =>
    hasAdminPermission(user, permission)
  );

export const canViewFinancialManagement = (user) =>
  ADMIN_FINANCIAL_MANAGEMENT_PERMISSIONS.some((permission) =>
    hasAdminPermission(user, permission)
  );

export const ADMIN_DEFAULT_PERMISSIONS = Object.freeze([
  ADMIN_PERMISSIONS.DASHBOARD_VIEW,
]);

export const ADMIN_PERMISSION_LABELS = Object.freeze({  [ADMIN_PERMISSIONS.DASHBOARD_VIEW]: "Dashboard overview",
  [ADMIN_PERMISSIONS.FINANCE_VIEW]: "Revenue overview",
  [ADMIN_PERMISSIONS.ACTIVITY_VIEW]: "Operational activity",
  [ADMIN_PERMISSIONS.FINANCE_OVERVIEW_VIEW]: "Billing overview viewing",
  [ADMIN_PERMISSIONS.FINANCE_INVOICES_VIEW]: "Invoice directory and details",
  [ADMIN_PERMISSIONS.FINANCE_PAYMENTS_VIEW]: "Payment directory and details",
  [ADMIN_PERMISSIONS.FINANCE_REFUNDS_VIEW]: "Refund directory and details",
  [ADMIN_PERMISSIONS.FINANCE_REFUNDS_APPROVE]: "Refund approval and rejection",
  [ADMIN_PERMISSIONS.FINANCE_REFUNDS_PROCESS]: "Refund processing and completion",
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
  [ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN]: "Staff task assignment",
  [ADMIN_PERMISSIONS.CLINIC_PROFILE_VIEW]: "Clinic profile viewing",
  [ADMIN_PERMISSIONS.CLINIC_PROFILE_UPDATE]: "Clinic profile updates",
  [ADMIN_PERMISSIONS.OPERATING_HOURS_VIEW]: "Operating hours viewing",
  [ADMIN_PERMISSIONS.OPERATING_HOURS_UPDATE]: "Operating hours updates",
  [ADMIN_PERMISSIONS.DEPARTMENTS_VIEW]: "Department availability viewing",
  [ADMIN_PERMISSIONS.DEPARTMENTS_UPDATE]: "Department availability updates",
  [ADMIN_PERMISSIONS.SERVICES_VIEW]: "Clinic services viewing",
  [ADMIN_PERMISSIONS.SERVICES_UPDATE]: "Clinic services updates",
  [ADMIN_PERMISSIONS.APPOINTMENT_SETTINGS_VIEW]: "Appointment settings viewing",
  [ADMIN_PERMISSIONS.APPOINTMENT_SETTINGS_UPDATE]: "Appointment settings updates",
  [ADMIN_PERMISSIONS.NOTIFICATION_SETTINGS_VIEW]: "Notification settings viewing",
  [ADMIN_PERMISSIONS.NOTIFICATION_SETTINGS_UPDATE]: "Notification settings updates",
});

export const ACCOUNT_TYPE_CONFIG = Object.freeze({
  patients: Object.freeze({
    label: "Patients",
    singular: "Patient",
    role: "patient",
    permission: ADMIN_PERMISSIONS.PATIENTS_VIEW,
    path: "/admin/users/patients",
  }),
  doctors: Object.freeze({
    label: "Doctors",
    singular: "Doctor",
    role: "doctor",
    permission: ADMIN_PERMISSIONS.DOCTORS_VIEW,
    path: "/admin/users/doctors",
  }),
  staff: Object.freeze({
    label: "Staff",
    singular: "Staff member",
    role: "staff",
    permission: ADMIN_PERMISSIONS.STAFF_VIEW,
    path: "/admin/users/staff",
  }),
  admins: Object.freeze({
    label: "Administrators",
    singular: "Administrator",
    role: "admin",
    permission: ADMIN_PERMISSIONS.ADMINS_VIEW,
    path: "/admin/users/admins",
  }),
});

export const ACCOUNT_TYPES = Object.freeze(Object.keys(ACCOUNT_TYPE_CONFIG));

export const DESIGNATION_OPTIONS = Object.freeze([
  { value: "receptionist", label: "Receptionist" },
  { value: "nurse", label: "Nurse" },
  { value: "lab_technician", label: "Lab Technician" },
  { value: "lab_supervisor", label: "Lab Supervisor" },
  { value: "billing_executive", label: "Billing Executive" },
  { value: "pharmacist", label: "Pharmacist" },
  { value: "clinic_coordinator", label: "Clinic Coordinator" },
]);

export const DEPARTMENT_OPTIONS = Object.freeze([
  { value: "reception", label: "Reception" },
  { value: "nursing", label: "Nursing" },
  { value: "laboratory", label: "Laboratory" },
  { value: "billing", label: "Billing" },
  { value: "pharmacy", label: "Pharmacy" },
]);

// Mirrors the operational department ownership defined on the server. Clinic
// coordinators work across departments and therefore have no single department.
export const DESIGNATION_DEPARTMENT_MAP = Object.freeze({
  receptionist: "reception",
  nurse: "nursing",
  lab_technician: "laboratory",
  lab_supervisor: "laboratory",
  billing_executive: "billing",
  pharmacist: "pharmacy",
  clinic_coordinator: "",
});

// Clinical doctor catalogues mirror backend/src/constants/doctorProfile.js.
// They are intentionally separate from the operational staff departments above.
export const DOCTOR_SPECIALTY_VALUES = Object.freeze([
  "Cardiology",
  "Dermatology",
  "Neurology",
  "Pediatrics",
  "Orthopedics",
  "Dentistry",
  "Ophthalmology",
  "General Medicine",
  "ENT",
  "Psychiatry",
  "Obstetrics and Gynecology",
  "Endocrinology",
  "Gastroenterology",
  "Nephrology",
  "Pulmonology",
  "Urology",
  "Oncology",
  "Rheumatology",
  "Anesthesiology",
  "Radiology",
  "Pathology",
  "Family Medicine",
  "Internal Medicine",
  "General Surgery",
  "Physiotherapy",
]);

export const DOCTOR_DEPARTMENT_VALUES = DOCTOR_SPECIALTY_VALUES;

export const toValueOptions = (values) =>
  values.map((value) => ({ value, label: value }));

export const DOCTOR_SPECIALTY_OPTIONS = toValueOptions(DOCTOR_SPECIALTY_VALUES);
export const DOCTOR_DEPARTMENT_OPTIONS = toValueOptions(
  DOCTOR_DEPARTMENT_VALUES
);

export const ACCOUNT_STATUS_OPTIONS = Object.freeze([
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "suspended", label: "Suspended" },
  { value: "pending_verification", label: "Pending verification" },
]);

export const hasAdminPermission = (user, permission) =>
  Array.isArray(user?.adminPermissions) &&
  user.adminPermissions.includes(permission);

export const canViewAccountType = (user, accountType) => {
  const config = ACCOUNT_TYPE_CONFIG[accountType];
  return Boolean(config) && hasAdminPermission(user, config.permission);
};

export const canViewUserManagement = (user) =>
  hasAdminPermission(user, ADMIN_PERMISSIONS.USERS_VIEW) ||
  ACCOUNT_TYPES.some((accountType) => canViewAccountType(user, accountType));

export const accountTypeFromPath = (pathname = "") => {
  const match = /^\/admin\/users\/(patients|doctors|staff|admins)(?:\/|$)/.exec(
    pathname
  );
  return match ? match[1] : null;
};

export const roleLabel = (role) =>
  ({
    patient: "Patient",
    doctor: "Doctor",
    staff: "Staff",
    admin: "Administrator",
  })[role] || "Account";

export const permissionLabels = (permissions) =>
  (Array.isArray(permissions) ? permissions : []).map(
    (permission) => ADMIN_PERMISSION_LABELS[permission] || permission
  );

const STAFF_PERMISSION_GROUPS = Object.freeze([
  {
    key: "reception",
    label: "Reception, patients and appointments",
    prefixes: ["reception:", "appointment:", "patient:", "queue:"],
  },
  {
    key: "nursing",
    label: "Nursing",
    prefixes: ["nursing:"],
  },
  {
    key: "laboratory",
    label: "Laboratory",
    prefixes: ["lab:"],
  },
  {
    key: "billing",
    label: "Billing and payments",
    prefixes: ["billing:", "payment:"],
  },
  {
    key: "pharmacy",
    label: "Pharmacy",
    prefixes: ["pharmacy:", "medication:"],
  },
  {
    key: "coordination",
    label: "Coordination, staffing and reporting",
    prefixes: ["staff:", "clinic:", "coordinator:"],
  },
]);

export const staffPermissionGroupKey = (permission) =>
  STAFF_PERMISSION_GROUPS.find((group) =>
    group.prefixes.some((prefix) => permission.startsWith(prefix))
  )?.key || "coordination";

// Groups the server-supplied permission catalogue for display without
// duplicating the authoritative permission list in the frontend.
export const groupStaffPermissionCatalogue = (catalogue = []) => {
  const groups = STAFF_PERMISSION_GROUPS.map((group) => ({
    key: group.key,
    label: group.label,
    items: [],
  }));
  const byKey = new Map(groups.map((group) => [group.key, group]));

  for (const entry of catalogue) {
    const group = byKey.get(staffPermissionGroupKey(entry.value));
    if (group) group.items.push(entry);
  }

  return groups.filter((group) => group.items.length > 0);
};
