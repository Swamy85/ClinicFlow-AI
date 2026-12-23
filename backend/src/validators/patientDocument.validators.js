import { z } from "zod";

const paginationNumber = (fallback, maximum) => z.preprocess(
  (value) => value === undefined ? fallback : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  z.number().int().min(1).max(maximum),
);

export const DOCUMENT_SOURCE_TYPES = Object.freeze(["lab-report", "diagnostic-report", "prescription"]);

export const patientDocumentsQuerySchema = z.object({
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(10, 50),
  type: z.enum(["all", ...DOCUMENT_SOURCE_TYPES]).default("all"),
}).strict();

export const patientDocumentDownloadParamsSchema = z.object({
  sourceType: z.enum(DOCUMENT_SOURCE_TYPES),
  sourceRecordId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid document record ID."),
});

export const patientDocumentDownloadQuerySchema = z.object({
  download: z.preprocess((value) => value === "true" || value === "1" || value === true, z.boolean().optional()).optional(),
}).strict();
