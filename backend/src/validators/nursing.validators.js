import { z } from "zod";

import {
  NURSING_LIMITS,
  NURSING_LIST_STATUSES,
} from "../constants/nursing.js";
import { VITAL_RANGES } from "../constants/consultation.js";

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid ID format.");

const paginationNumber = (defaultValue, maximum) =>
  z.preprocess(
    (value) => (value === undefined
      ? defaultValue
      : typeof value === "string" && /^\d+$/.test(value)
        ? Number(value)
        : value),
    z.number().int().min(1).max(maximum)
  );

const optionalText = (maxlength, label) =>
  z
    .string()
    .trim()
    .max(maxlength, `${label} cannot exceed ${maxlength} characters.`)
    .optional();

const measuredAtSchema = z
  .string()
  .datetime({
    offset: true,
    message: "Measured time must be a valid ISO 8601 date and time.",
  })
  .refine(
    (value) => new Date(value).getTime() <= Date.now() + 60_000,
    { message: "A vital measurement cannot be recorded in the future." }
  );

const measurement = (key) =>
  z
    .number()
    .min(
      VITAL_RANGES[key].min,
      `Value must be at least ${VITAL_RANGES[key].min}.`
    )
    .max(
      VITAL_RANGES[key].max,
      `Value must be at most ${VITAL_RANGES[key].max}.`
    )
    .optional();

const vitalFields = [
  "systolicPressure",
  "diastolicPressure",
  "heartRate",
  "respiratoryRate",
  "temperatureCelsius",
  "oxygenSaturation",
  "heightCm",
  "weightKg",
];

export const nursingAppointmentIdSchema = z.object({
  appointmentId: objectIdSchema,
});

export const nursingNoteParamsSchema = z.object({
  appointmentId: objectIdSchema,
  noteId: objectIdSchema,
});

export const nursingListQuerySchema = z
  .object({
    status: z
      .enum(NURSING_LIST_STATUSES)
      .optional()
      .default("active"),
    q: z
      .string()
      .trim()
      .max(80, "Search cannot exceed 80 characters.")
      .optional()
      .default(""),
    page: paginationNumber(1, 1_000_000),
    limit: paginationNumber(
      NURSING_LIMITS.DEFAULT_LIST_LIMIT,
      NURSING_LIMITS.MAX_LIST_LIMIT
    ),
  })
  .strict();

export const nursingCandidateQuerySchema = z
  .object({
    q: z
      .string()
      .trim()
      .max(80, "Search cannot exceed 80 characters.")
      .optional()
      .default(""),
    page: paginationNumber(1, 1_000_000),
    limit: paginationNumber(
      NURSING_LIMITS.DEFAULT_LIST_LIMIT,
      NURSING_LIMITS.MAX_LIST_LIMIT
    ),
  })
  .strict();

export const nursingVitalsSchema = z
  .object({
    measuredAt: measuredAtSchema.optional(),
    systolicPressure: measurement("systolicPressure"),
    diastolicPressure: measurement("diastolicPressure"),
    heartRate: measurement("heartRate"),
    respiratoryRate: measurement("respiratoryRate"),
    temperatureCelsius: measurement("temperatureCelsius"),
    oxygenSaturation: measurement("oxygenSaturation"),
    heightCm: measurement("heightCm"),
    weightKg: measurement("weightKg"),
    notes: optionalText(1_000, "Vitals notes"),
  })
  .strict()
  .superRefine((value, context) => {
    if (!vitalFields.some((field) => value[field] !== undefined)) {
      context.addIssue({
        code: "custom",
        path: ["measuredAt"],
        message: "Enter at least one vital measurement.",
      });
    }

    const hasSystolic = value.systolicPressure !== undefined;
    const hasDiastolic = value.diastolicPressure !== undefined;
    if (hasSystolic !== hasDiastolic) {
      context.addIssue({
        code: "custom",
        path: [hasSystolic ? "diastolicPressure" : "systolicPressure"],
        message: "Record both systolic and diastolic blood pressure.",
      });
    }

    if (
      hasSystolic &&
      hasDiastolic &&
      value.systolicPressure <= value.diastolicPressure
    ) {
      context.addIssue({
        code: "custom",
        path: ["diastolicPressure"],
        message: "Systolic pressure must be greater than diastolic pressure.",
      });
    }
  });

export const nursingNoteCreateSchema = z
  .object({
    content: z
      .string()
      .trim()
      .min(1, "Nursing note content is required.")
      .max(
        NURSING_LIMITS.MAX_NOTE_LENGTH,
        `Nursing note content cannot exceed ${NURSING_LIMITS.MAX_NOTE_LENGTH} characters.`
      ),
  })
  .strict();

export const nursingNoteAmendSchema = z
  .object({
    content: z
      .string()
      .trim()
      .min(1, "Amendment content is required.")
      .max(
        NURSING_LIMITS.MAX_NOTE_LENGTH,
        `Amendment content cannot exceed ${NURSING_LIMITS.MAX_NOTE_LENGTH} characters.`
      ),
    reason: z
      .string()
      .trim()
      .max(
        NURSING_LIMITS.MAX_NOTE_REASON_LENGTH,
        `Amendment reason cannot exceed ${NURSING_LIMITS.MAX_NOTE_REASON_LENGTH} characters.`
      )
      .optional()
      .default(""),
  })
  .strict();
