// Billing Executive workflow constants. Monetary values use the existing
// decimal-number representation used by Invoice and Payment. All server-side
// calculations are rounded to two decimal places.

export const BILLING_CURRENCY = "INR";
export const BILLING_DEFAULT_DUE_DAYS = 14;

export const BILLING_PAYMENT_METHODS = Object.freeze([
  "cash",
  "upi",
  "card",
  "bank_transfer",
  "other",
]);

export const BILLING_CHARGE_SOURCE_TYPES = Object.freeze({
  CONSULTATION: "consultation",
  LAB_TEST: "lab_test",
});

export const BILLING_REFUND_STATUS = Object.freeze({
  REQUESTED: "requested",
  PENDING_APPROVAL: "pending_approval",
  APPROVED: "approved",
  REJECTED: "rejected",
  PROCESSING: "processing",
  COMPLETED: "completed",
  FAILED: "failed",
  CANCELLED: "cancelled",
});

export const BILLING_REFUND_STATUSES = Object.freeze(
  Object.values(BILLING_REFUND_STATUS)
);

// A request may only be approved/rejected before processing starts. Approved
// refunds must be explicitly processed and then completed or failed.
export const BILLING_REFUND_TRANSITIONS = Object.freeze({
  [BILLING_REFUND_STATUS.REQUESTED]: [
    BILLING_REFUND_STATUS.PENDING_APPROVAL,
    BILLING_REFUND_STATUS.CANCELLED,
  ],
  [BILLING_REFUND_STATUS.PENDING_APPROVAL]: [
    BILLING_REFUND_STATUS.APPROVED,
    BILLING_REFUND_STATUS.REJECTED,
    BILLING_REFUND_STATUS.CANCELLED,
  ],
  [BILLING_REFUND_STATUS.APPROVED]: [
    BILLING_REFUND_STATUS.PROCESSING,
    BILLING_REFUND_STATUS.CANCELLED,
  ],
  [BILLING_REFUND_STATUS.PROCESSING]: [
    BILLING_REFUND_STATUS.COMPLETED,
    BILLING_REFUND_STATUS.FAILED,
  ],
  [BILLING_REFUND_STATUS.REJECTED]: [],
  [BILLING_REFUND_STATUS.COMPLETED]: [],
  [BILLING_REFUND_STATUS.FAILED]: [],
  [BILLING_REFUND_STATUS.CANCELLED]: [],
});

// Only these statuses reserve refundable value. Completed refunds are counted
// separately from the payment's cumulative refunded amount.
export const BILLING_REFUND_RESERVING_STATUSES = Object.freeze([
  BILLING_REFUND_STATUS.REQUESTED,
  BILLING_REFUND_STATUS.PENDING_APPROVAL,
  BILLING_REFUND_STATUS.APPROVED,
  BILLING_REFUND_STATUS.PROCESSING,
]);

export const BILLING_ACTIVITY_ACTIONS = Object.freeze({
  INVOICE_CREATED: "billing_invoice_created",
  INVOICE_ISSUED: "billing_invoice_issued",
  INVOICE_CANCELLED: "billing_invoice_cancelled",
  CONSULTATION_CHARGE_ADDED: "billing_consultation_charge_added",
  LAB_CHARGE_ADDED: "billing_lab_charge_added",
  PAYMENT_RECORDED: "billing_payment_recorded",
  REFUND_REQUESTED: "billing_refund_requested",
  REFUND_APPROVED: "billing_refund_approved",
  REFUND_REJECTED: "billing_refund_rejected",
  REFUND_PROCESSING: "billing_refund_processing",
  REFUND_COMPLETED: "billing_refund_completed",
  REFUND_FAILED: "billing_refund_failed",
  OUTSTANDING_FOLLOW_UP: "billing_outstanding_follow_up",
});

export const BILLING_LIMITS = Object.freeze({
  MAX_INVOICE_ITEMS: 50,
  MAX_PAYMENT_AMOUNT: 100_000_000,
  MAX_REFUND_AMOUNT: 100_000_000,
  MAX_NOTES_LENGTH: 500,
  MAX_REASON_LENGTH: 500,
  MAX_REFERENCE_LENGTH: 120,
  MAX_SEARCH_LENGTH: 120,
  DEFAULT_LIST_LIMIT: 20,
  MAX_LIST_LIMIT: 50,
});
