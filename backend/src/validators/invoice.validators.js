import { z } from "zod";
import { PATIENT_VISIBLE_INVOICE_STATUSES } from "../models/Invoice.js";

const integerParam = (fallback, max) => z.preprocess(
  (value) => value === undefined ? fallback : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  z.number().int().min(1).max(max),
);

export const patientInvoicesQuerySchema = z.object({
  page: integerParam(1, 1_000_000),
  limit: integerParam(10, 50),
  status: z.enum(["all", ...PATIENT_VISIBLE_INVOICE_STATUSES]).default("all"),
}).strict();

export const invoiceIdParamsSchema = z.object({
  invoiceId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid invoice ID."),
});
