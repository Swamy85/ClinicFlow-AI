import { STAFF_DESIGNATIONS } from "./roles.js";

export const STAFF_TASK_STATUS = Object.freeze({
  PENDING: "pending",
  IN_PROGRESS: "in_progress",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
});

export const STAFF_TASK_PRIORITY = Object.freeze({
  LOW: "low",
  NORMAL: "normal",
  HIGH: "high",
  URGENT: "urgent",
});

export const STAFF_ACTIVITY_CATEGORY = Object.freeze({
  TASK: "task",
  PROFILE: "profile",
  PATIENT: "patient",
  APPOINTMENT: "appointment",
  QUEUE: "queue",
  COMMUNICATION: "communication",
  NURSING: "nursing",
  LAB: "lab",
  BILLING: "billing",
  PHARMACY: "pharmacy",
  ACCOUNT: "account",
  CONFIGURATION: "configuration",
  AUTHENTICATION: "authentication",
  CLINICAL_ACCESS: "clinical_access",
});

export const STAFF_TASK_REFERENCE_TYPE = Object.freeze({
  TASK: "task",
  PATIENT: "patient",
  APPOINTMENT: "appointment",
  QUEUE: "queue",
  COMMUNICATION: "communication",
  NURSING_ASSIGNMENT: "nursing_assignment",
  VITALS: "vitals",
  NURSING_NOTE: "nursing_note",
  LAB_ORDER: "lab_order",
  LAB_SAMPLE: "lab_sample",
  LAB_PROCESSING: "lab_processing",
  LAB_RESULT: "lab_result",
  LAB_REPORT: "lab_report",
  INVOICE: "invoice",
  PAYMENT: "payment",
  REFUND: "refund",
  MEDICINE: "medicine",
  MEDICINE_BATCH: "medicine_batch",
  STOCK_TRANSACTION: "stock_transaction",
  DISPENSING: "dispensing",
  INVENTORY_ALERT: "inventory_alert",
  USER: "user",
  CLINIC_CONFIGURATION: "clinic_configuration",
  AUTH_SESSION: "auth_session",
  CLINICAL_NOTE: "clinical_note",
  CONSULTATION: "consultation",
  PRESCRIPTION: "prescription",
  DIAGNOSTIC_REPORT: "diagnostic_report",
  MEDICAL_HISTORY: "medical_history",
  PATIENT_DOCUMENT: "patient_document",
});

// Completed and cancelled tasks are terminal for this shared foundation.
export const STAFF_TASK_STATUS_TRANSITIONS = Object.freeze({
  [STAFF_TASK_STATUS.PENDING]: [
    STAFF_TASK_STATUS.IN_PROGRESS,
    STAFF_TASK_STATUS.COMPLETED,
    STAFF_TASK_STATUS.CANCELLED,
  ],
  [STAFF_TASK_STATUS.IN_PROGRESS]: [
    STAFF_TASK_STATUS.PENDING,
    STAFF_TASK_STATUS.COMPLETED,
    STAFF_TASK_STATUS.CANCELLED,
  ],
  [STAFF_TASK_STATUS.COMPLETED]: [],
  [STAFF_TASK_STATUS.CANCELLED]: [],
});

export const STAFF_TASK_LIMITS = Object.freeze({
  DEFAULT_LIST_LIMIT: 20,
  MAX_LIST_LIMIT: 50,
  MAX_DASHBOARD_ITEMS: 5,
  MAX_RANGE_DAYS: 31,
});

export const STAFF_ACTIVITY_LIMITS = Object.freeze({
  DEFAULT_LIST_LIMIT: 20,
  MAX_LIST_LIMIT: 50,
});

export const STAFF_DESIGNATION_LABELS = Object.freeze({
  [STAFF_DESIGNATIONS.RECEPTIONIST]: "Receptionist",
  [STAFF_DESIGNATIONS.NURSE]: "Nurse",
  [STAFF_DESIGNATIONS.LAB_TECHNICIAN]: "Lab Technician",
  [STAFF_DESIGNATIONS.LAB_SUPERVISOR]: "Lab Supervisor",
  [STAFF_DESIGNATIONS.BILLING_EXECUTIVE]: "Billing Executive",
  [STAFF_DESIGNATIONS.PHARMACIST]: "Pharmacist",
  [STAFF_DESIGNATIONS.CLINIC_COORDINATOR]: "Clinic Coordinator",
});

export const getStaffDesignationLabel = (designation) =>
  STAFF_DESIGNATION_LABELS[designation] || "Staff";
