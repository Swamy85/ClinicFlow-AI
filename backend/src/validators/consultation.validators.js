import { z } from "zod";

import {
  CLINICAL_DOCUMENT_STATUSES,
  VITAL_RANGES,
} from "../constants/consultation.js";

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid ID format.");

const optionalText = (maxlength) =>
  z
    .string()
    .trim()
    .max(maxlength, `This field cannot exceed ${maxlength} characters.`)
    .optional();

const documentStatus = z.enum(CLINICAL_DOCUMENT_STATUSES).optional();

const hasEditableField = (value) =>
  Object.keys(value).some((key) => key !== "status");

const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Follow-up date must use YYYY-MM-DD format.")
  .refine(
    (value) => {
      const date = new Date(`${value}T00:00:00.000Z`);
      return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
      );
    },
    { message: "A valid calendar date is required." }
  );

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
    .min(VITAL_RANGES[key].min, `Value must be at least ${VITAL_RANGES[key].min}.`)
    .max(VITAL_RANGES[key].max, `Value must be at most ${VITAL_RANGES[key].max}.`)
    .optional();

export const symptomsSchema = z
  .object({
    chiefComplaint: optionalText(200),
    description: optionalText(2_000),
    duration: optionalText(100),
    onset: optionalText(100),
    details: optionalText(1_000),
    status: documentStatus,
  })
  .strict()
  .refine(hasEditableField, {
    message: "Enter symptom information before saving.",
  });

export const diagnosisSchema = z
  .object({
    primaryDiagnosis: optionalText(300),
    secondaryDiagnosis: optionalText(300),
    description: optionalText(2_000),
    status: documentStatus,
  })
  .strict()
  .refine(hasEditableField, {
    message: "Enter diagnosis information before saving.",
  });

export const treatmentPlanSchema = z
  .object({
    instructions: optionalText(5_000),
    notes: optionalText(2_000),
    status: documentStatus,
  })
  .strict()
  .refine(hasEditableField, {
    message: "Enter treatment-plan information before saving.",
  });

export const followUpSchema = z
  .object({
    followUpDate: z.union([calendarDateSchema, z.null()]).optional(),
    note: optionalText(500),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Enter a follow-up date or note before saving.",
  });

export const createClinicalNoteSchema = z
  .object({
    content: z
      .string()
      .trim()
      .min(1, "Clinical note content is required.")
      .max(5_000, "Clinical note content cannot exceed 5000 characters."),
    status: z.enum(CLINICAL_DOCUMENT_STATUSES).optional(),
  })
  .strict();

export const updateClinicalNoteSchema = z
  .object({
    content: z
      .string()
      .trim()
      .min(1, "Clinical note content is required.")
      .max(5_000, "Clinical note content cannot exceed 5000 characters.")
      .optional(),
    status: z.enum(CLINICAL_DOCUMENT_STATUSES).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide a note change before saving.",
  });

export const vitalsSchema = z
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
    notes: optionalText(1_000),
  })
  .strict()
  .superRefine((value, context) => {
    const fields = [
      "systolicPressure",
      "diastolicPressure",
      "heartRate",
      "respiratoryRate",
      "temperatureCelsius",
      "oxygenSaturation",
      "heightCm",
      "weightKg",
    ];

    if (!fields.some((field) => value[field] !== undefined)) {
      context.addIssue({
        code: "custom",
        path: ["measuredAt"],
        message: "Enter at least one vital measurement.",
      });
    }

    if (
      value.systolicPressure !== undefined &&
      value.diastolicPressure !== undefined &&
      value.systolicPressure <= value.diastolicPressure
    ) {
      context.addIssue({
        code: "custom",
        path: ["diastolicPressure"],
        message: "Systolic pressure must be greater than diastolic pressure.",
      });
    }
  });

export const consultationNoteParamsSchema = z.object({
  appointmentId: objectIdSchema,
  noteId: objectIdSchema,
});
