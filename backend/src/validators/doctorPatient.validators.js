import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ID format.");

const paginationNumber = (fallback, maximum) => z.preprocess(
  (value) => value === undefined
    ? fallback
    : typeof value === "string" && /^\d+$/.test(value)
      ? Number(value)
      : value,
  z.number().int().min(1).max(maximum)
);

export const doctorPatientRelationshipValues = ["all", "upcoming", "past"];

export const doctorPatientsQuerySchema = z.object({
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(10, 50),
  search: z.string().trim().max(120, "Search cannot exceed 120 characters.").optional(),
  relationship: z.enum(doctorPatientRelationshipValues).default("all"),
}).strict();

export const doctorPatientParamsSchema = z.object({
  patientId: objectId,
}).strict();
