import { z } from "zod";
import { PAYMENT_STATUSES } from "../models/Payment.js";

const positiveInteger = (fallback, max) => z.preprocess(
  (value) => value === undefined ? fallback : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  z.number().int().min(1).max(max),
);

export const patientPaymentsQuerySchema = z.object({
  page: positiveInteger(1, 1_000_000),
  limit: positiveInteger(10, 50),
  status: z.enum(["all", ...PAYMENT_STATUSES]).default("all"),
}).strict();

export const paymentIdParamsSchema = z.object({
  paymentId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid payment ID."),
});

export const paymentStatusSummaryQuerySchema = z.object({}).strict();
