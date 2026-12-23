import { z } from "zod";

import {
  BILLING_LIMITS,
  BILLING_PAYMENT_METHODS,
  BILLING_REFUND_STATUSES,
} from "../constants/billing.js";
import { INVOICE_STATUSES } from "../models/Invoice.js";
import { PAYMENT_STATUSES } from "../models/Payment.js";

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

const strictObject = (shape) => z.object(shape).strict();

const twoDecimalMoney = (maximum, label, minimum = 0.01) =>
  z
    .number()
    .finite(`${label} must be a valid amount.`)
    .min(minimum, `${label} must be at least ${minimum}.`)
    .max(maximum, `${label} is too large.`)
    .refine(
      (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-8,
      { message: `${label} can have at most two decimal places.` },
    );

const optionalIdempotencyKey = z
  .string()
  .trim()
  .min(8, "Idempotency key must be at least 8 characters.")
  .max(120, "Idempotency key cannot exceed 120 characters.")
  .regex(
    /^[A-Za-z0-9._:-]+$/,
    "Idempotency key may contain only letters, numbers, dot, underscore, colon and hyphen.",
  )
  .optional();

const normalizeSearch = (value) => (typeof value === "string" ? value.trim() : value);
const searchSchema = z.preprocess(
  normalizeSearch,
  z
    .string()
    .max(
      BILLING_LIMITS.MAX_SEARCH_LENGTH,
      `Search cannot exceed ${BILLING_LIMITS.MAX_SEARCH_LENGTH} characters.`,
    )
    .optional()
    .default(""),
);

export const invoiceIdParamsSchema = z.object({
  invoiceId: objectIdSchema,
});

export const paymentIdParamsSchema = z.object({
  paymentId: objectIdSchema,
});

export const refundIdParamsSchema = z.object({
  refundId: objectIdSchema,
});

export const billingPatientSearchQuerySchema = strictObject({
  q: searchSchema,
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    BILLING_LIMITS.DEFAULT_LIST_LIMIT,
    BILLING_LIMITS.MAX_LIST_LIMIT,
  ),
});

export const consultationChargeQuerySchema = strictObject({
  patientId: objectIdSchema.optional(),
  q: searchSchema,
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    BILLING_LIMITS.DEFAULT_LIST_LIMIT,
    BILLING_LIMITS.MAX_LIST_LIMIT,
  ),
});

export const labChargeQuerySchema = strictObject({
  patientId: objectIdSchema.optional(),
  orderId: objectIdSchema.optional(),
  q: searchSchema,
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    BILLING_LIMITS.DEFAULT_LIST_LIMIT,
    BILLING_LIMITS.MAX_LIST_LIMIT,
  ),
});

const manualItemSchema = strictObject({
  description: requiredText(300, "Line item description"),
  quantity: z
    .number()
    .finite("Quantity must be a valid number.")
    .min(0.001, "Quantity must be greater than zero.")
    .max(10_000, "Quantity is too large."),
  unitPrice: twoDecimalMoney(
    BILLING_LIMITS.MAX_PAYMENT_AMOUNT,
    "Unit price",
    0,
  ),
});

export const billingInvoiceCreateSchema = strictObject({
  patientId: objectIdSchema,
  appointmentId: objectIdSchema.optional(),
  consultationId: objectIdSchema.optional(),
  labTests: z
    .array(
      strictObject({
        orderId: objectIdSchema,
        testId: objectIdSchema,
      }),
    )
    .max(BILLING_LIMITS.MAX_INVOICE_ITEMS, "Too many laboratory tests.")
    .optional()
    .default([]),
  items: z
    .array(manualItemSchema)
    .max(BILLING_LIMITS.MAX_INVOICE_ITEMS, "Too many invoice line items.")
    .optional()
    .default([]),
  dueDate: z
    .string()
    .datetime({
      offset: true,
      message: "Due date must be a valid ISO 8601 date and time.",
    })
    .optional(),
  notes: optionalText(BILLING_LIMITS.MAX_NOTES_LENGTH, "Invoice notes"),
  issue: z.boolean().optional().default(false),
  idempotencyKey: optionalIdempotencyKey,
}).superRefine((value, context) => {
  if (
    !value.appointmentId &&
    !value.consultationId &&
    value.labTests.length === 0 &&
    value.items.length === 0
  ) {
    context.addIssue({
      code: "custom",
      path: ["items"],
      message: "Add at least one consultation, laboratory test or manual charge.",
    });
  }
});

export const billingInvoiceListQuerySchema = strictObject({
  status: z.enum(["all", ...INVOICE_STATUSES]).optional().default("all"),
  patientId: objectIdSchema.optional(),
  q: searchSchema,
  sort: z.enum(["issuedAt", "dueDate", "total", "balance"]).optional().default("issuedAt"),
  order: z.enum(["asc", "desc"]).optional().default("desc"),
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    BILLING_LIMITS.DEFAULT_LIST_LIMIT,
    BILLING_LIMITS.MAX_LIST_LIMIT,
  ),
});

export const outstandingInvoiceListQuerySchema = strictObject({
  status: z
    .enum(["all", "unpaid", "partially_paid", "overdue", "issued"])
    .optional()
    .default("all"),
  patientId: objectIdSchema.optional(),
  q: searchSchema,
  sort: z.enum(["issuedAt", "dueDate", "total", "balance"]).optional().default("dueDate"),
  order: z.enum(["asc", "desc"]).optional().default("asc"),
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    BILLING_LIMITS.DEFAULT_LIST_LIMIT,
    BILLING_LIMITS.MAX_LIST_LIMIT,
  ),
});

export const billingInvoiceCancelSchema = strictObject({
  reason: requiredText(300, "Cancellation reason"),
});

export const billingInvoiceFollowUpSchema = strictObject({
  note: requiredText(BILLING_LIMITS.MAX_NOTES_LENGTH, "Follow-up note"),
});

export const billingPaymentCreateSchema = strictObject({
  amount: twoDecimalMoney(
    BILLING_LIMITS.MAX_PAYMENT_AMOUNT,
    "Payment amount",
  ),
  paymentMethod: z.enum(BILLING_PAYMENT_METHODS, {
    message: "Choose a valid payment method.",
  }),
  transactionReference: optionalText(
    BILLING_LIMITS.MAX_REFERENCE_LENGTH,
    "Transaction reference",
  ),
  paidAt: z
    .string()
    .datetime({
      offset: true,
      message: "Payment date must be a valid ISO 8601 date and time.",
    })
    .optional(),
  notes: optionalText(BILLING_LIMITS.MAX_NOTES_LENGTH, "Payment notes"),
  idempotencyKey: optionalIdempotencyKey,
});

export const billingPaymentListQuerySchema = strictObject({
  status: z.enum(["all", ...PAYMENT_STATUSES]).optional().default("all"),
  invoiceId: objectIdSchema.optional(),
  patientId: objectIdSchema.optional(),
  scope: z.enum(["all", "refundable"]).optional().default("all"),
  q: searchSchema,
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    BILLING_LIMITS.DEFAULT_LIST_LIMIT,
    BILLING_LIMITS.MAX_LIST_LIMIT,
  ),
});

export const billingRefundCreateSchema = strictObject({
  paymentId: objectIdSchema,
  amount: twoDecimalMoney(
    BILLING_LIMITS.MAX_REFUND_AMOUNT,
    "Refund amount",
  ),
  reason: requiredText(BILLING_LIMITS.MAX_REASON_LENGTH, "Refund reason"),
  idempotencyKey: optionalIdempotencyKey,
});

export const billingRefundListQuerySchema = strictObject({
  status: z.enum(["all", ...BILLING_REFUND_STATUSES]).optional().default("all"),
  paymentId: objectIdSchema.optional(),
  invoiceId: objectIdSchema.optional(),
  patientId: objectIdSchema.optional(),
  q: searchSchema,
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    BILLING_LIMITS.DEFAULT_LIST_LIMIT,
    BILLING_LIMITS.MAX_LIST_LIMIT,
  ),
});

export const billingRefundApproveSchema = strictObject({
  note: optionalText(BILLING_LIMITS.MAX_NOTES_LENGTH, "Approval note"),
});

export const billingRefundRejectSchema = strictObject({
  reason: requiredText(BILLING_LIMITS.MAX_REASON_LENGTH, "Rejection reason"),
});

export const billingRefundProcessSchema = strictObject({
  reference: optionalText(
    BILLING_LIMITS.MAX_REFERENCE_LENGTH,
    "Processing reference",
  ),
  note: optionalText(BILLING_LIMITS.MAX_NOTES_LENGTH, "Processing note"),
});

export const billingRefundCompleteSchema = strictObject({
  reference: requiredText(
    BILLING_LIMITS.MAX_REFERENCE_LENGTH,
    "Refund transaction reference",
  ),
  note: optionalText(BILLING_LIMITS.MAX_NOTES_LENGTH, "Completion note"),
});

export const billingRefundFailSchema = strictObject({
  reason: requiredText(BILLING_LIMITS.MAX_REASON_LENGTH, "Failure reason"),
});

export const billingRefundCancelSchema = strictObject({
  reason: optionalText(BILLING_LIMITS.MAX_REASON_LENGTH, "Cancellation reason"),
});
