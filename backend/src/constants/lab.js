// Laboratory workflow state. These values are deliberately separate from the
// existing patient-facing LabReport statuses so a laboratory result can be
// verified before it is ever released to the patient portal.

export const LAB_ORDER_STATUS = Object.freeze({
  PENDING: "pending",
  PROCESSING: "processing",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
});

export const LAB_ORDER_PRIORITY = Object.freeze({
  ROUTINE: "routine",
  URGENT: "urgent",
  STAT: "stat",
});

export const LAB_ORDER_LIST_FILTERS = Object.freeze([
  "all",
  "pending",
  "processing",
  "completed",
  "verification",
]);

export const LAB_SAMPLE_STATUS = Object.freeze({
  AWAITING_COLLECTION: "awaiting_collection",
  COLLECTED: "collected",
  RECEIVED: "received",
  PROCESSING: "processing",
  PROCESSED: "processed",
  REJECTED: "rejected",
  RECOLLECTION_REQUIRED: "recollection_required",
});

export const LAB_SAMPLE_STATUSES = Object.freeze(
  Object.values(LAB_SAMPLE_STATUS)
);

export const LAB_SAMPLE_TERMINAL_STATUSES = Object.freeze([
  LAB_SAMPLE_STATUS.PROCESSED,
  LAB_SAMPLE_STATUS.REJECTED,
  LAB_SAMPLE_STATUS.RECOLLECTION_REQUIRED,
]);

// Recollection is never performed by editing the previous sample. A new
// sample event is created and linked to the prior event for traceability.
export const LAB_SAMPLE_STATUS_TRANSITIONS = Object.freeze({
  [LAB_SAMPLE_STATUS.COLLECTED]: [
    LAB_SAMPLE_STATUS.RECEIVED,
    LAB_SAMPLE_STATUS.PROCESSING,
    LAB_SAMPLE_STATUS.REJECTED,
    LAB_SAMPLE_STATUS.RECOLLECTION_REQUIRED,
  ],
  [LAB_SAMPLE_STATUS.RECEIVED]: [
    LAB_SAMPLE_STATUS.PROCESSING,
    LAB_SAMPLE_STATUS.REJECTED,
    LAB_SAMPLE_STATUS.RECOLLECTION_REQUIRED,
  ],
  [LAB_SAMPLE_STATUS.PROCESSING]: [
    LAB_SAMPLE_STATUS.PROCESSED,
    LAB_SAMPLE_STATUS.REJECTED,
  ],
  [LAB_SAMPLE_STATUS.PROCESSED]: [],
  [LAB_SAMPLE_STATUS.REJECTED]: [],
  [LAB_SAMPLE_STATUS.RECOLLECTION_REQUIRED]: [],
});

export const LAB_SAMPLE_TYPES = Object.freeze([
  "blood",
  "urine",
  "stool",
  "sputum",
  "swab",
  "tissue",
  "csf",
  "other",
]);

export const LAB_PROCESSING_STATUS = Object.freeze({
  IN_PROGRESS: "in_progress",
  COMPLETED: "completed",
});

export const LAB_RESULT_TYPES = Object.freeze([
  "numeric",
  "text",
  "qualitative",
]);

export const LAB_RESULT_STATUS = Object.freeze({
  DRAFT: "draft",
  SUBMITTED: "submitted",
  APPROVED: "approved",
  REJECTED: "rejected",
});

export const LAB_RESULT_EDITABLE_STATUSES = Object.freeze([
  LAB_RESULT_STATUS.DRAFT,
]);

export const LAB_REPORT_VERIFICATION_STATUS = Object.freeze({
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
});

export const LAB_LIMITS = Object.freeze({
  DEFAULT_LIST_LIMIT: 20,
  MAX_LIST_LIMIT: 50,
  MAX_ORDER_TESTS: 30,
  MAX_TEST_NAME_LENGTH: 160,
  MAX_TEST_CODE_LENGTH: 40,
  MAX_INSTRUCTIONS_LENGTH: 1_000,
  MAX_CLINICAL_INSTRUCTIONS_LENGTH: 2_000,
  MAX_COLLECTION_NOTES_LENGTH: 1_000,
  MAX_STATUS_REASON_LENGTH: 500,
  MAX_RESULT_VALUE_LENGTH: 5_000,
  MAX_RESULT_TEXT_LENGTH: 5_000,
  MAX_OBSERVATIONS_LENGTH: 2_000,
  MAX_REFERENCE_RANGE_LENGTH: 200,
  MAX_UNIT_LENGTH: 50,
  MAX_REPORT_TITLE_LENGTH: 200,
  MAX_REPORT_LAB_NAME_LENGTH: 200,
  MAX_VERIFICATION_REASON_LENGTH: 500,
  MAX_HISTORY_ITEMS: 100,
});

export const LAB_ORDER_NUMBER_PREFIX = "LAB";
export const LAB_SAMPLE_IDENTIFIER_PREFIX = "SMP";

export const LAB_ACTIVITY_ACTIONS = Object.freeze({
  ORDER_CREATED: "lab_order_created",
  SAMPLE_COLLECTED: "lab_sample_collected",
  SAMPLE_RECEIVED: "lab_sample_received",
  SAMPLE_REJECTED: "lab_sample_rejected",
  RECOLLECTION_REQUESTED: "lab_recollection_requested",
  PROCESSING_STARTED: "lab_processing_started",
  PROCESSING_COMPLETED: "lab_processing_completed",
  RESULT_DRAFTED: "lab_result_drafted",
  RESULT_UPDATED: "lab_result_updated",
  RESULT_SUBMITTED: "lab_result_submitted",
  RESULT_APPROVED: "lab_result_approved",
  RESULT_REJECTED: "lab_result_rejected",
  RESULT_AMENDED: "lab_result_amended",
  REPORT_UPLOADED: "lab_report_uploaded",
  REPORT_APPROVED: "lab_report_approved",
  REPORT_REJECTED: "lab_report_rejected",
  ORDER_RELEASED: "lab_order_released",
});

export const LAB_REFERENCE_TYPES = Object.freeze({
  ORDER: "lab_order",
  SAMPLE: "lab_sample",
  PROCESSING: "lab_processing",
  RESULT: "lab_result",
  REPORT: "lab_report",
});
