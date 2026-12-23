// Pharmacist module constants. Inventory quantities are whole units and are
// never derived from client input; all availability is calculated server-side.

const configuredExpiryWarningDays = Number(
  process.env.PHARMACY_EXPIRY_WARNING_DAYS,
);

export const PHARMACY_EXPIRY_WARNING_DAYS =
  Number.isInteger(configuredExpiryWarningDays) &&
  configuredExpiryWarningDays > 0 &&
  configuredExpiryWarningDays <= 365
    ? configuredExpiryWarningDays
    : 30;

export const PHARMACY_LIMITS = Object.freeze({
  DEFAULT_LIST_LIMIT: 20,
  MAX_LIST_LIMIT: 50,
  MAX_SEARCH_LENGTH: 120,
  MAX_PRESCRIPTION_SCAN: 1_000,
  MAX_MEDICINE_NAME_LENGTH: 160,
  MAX_TEXT_LENGTH: 160,
  MAX_NOTES_LENGTH: 500,
  MAX_REASON_LENGTH: 300,
  MAX_BATCH_NUMBER_LENGTH: 80,
  MAX_SKU_LENGTH: 60,
  MAX_QUANTITY: 1_000_000,
  MAX_REORDER_LEVEL: 1_000_000,
  MAX_DISPENSE_ITEMS: 50,
  MAX_IDEMPOTENCY_KEY_LENGTH: 120,
  DEFAULT_REORDER_LEVEL: 10,
});

export const MEDICINE_STATUS = Object.freeze({
  ACTIVE: "active",
  INACTIVE: "inactive",
});

export const MEDICINE_STATUSES = Object.freeze(Object.values(MEDICINE_STATUS));

export const MEDICINE_CATEGORIES = Object.freeze([
  "analgesic",
  "antibiotic",
  "antiviral",
  "antifungal",
  "anti-inflammatory",
  "antihistamine",
  "cardiovascular",
  "diabetes",
  "respiratory",
  "gastrointestinal",
  "dermatology",
  "vitamin",
  "vaccine",
  "other",
]);

export const MEDICINE_DOSAGE_FORMS = Object.freeze([
  "tablet",
  "capsule",
  "syrup",
  "suspension",
  "injection",
  "ointment",
  "cream",
  "drops",
  "inhaler",
  "sachet",
  "powder",
  "other",
]);

export const MEDICINE_UNITS = Object.freeze([
  "tablet",
  "capsule",
  "bottle",
  "vial",
  "ampoule",
  "tube",
  "sachet",
  "ml",
  "mg",
  "g",
  "piece",
  "unit",
]);

export const BATCH_STATUS = Object.freeze({
  ACTIVE: "active",
  NEAR_EXPIRY: "near_expiry",
  EXPIRED: "expired",
  DEPLETED: "depleted",
});

export const BATCH_STATUSES = Object.freeze(Object.values(BATCH_STATUS));

export const STOCK_TRANSACTION_TYPE = Object.freeze({
  STOCK_RECEIVED: "stock_received",
  DISPENSED: "dispensed",
  ADJUSTMENT_INCREASE: "adjustment_increase",
  ADJUSTMENT_DECREASE: "adjustment_decrease",
  EXPIRED_REMOVAL: "expired_removal",
  DAMAGED_REMOVAL: "damaged_removal",
});

export const STOCK_TRANSACTION_TYPES = Object.freeze(
  Object.values(STOCK_TRANSACTION_TYPE),
);

export const STOCK_DECREASE_TYPES = Object.freeze([
  STOCK_TRANSACTION_TYPE.DISPENSED,
  STOCK_TRANSACTION_TYPE.ADJUSTMENT_DECREASE,
  STOCK_TRANSACTION_TYPE.EXPIRED_REMOVAL,
  STOCK_TRANSACTION_TYPE.DAMAGED_REMOVAL,
]);

export const ADJUSTMENT_TYPES = Object.freeze([
  STOCK_TRANSACTION_TYPE.ADJUSTMENT_INCREASE,
  STOCK_TRANSACTION_TYPE.ADJUSTMENT_DECREASE,
  STOCK_TRANSACTION_TYPE.EXPIRED_REMOVAL,
  STOCK_TRANSACTION_TYPE.DAMAGED_REMOVAL,
]);

export const DISPENSING_STATUS = Object.freeze({
  PENDING: "pending_dispensing",
  PARTIALLY_DISPENSED: "partially_dispensed",
  FULLY_DISPENSED: "fully_dispensed",
  CANCELLED: "cancelled",
  EXPIRED: "expired",
  INELIGIBLE: "ineligible",
});

export const DISPENSING_STATUSES = Object.freeze(
  Object.values(DISPENSING_STATUS),
);

export const INVENTORY_ALERT_TYPE = Object.freeze({
  LOW_STOCK: "low_stock",
  NEAR_EXPIRY: "near_expiry",
  EXPIRED_STOCK: "expired_stock",
});

export const INVENTORY_ALERT_STATUS = Object.freeze({
  OPEN: "open",
  RESOLVED: "resolved",
});

export const PHARMACY_ACTIVITY_ACTIONS = Object.freeze({
  MEDICINE_CREATED: "pharmacy_medicine_created",
  MEDICINE_UPDATED: "pharmacy_medicine_updated",
  STOCK_RECEIVED: "pharmacy_stock_received",
  STOCK_ADJUSTED: "pharmacy_stock_adjusted",
  DISPENSING_COMPLETED: "pharmacy_dispensing_completed",
  DISPENSING_PARTIAL: "pharmacy_dispensing_partial",
  LOW_STOCK_ALERT_CREATED: "pharmacy_low_stock_alert_created",
  LOW_STOCK_ALERT_RESOLVED: "pharmacy_low_stock_alert_resolved",
  EXPIRY_ALERT_CREATED: "pharmacy_expiry_alert_created",
  EXPIRY_ALERT_RESOLVED: "pharmacy_expiry_alert_resolved",
});
