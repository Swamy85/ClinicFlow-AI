import { z } from "zod";
import {
  PRESCRIPTION_STATUSES,
  RELEASED_PRESCRIPTION_STATUSES,
} from "../models/Prescription.js";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ID format.");
const paginationNumber = (fallback, maximum) => z.preprocess(
  (value) => value === undefined ? fallback : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  z.number().int().min(1).max(maximum),
);

const HTML_OR_CONTROL = /[<>]|[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

const safeText = (max, label = "This field") => z
  .string()
  .trim()
  .max(max, `${label} cannot exceed ${max} characters.`)
  .refine(
    (value) => !HTML_OR_CONTROL.test(value),
    "Remove HTML tags or unsupported control characters."
  );

const requiredText = (max, label) => safeText(max, label).refine(
  (value) => value.length > 0,
  `${label} is required.`
);

const optionalText = (max, label) => safeText(max, label).optional();

const validUntilSchema = z
  .string()
  .trim()
  .refine((value) => {
    const date = new Date(value);
    return !Number.isNaN(date.getTime());
  }, "A valid date is required.");

const medicationSchema = z
  .object({
    medicationName: requiredText(160, "Medication name"),
    genericName: optionalText(160, "Generic name"),
    brandName: optionalText(160, "Brand name"),
    strength: optionalText(80, "Strength"),
    dosage: optionalText(120, "Dosage"),
    dosageUnit: optionalText(40, "Dosage unit"),
    route: optionalText(80, "Route"),
    frequency: optionalText(120, "Frequency"),
    duration: optionalText(120, "Duration"),
    durationValue: z.number().int().min(1).max(3_650).optional(),
    durationUnit: z.enum(["days", "weeks", "months"]).optional(),
    quantity: optionalText(80, "Quantity"),
    instructions: optionalText(500, "Medication instructions"),
    refills: z.number().int().min(0).max(99).optional(),
  })
  .strict()
  .superRefine((value, context) => {
    const hasValue = value.durationValue !== undefined;
    const hasUnit = value.durationUnit !== undefined;
    if (hasValue !== hasUnit) {
      context.addIssue({
        code: "custom",
        path: ["durationUnit"],
        message: "A duration value and unit must be provided together.",
      });
    }

    if (typeof value.duration === "string" && value.duration.length > 0) {
      const leadingNumber = /^\s*(-?\d+(?:\.\d+)?)/.exec(value.duration);
      if (leadingNumber && Number(leadingNumber[1]) <= 0) {
        context.addIssue({
          code: "custom",
          path: ["duration"],
          message: "Duration must be greater than zero.",
        });
      }
    }
  });

const medicationsSchema = z
  .array(medicationSchema)
  .min(1, "At least one medication is required.")
  .max(20, "A prescription cannot contain more than 20 medications.");

const prescriptionContentShape = {
  medications: medicationsSchema,
  instructions: optionalText(2_000, "General instructions"),
  notes: optionalText(1_000, "Additional notes"),
  validUntil: validUntilSchema.optional(),
};

const expectedUpdatedAtSchema = z
  .string()
  .datetime({ offset: true, message: "Expected update time must be a valid ISO date and time." });

const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format.")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }, "A valid calendar date is required.");

const prescriptionSearchSchema = z
  .string()
  .trim()
  .max(120, "Search cannot exceed 120 characters.");

export const prescriptionsQuerySchema = z.object({
  page: paginationNumber(1, 1_000_000),
  limit: paginationNumber(10, 50),
  status: z.enum(RELEASED_PRESCRIPTION_STATUSES).optional(),
}).strict();

export const prescriptionIdParamsSchema = z.object({ prescriptionId: objectId });
export const prescriptionDocumentQuerySchema = z.object({
  download: z.preprocess((value) => value === "true" || value === "1" || value === true, z.boolean().optional()).optional(),
}).strict();

export const doctorPrescriptionCollectionParamsSchema = z.object({
  appointmentId: objectId,
}).strict();

export const doctorPrescriptionParamsSchema = z.object({
  appointmentId: objectId,
  prescriptionId: objectId,
}).strict();

export const createPrescriptionSchema = z
  .object({
    ...prescriptionContentShape,
    submissionId: z.string().trim().min(1).max(100).optional(),
  })
  .strict();

export const updatePrescriptionSchema = z
  .object({
    medications: medicationsSchema.optional(),
    instructions: optionalText(2_000, "General instructions"),
    notes: optionalText(1_000, "Additional notes"),
    validUntil: validUntilSchema.optional(),
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one prescription change.",
  });

export const finalizePrescriptionSchema = z
  .object({
    medications: medicationsSchema.optional(),
    instructions: optionalText(2_000, "General instructions"),
    notes: optionalText(1_000, "Additional notes"),
    validUntil: validUntilSchema.optional(),
    expectedUpdatedAt: expectedUpdatedAtSchema.optional(),
  })
  .strict();

export const amendPrescriptionSchema = z
  .object({
    submissionId: z.string().trim().min(1).max(100).optional(),
    reason: optionalText(500, "Amendment reason"),
  })
  .strict();

export const doctorPrescriptionsQuerySchema = z
  .object({
    page: paginationNumber(1, 1_000_000),
    limit: paginationNumber(10, 50),
    status: z.enum(PRESCRIPTION_STATUSES).optional(),
    lifecycle: z.enum(["draft", "finalized"]).optional(),
    search: prescriptionSearchSchema.optional(),
    from: calendarDateSchema.optional(),
    to: calendarDateSchema.optional(),
    sort: z.enum(["newest", "oldest"]).optional(),
  })
  .strict()
  .refine(
    (value) =>
      !value.from ||
      !value.to ||
      new Date(`${value.from}T00:00:00.000Z`).getTime() <=
        new Date(`${value.to}T23:59:59.999Z`).getTime(),
    {
      message: "The from date cannot be after the to date.",
      path: ["from"],
    }
  );
