import { z } from "zod";

import {
  ADMIN_LIMITS,
} from "../constants/admin.js";
import {
  BILLING_PAYMENT_METHODS,
  BILLING_REFUND_STATUSES,
} from "../constants/billing.js";
import { INVOICE_STATUSES } from "../models/Invoice.js";
import { PAYMENT_STATUSES } from "../models/Payment.js";
import {
  rangeShape,
  validateRange,
} from "./admin.validators.js";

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

const searchSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() : value),
  z
    .string()
    .max(100, "Search text cannot exceed 100 characters.")
    .optional()
    .default(""),
);

const withRange = (shape) =>
  z
    .object({ ...rangeShape, ...shape })
    .strict()
    .superRefine(validateRange);

export const adminFinanceOverviewQuerySchema = withRange({});

export const adminFinanceReportQuerySchema = withRange({});

export const adminFinanceInvoiceListQuerySchema = withRange({
  status: z.enum(["all", ...INVOICE_STATUSES]).optional().default("all"),
  patientId: objectIdSchema.optional(),
  q: searchSchema,
  sort: z
    .enum(["issuedAt", "dueDate", "total", "balance"])
    .optional()
    .default("issuedAt"),
  order: z.enum(["asc", "desc"]).optional().default("desc"),
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    ADMIN_LIMITS.DEFAULT_USER_LIMIT,
    ADMIN_LIMITS.MAX_USER_LIMIT,
  ),
});

export const adminFinancePaymentListQuerySchema = withRange({
  status: z.enum(["all", ...PAYMENT_STATUSES]).optional().default("all"),
  invoiceId: objectIdSchema.optional(),
  patientId: objectIdSchema.optional(),
  paymentMethod: z.enum(BILLING_PAYMENT_METHODS).optional(),
  q: searchSchema,
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    ADMIN_LIMITS.DEFAULT_USER_LIMIT,
    ADMIN_LIMITS.MAX_USER_LIMIT,
  ),
});

export const adminFinanceRefundListQuerySchema = withRange({
  status: z.enum(["all", ...BILLING_REFUND_STATUSES]).optional().default("all"),
  paymentId: objectIdSchema.optional(),
  invoiceId: objectIdSchema.optional(),
  patientId: objectIdSchema.optional(),
  q: searchSchema,
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(
    ADMIN_LIMITS.DEFAULT_USER_LIMIT,
    ADMIN_LIMITS.MAX_USER_LIMIT,
  ),
});

export const adminFinanceInvoiceParamsSchema = z
  .object({ invoiceId: objectIdSchema })
  .strict();

export const adminFinancePaymentParamsSchema = z
  .object({ paymentId: objectIdSchema })
  .strict();

export const adminFinanceRefundParamsSchema = z
  .object({ refundId: objectIdSchema })
  .strict();

export const adminFinanceRefundApproveSchema = z
  .object({
    note: z
      .string()
      .trim()
      .max(500, "Approval note cannot exceed 500 characters.")
      .optional()
      .default(""),
  })
  .strict();

export const adminFinanceRefundRejectSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(1, "A rejection reason is required.")
      .max(300, "Rejection reason cannot exceed 300 characters."),
  })
  .strict();

export const adminFinanceRefundProcessSchema = z
  .object({
    reference: z
      .string()
      .trim()
      .max(120, "Processing reference cannot exceed 120 characters.")
      .optional()
      .default(""),
    note: z
      .string()
      .trim()
      .max(500, "Processing note cannot exceed 500 characters.")
      .optional()
      .default(""),
  })
  .strict();

export const adminFinanceRefundCompleteSchema = z
  .object({
    reference: z
      .string()
      .trim()
      .min(1, "A refund transaction reference is required.")
      .max(120, "Refund transaction reference cannot exceed 120 characters."),
    note: z
      .string()
      .trim()
      .max(500, "Completion note cannot exceed 500 characters.")
      .optional()
      .default(""),
  })
  .strict();

export const adminFinanceRefundFailSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(1, "A failure reason is required.")
      .max(300, "Failure reason cannot exceed 300 characters."),
  })
  .strict();
