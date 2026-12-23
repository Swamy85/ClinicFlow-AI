import { z } from "zod";

import {
  ADJUSTMENT_TYPES,
  BATCH_STATUSES,
  INVENTORY_ALERT_STATUS,
  INVENTORY_ALERT_TYPE,
  MEDICINE_CATEGORIES,
  MEDICINE_DOSAGE_FORMS,
  MEDICINE_STATUSES,
  MEDICINE_UNITS,
  PHARMACY_LIMITS,
  STOCK_TRANSACTION_TYPES,
} from "../constants/pharmacy.js";

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid ID format.");

const paginationNumber = (defaultValue, maximum) =>
  z.preprocess(
    (value) =>
      value === undefined
        ? defaultValue
        : typeof value === "string" && /^\d+$/.test(value)
          ? Number(value)
          : value,
    z.number().int().min(1).max(maximum),
  );

const optionalText = (maxlength, label) =>
  z
    .string()
    .trim()
    .max(maxlength, `${label} cannot exceed ${maxlength} characters.`)
    .optional();

const requiredText = (maxlength, label) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .max(maxlength, `${label} cannot exceed ${maxlength} characters.`);

const searchSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() : value),
  z
    .string()
    .max(
      PHARMACY_LIMITS.MAX_SEARCH_LENGTH,
      `Search cannot exceed ${PHARMACY_LIMITS.MAX_SEARCH_LENGTH} characters.`,
    )
    .optional()
    .default(""),
);

const wholeQuantity = (label, maximum = PHARMACY_LIMITS.MAX_QUANTITY) =>
  z
    .number()
    .int(`${label} must be a whole number.`)
    .min(1, `${label} must be at least 1.`)
    .max(maximum, `${label} is too large.`);

const nonNegativeWhole = (label, maximum = PHARMACY_LIMITS.MAX_REORDER_LEVEL) =>
  z
    .number()
    .int(`${label} must be a whole number.`)
    .min(0, `${label} cannot be negative.`)
    .max(maximum, `${label} is too large.`);

const isoDateTime = (label) =>
  z
    .string()
    .datetime({ offset: true, message: `${label} must be a valid ISO date.` });

const optionalIdempotencyKey = z
  .string()
  .trim()
  .min(8, "Idempotency key must be at least 8 characters.")
  .max(
    PHARMACY_LIMITS.MAX_IDEMPOTENCY_KEY_LENGTH,
    `Idempotency key cannot exceed ${PHARMACY_LIMITS.MAX_IDEMPOTENCY_KEY_LENGTH} characters.`,
  )
  .regex(
    /^[A-Za-z0-9._:-]+$/,
    "Idempotency key may contain only letters, numbers, dot, underscore, colon and hyphen.",
  )
  .optional();

const strictObject = (shape) => z.object(shape).strict();

export const prescriptionIdParamsSchema = z.object({
  prescriptionId: objectIdSchema,
});

export const medicineIdParamsSchema = z.object({
  medicineId: objectIdSchema,
});

export const batchIdParamsSchema = z.object({
  batchId: objectIdSchema,
});

export const dispensingIdParamsSchema = z.object({
  dispensingId: objectIdSchema,
});

export const prescriptionListQuerySchema = strictObject({
  status: z
    .enum([
      "all",
      "pending_dispensing",
      "partially_dispensed",
      "fully_dispensed",
      "cancelled",
      "expired",
    ])
    .optional()
    .default("all"),
  q: searchSchema,
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    PHARMACY_LIMITS.DEFAULT_LIST_LIMIT,
    PHARMACY_LIMITS.MAX_LIST_LIMIT,
  ),
});

export const medicineListQuerySchema = strictObject({
  status: z.enum(["all", ...MEDICINE_STATUSES]).optional().default("all"),
  category: z.enum(MEDICINE_CATEGORIES).optional(),
  q: searchSchema,
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    PHARMACY_LIMITS.DEFAULT_LIST_LIMIT,
    PHARMACY_LIMITS.MAX_LIST_LIMIT,
  ),
});

const medicineFields = {
  name: requiredText(
    PHARMACY_LIMITS.MAX_MEDICINE_NAME_LENGTH,
    "Medicine name",
  ),
  genericName: optionalText(PHARMACY_LIMITS.MAX_TEXT_LENGTH, "Generic name"),
  brandName: optionalText(PHARMACY_LIMITS.MAX_TEXT_LENGTH, "Brand name"),
  sku: z
    .string()
    .trim()
    .max(PHARMACY_LIMITS.MAX_SKU_LENGTH, "Medicine code is too long.")
    .regex(
      /^[A-Za-z0-9._/-]+$/,
      "Medicine code may contain letters, numbers, dot, slash, underscore and hyphen.",
    )
    .optional(),
  category: z.enum(MEDICINE_CATEGORIES),
  dosageForm: z.enum(MEDICINE_DOSAGE_FORMS),
  strength: optionalText(80, "Strength"),
  unit: z.enum(MEDICINE_UNITS),
  manufacturer: optionalText(PHARMACY_LIMITS.MAX_TEXT_LENGTH, "Manufacturer"),
  reorderLevel: nonNegativeWhole("Reorder level"),
};

export const medicineCreateSchema = strictObject({
  ...medicineFields,
  status: z.enum(MEDICINE_STATUSES).optional().default("active"),
});

export const medicineUpdateSchema = strictObject({
  name: medicineFields.name.optional(),
  genericName: medicineFields.genericName,
  brandName: medicineFields.brandName,
  sku: medicineFields.sku,
  category: medicineFields.category.optional(),
  dosageForm: medicineFields.dosageForm.optional(),
  strength: medicineFields.strength,
  unit: medicineFields.unit.optional(),
  manufacturer: medicineFields.manufacturer,
  reorderLevel: medicineFields.reorderLevel.optional(),
  status: z.enum(MEDICINE_STATUSES).optional(),
}).refine((value) => Object.keys(value).length > 0, {
  message: "Provide at least one medicine field to update.",
});

export const stockReceiveSchema = strictObject({
  batchNumber: requiredText(
    PHARMACY_LIMITS.MAX_BATCH_NUMBER_LENGTH,
    "Batch number",
  ),
  quantity: wholeQuantity("Received quantity"),
  manufacturingDate: isoDateTime("Manufacturing date").optional(),
  expiryDate: isoDateTime("Expiry date"),
  supplierReference: optionalText(
    PHARMACY_LIMITS.MAX_TEXT_LENGTH,
    "Supplier reference",
  ),
  notes: optionalText(PHARMACY_LIMITS.MAX_NOTES_LENGTH, "Notes"),
}).superRefine((value, context) => {
  const expiry = new Date(value.expiryDate);
  if (expiry.getTime() <= Date.now()) {
    context.addIssue({
      code: "custom",
      path: ["expiryDate"],
      message: "Expired stock cannot be received.",
    });
  }
  if (value.manufacturingDate) {
    const manufactured = new Date(value.manufacturingDate);
    if (manufactured.getTime() >= expiry.getTime()) {
      context.addIssue({
        code: "custom",
        path: ["manufacturingDate"],
        message: "Manufacturing date must be before the expiry date.",
      });
    }
  }
});

export const stockAdjustmentSchema = strictObject({
  batchId: objectIdSchema,
  type: z.enum(ADJUSTMENT_TYPES),
  quantity: wholeQuantity("Adjustment quantity"),
  reason: requiredText(PHARMACY_LIMITS.MAX_REASON_LENGTH, "Adjustment reason"),
});

export const stockTransactionListQuerySchema = strictObject({
  medicineId: objectIdSchema.optional(),
  batchId: objectIdSchema.optional(),
  type: z.enum(["all", ...STOCK_TRANSACTION_TYPES]).optional().default("all"),
  q: searchSchema,
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    PHARMACY_LIMITS.DEFAULT_LIST_LIMIT,
    PHARMACY_LIMITS.MAX_LIST_LIMIT,
  ),
});

export const batchListQuerySchema = strictObject({
  medicineId: objectIdSchema.optional(),
  status: z.enum(["all", ...BATCH_STATUSES]).optional().default("all"),
  q: searchSchema,
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    PHARMACY_LIMITS.DEFAULT_LIST_LIMIT,
    PHARMACY_LIMITS.MAX_LIST_LIMIT,
  ),
});

export const dispenseCreateSchema = strictObject({
  items: z
    .array(
      strictObject({
        medicationIndex: z
          .number()
          .int("Medication index must be a whole number.")
          .min(0, "Medication index is invalid.")
          .max(999, "Medication index is invalid."),
        medicineId: objectIdSchema.optional(),
        quantity: wholeQuantity("Dispensing quantity"),
      }),
    )
    .min(1, "Select at least one medicine to dispense.")
    .max(
      PHARMACY_LIMITS.MAX_DISPENSE_ITEMS,
      "Too many medicines in one dispensing request.",
    ),
  notes: optionalText(PHARMACY_LIMITS.MAX_NOTES_LENGTH, "Dispensing notes"),
  idempotencyKey: optionalIdempotencyKey,
}).superRefine((value, context) => {
  const indexes = new Set();
  value.items.forEach((item, index) => {
    if (indexes.has(item.medicationIndex)) {
      context.addIssue({
        code: "custom",
        path: ["items", index, "medicationIndex"],
        message: "Each prescribed medicine may appear only once.",
      });
    }
    indexes.add(item.medicationIndex);
  });
});

export const dispensingListQuerySchema = strictObject({
  prescriptionId: objectIdSchema.optional(),
  patientId: objectIdSchema.optional(),
  q: searchSchema,
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    PHARMACY_LIMITS.DEFAULT_LIST_LIMIT,
    PHARMACY_LIMITS.MAX_LIST_LIMIT,
  ),
});

export const inventoryAlertQuerySchema = strictObject({
  type: z
    .enum([
      INVENTORY_ALERT_TYPE.LOW_STOCK,
      INVENTORY_ALERT_TYPE.NEAR_EXPIRY,
      INVENTORY_ALERT_TYPE.EXPIRED_STOCK,
    ])
    .optional()
    .default(INVENTORY_ALERT_TYPE.LOW_STOCK),
  status: z
    .enum([INVENTORY_ALERT_STATUS.OPEN, INVENTORY_ALERT_STATUS.RESOLVED, "all"])
    .optional()
    .default(INVENTORY_ALERT_STATUS.OPEN),
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    PHARMACY_LIMITS.DEFAULT_LIST_LIMIT,
    PHARMACY_LIMITS.MAX_LIST_LIMIT,
  ),
});
