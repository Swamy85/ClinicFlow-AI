import { z } from "zod";

const paginationNumber = (defaultValue, maximum) => z.preprocess(
  (value) => value === undefined ? defaultValue : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  z.number().int().min(1).max(maximum),
);

export const diagnosticReportsQuerySchema = z.object({
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(10, 50),
}).strict();

export const diagnosticReportDocumentQuerySchema = z.object({
  download: z.preprocess((value) => value === "true" || value === "1" || value === true, z.boolean().optional()).optional(),
}).strict();
