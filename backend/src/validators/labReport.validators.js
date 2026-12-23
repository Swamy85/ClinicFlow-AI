import { z } from "zod";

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

export const labReportsQuerySchema = z
  .object({
    page: paginationNumber(1, 1_000_000),
    limit: paginationNumber(10, 50),
    // Client-supplied patient identity is accepted but never used; the
    // authenticated session patientId is the sole source of truth.
    patientId: z.string().optional(),
  })
  .strict();

// Lab report ID validation for route parameters.
export const labReportIdSchema = z.object({
  reportId: objectIdSchema,
});

export const labReportDocumentQuerySchema = z
  .object({
    download: z
      .preprocess(
        (value) => value === "true" || value === true,
        z.boolean().optional(),
      )
      .optional(),
  })
  .strict();
