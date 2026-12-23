
import { STAFF_DESIGNATIONS } from "./roles.js";

export const STAFF_PERMISSIONS = Object.freeze({
  RECEPTION_ACCESS: "reception:access",

  APPOINTMENT_VIEW: "appointment:view",
  APPOINTMENT_CREATE: "appointment:create",
  APPOINTMENT_UPDATE: "appointment:update",
  APPOINTMENT_CHECK_IN: "appointment:check-in",

  PATIENT_BASIC_VIEW: "patient:basic:view",
  PATIENT_REGISTER: "patient:register",
  PATIENT_COMMUNICATE: "patient:communicate",

  QUEUE_VIEW: "queue:view",
  QUEUE_MANAGE: "queue:manage",

  NURSING_VIEW: "nursing:view",
  VITALS_RECORD: "nursing:vitals:record",

  LAB_ORDER_VIEW: "lab:order:view",
  LAB_SAMPLE_UPDATE: "lab:sample:update",
  LAB_RESULT_RECORD: "lab:result:record",
  LAB_RESULT_VERIFY: "lab:result:verify",

  BILLING_VIEW: "billing:view",
  BILLING_CREATE: "billing:create",
  PAYMENT_RECORD: "billing:payment:record",
  BILLING_REFUND_REQUEST: "billing:refund:request",
  BILLING_REFUND_APPROVE: "billing:refund:approve",
  BILLING_REFUND_PROCESS: "billing:refund:process",

  PHARMACY_VIEW: "pharmacy:view",
  MEDICATION_DISPENSE: "pharmacy:medication:dispense",
  PHARMACY_STOCK_RECEIVE: "pharmacy:stock:receive",
  PHARMACY_STOCK_ADJUST: "pharmacy:stock:adjust",
  PHARMACY_BATCH_MANAGE: "pharmacy:batch:manage",
  PHARMACY_THRESHOLD_MANAGE: "pharmacy:threshold:manage",

  STAFF_VIEW: "staff:view",
  STAFF_MANAGE: "staff:manage",
  CLINIC_REPORT_VIEW: "clinic:report:view",

  COORDINATOR_ACCESS: "coordinator:access",
  COORDINATOR_DASHBOARD_VIEW: "coordinator:dashboard:view",
  COORDINATOR_STAFF_VIEW: "coordinator:staff:view",
  COORDINATOR_TASK_VIEW: "coordinator:task:view",
  COORDINATOR_TASK_ASSIGN: "coordinator:task:assign",
  COORDINATOR_TASK_REASSIGN: "coordinator:task:reassign",
  COORDINATOR_TASK_STATUS_UPDATE: "coordinator:task:status:update",
  COORDINATOR_DEPARTMENT_VIEW: "coordinator:department:view",
  COORDINATOR_APPOINTMENT_FLOW_VIEW: "coordinator:appointment-flow:view",
  COORDINATOR_REPORT_VIEW: "coordinator:report:view",
});

// Each designation receives only its required operational permissions.
export const STAFF_DESIGNATION_PERMISSIONS = Object.freeze({
  [STAFF_DESIGNATIONS.RECEPTIONIST]: [
    STAFF_PERMISSIONS.RECEPTION_ACCESS,
    STAFF_PERMISSIONS.APPOINTMENT_VIEW,
    STAFF_PERMISSIONS.APPOINTMENT_CREATE,
    STAFF_PERMISSIONS.APPOINTMENT_UPDATE,
    STAFF_PERMISSIONS.APPOINTMENT_CHECK_IN,
    STAFF_PERMISSIONS.PATIENT_BASIC_VIEW,
    STAFF_PERMISSIONS.PATIENT_REGISTER,
    STAFF_PERMISSIONS.PATIENT_COMMUNICATE,
    STAFF_PERMISSIONS.QUEUE_VIEW,
    STAFF_PERMISSIONS.QUEUE_MANAGE,
  ],

  [STAFF_DESIGNATIONS.NURSE]: [
    STAFF_PERMISSIONS.PATIENT_BASIC_VIEW,
    STAFF_PERMISSIONS.NURSING_VIEW,
    STAFF_PERMISSIONS.VITALS_RECORD,
  ],

  [STAFF_DESIGNATIONS.LAB_TECHNICIAN]: [
    STAFF_PERMISSIONS.PATIENT_BASIC_VIEW,
    STAFF_PERMISSIONS.LAB_ORDER_VIEW,
    STAFF_PERMISSIONS.LAB_SAMPLE_UPDATE,
    STAFF_PERMISSIONS.LAB_RESULT_RECORD,
  ],

  // A laboratory supervisor verifies submitted laboratory results and report
  // documents. Verification is intentionally separate from result entry so a
  // technician cannot approve their own work.
  [STAFF_DESIGNATIONS.LAB_SUPERVISOR]: [
    STAFF_PERMISSIONS.PATIENT_BASIC_VIEW,
    STAFF_PERMISSIONS.LAB_ORDER_VIEW,
    STAFF_PERMISSIONS.LAB_RESULT_VERIFY,
  ],

  [STAFF_DESIGNATIONS.BILLING_EXECUTIVE]: [
    STAFF_PERMISSIONS.PATIENT_BASIC_VIEW,
    STAFF_PERMISSIONS.BILLING_VIEW,
    STAFF_PERMISSIONS.BILLING_CREATE,
    STAFF_PERMISSIONS.PAYMENT_RECORD,
    STAFF_PERMISSIONS.BILLING_REFUND_REQUEST,
    STAFF_PERMISSIONS.BILLING_REFUND_PROCESS,
  ],

  // Pharmacy inventory permissions are deliberately separate from dispensing
  // so future pharmacist roles can receive stock without adjusting it.
  [STAFF_DESIGNATIONS.PHARMACIST]: [
    STAFF_PERMISSIONS.PHARMACY_VIEW,
    STAFF_PERMISSIONS.MEDICATION_DISPENSE,
    STAFF_PERMISSIONS.PHARMACY_STOCK_RECEIVE,
    STAFF_PERMISSIONS.PHARMACY_STOCK_ADJUST,
    STAFF_PERMISSIONS.PHARMACY_BATCH_MANAGE,
    STAFF_PERMISSIONS.PHARMACY_THRESHOLD_MANAGE,
  ],

  [STAFF_DESIGNATIONS.CLINIC_COORDINATOR]: [
    STAFF_PERMISSIONS.APPOINTMENT_VIEW,
    STAFF_PERMISSIONS.APPOINTMENT_UPDATE,
    STAFF_PERMISSIONS.PATIENT_BASIC_VIEW,
    STAFF_PERMISSIONS.BILLING_VIEW,
    STAFF_PERMISSIONS.BILLING_REFUND_APPROVE,
    STAFF_PERMISSIONS.STAFF_VIEW,
    STAFF_PERMISSIONS.CLINIC_REPORT_VIEW,
    STAFF_PERMISSIONS.COORDINATOR_ACCESS,
    STAFF_PERMISSIONS.COORDINATOR_DASHBOARD_VIEW,
    STAFF_PERMISSIONS.COORDINATOR_STAFF_VIEW,
    STAFF_PERMISSIONS.COORDINATOR_TASK_VIEW,
    STAFF_PERMISSIONS.COORDINATOR_TASK_ASSIGN,
    STAFF_PERMISSIONS.COORDINATOR_TASK_REASSIGN,
    STAFF_PERMISSIONS.COORDINATOR_TASK_STATUS_UPDATE,
    STAFF_PERMISSIONS.COORDINATOR_DEPARTMENT_VIEW,
    STAFF_PERMISSIONS.COORDINATOR_APPOINTMENT_FLOW_VIEW,
    STAFF_PERMISSIONS.COORDINATOR_REPORT_VIEW,
  ],
});

export const STAFF_PERMISSION_VALUES = Object.freeze(
  Object.values(STAFF_PERMISSIONS)
);

// High-impact permissions are surfaced as critical in the administrator
// permission workflow. They remain part of the shared catalogue (so they can
// be granted deliberately) but are never assigned implicitly.
export const STAFF_PRIVILEGED_PERMISSIONS = Object.freeze([
  STAFF_PERMISSIONS.BILLING_REFUND_APPROVE,
  STAFF_PERMISSIONS.BILLING_REFUND_PROCESS,
  STAFF_PERMISSIONS.STAFF_MANAGE,
  STAFF_PERMISSIONS.CLINIC_REPORT_VIEW,
  STAFF_PERMISSIONS.COORDINATOR_REPORT_VIEW,
]);

export const STAFF_PERMISSION_LABELS = Object.freeze({
  [STAFF_PERMISSIONS.RECEPTION_ACCESS]: "Reception workspace access",
  [STAFF_PERMISSIONS.APPOINTMENT_VIEW]: "View appointments",
  [STAFF_PERMISSIONS.APPOINTMENT_CREATE]: "Create appointments",
  [STAFF_PERMISSIONS.APPOINTMENT_UPDATE]: "Update appointments",
  [STAFF_PERMISSIONS.APPOINTMENT_CHECK_IN]: "Check in appointments",
  [STAFF_PERMISSIONS.PATIENT_BASIC_VIEW]: "View basic patient details",
  [STAFF_PERMISSIONS.PATIENT_REGISTER]: "Register patients",
  [STAFF_PERMISSIONS.PATIENT_COMMUNICATE]: "Communicate with patients",
  [STAFF_PERMISSIONS.QUEUE_VIEW]: "View queues",
  [STAFF_PERMISSIONS.QUEUE_MANAGE]: "Manage queues",
  [STAFF_PERMISSIONS.NURSING_VIEW]: "Nursing workspace access",
  [STAFF_PERMISSIONS.VITALS_RECORD]: "Record vitals",
  [STAFF_PERMISSIONS.LAB_ORDER_VIEW]: "View laboratory orders",
  [STAFF_PERMISSIONS.LAB_SAMPLE_UPDATE]: "Update laboratory samples",
  [STAFF_PERMISSIONS.LAB_RESULT_RECORD]: "Record laboratory results",
  [STAFF_PERMISSIONS.LAB_RESULT_VERIFY]: "Verify laboratory results",
  [STAFF_PERMISSIONS.BILLING_VIEW]: "View billing",
  [STAFF_PERMISSIONS.BILLING_CREATE]: "Create invoices",
  [STAFF_PERMISSIONS.PAYMENT_RECORD]: "Record payments",
  [STAFF_PERMISSIONS.BILLING_REFUND_REQUEST]: "Request refunds",
  [STAFF_PERMISSIONS.BILLING_REFUND_APPROVE]: "Approve refunds",
  [STAFF_PERMISSIONS.BILLING_REFUND_PROCESS]: "Process refunds",
  [STAFF_PERMISSIONS.PHARMACY_VIEW]: "Pharmacy workspace access",
  [STAFF_PERMISSIONS.MEDICATION_DISPENSE]: "Dispense medication",
  [STAFF_PERMISSIONS.PHARMACY_STOCK_RECEIVE]: "Receive pharmacy stock",
  [STAFF_PERMISSIONS.PHARMACY_STOCK_ADJUST]: "Adjust pharmacy stock",
  [STAFF_PERMISSIONS.PHARMACY_BATCH_MANAGE]: "Manage pharmacy batches",
  [STAFF_PERMISSIONS.PHARMACY_THRESHOLD_MANAGE]: "Manage stock thresholds",
  [STAFF_PERMISSIONS.STAFF_VIEW]: "View staff directory",
  [STAFF_PERMISSIONS.STAFF_MANAGE]: "Manage staff",
  [STAFF_PERMISSIONS.CLINIC_REPORT_VIEW]: "View clinic reports",
  [STAFF_PERMISSIONS.COORDINATOR_ACCESS]: "Coordinator workspace access",
  [STAFF_PERMISSIONS.COORDINATOR_DASHBOARD_VIEW]: "View coordinator dashboard",
  [STAFF_PERMISSIONS.COORDINATOR_STAFF_VIEW]: "View coordinator staff",
  [STAFF_PERMISSIONS.COORDINATOR_TASK_VIEW]: "View coordination tasks",
  [STAFF_PERMISSIONS.COORDINATOR_TASK_ASSIGN]: "Assign coordination tasks",
  [STAFF_PERMISSIONS.COORDINATOR_TASK_REASSIGN]: "Reassign coordination tasks",
  [STAFF_PERMISSIONS.COORDINATOR_TASK_STATUS_UPDATE]:
    "Update coordination task status",
  [STAFF_PERMISSIONS.COORDINATOR_DEPARTMENT_VIEW]:
    "View coordinator departments",
  [STAFF_PERMISSIONS.COORDINATOR_APPOINTMENT_FLOW_VIEW]:
    "View appointment flow",
  [STAFF_PERMISSIONS.COORDINATOR_REPORT_VIEW]: "View coordinator reports",
});

export const getStaffBaselinePermissions = (designation) => [
  ...(STAFF_DESIGNATION_PERMISSIONS[designation] || []),
];

export const getStaffPermissionOverrides = (user) => {
  const granted = Array.isArray(user?.staffPermissions?.granted)
    ? user.staffPermissions.granted
    : [];
  const revoked = Array.isArray(user?.staffPermissions?.revoked)
    ? user.staffPermissions.revoked
    : [];

  return {
    granted: [...new Set(granted)],
    revoked: [...new Set(revoked)],
  };
};

/**
 * Resolve the permissions enforced for a staff account.
 *
 * Designation permissions remain the baseline (existing policy). An
 * administrator may grant additional catalogue permissions or revoke a
 * baseline permission; revocations always win. Accepting either a designation
 * string or a User document keeps the existing staff self-service callers
 * working while allowing per-account overrides.
 */
export const getEffectiveStaffPermissions = (userOrDesignation) => {
  const user =
    typeof userOrDesignation === "string"
      ? { designation: userOrDesignation }
      : userOrDesignation;

  const baseline = getStaffBaselinePermissions(user?.designation);
  const { granted, revoked } = getStaffPermissionOverrides(user);
  const revokedSet = new Set(revoked);

  return [...new Set([...baseline, ...granted])].filter(
    (permission) => !revokedSet.has(permission)
  );
};

export const getStaffPermissionCatalogue = () =>
  STAFF_PERMISSION_VALUES.map((value) => ({
    value,
    label: STAFF_PERMISSION_LABELS[value] || value,
    critical: STAFF_PRIVILEGED_PERMISSIONS.includes(value),
  }));
