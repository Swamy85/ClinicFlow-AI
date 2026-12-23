import { z } from "zod";

import {
  CONSULTATION_CURRENCY,
  DOCTOR_PROFILE_LIMITS,
  DOCTOR_SPECIALTIES,
} from "../constants/doctorProfile.js";
import { APPOINTMENT_TYPES } from "../constants/appointment.js";

const CURRENT_YEAR = new Date().getFullYear();

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid ID format.");

const specialtySchema = z.enum([...DOCTOR_SPECIALTIES]);

const yearSchema = z
  .number()
  .int("Year must be a whole number.")
  .min(DOCTOR_PROFILE_LIMITS.EARLIEST_YEAR, `Year must be ${DOCTOR_PROFILE_LIMITS.EARLIEST_YEAR} or later.`)
  .max(CURRENT_YEAR, "Year cannot be in the future.");

const normalizedText = (minimum, maximum, label) =>
  z
    .string()
    .transform((value) => value.trim().replace(/\s+/g, " "))
    .pipe(
      z
        .string()
        .min(minimum, `${label} is required.`)
        .max(maximum, `${label} cannot exceed ${maximum} characters.`)
    );

const optionalText = (maximum, label) =>
  z.preprocess(
    (value) =>
      typeof value === "string"
        ? value.trim().replace(/\s+/g, " ")
        : value,
    z
      .string()
      .max(maximum, `${label} cannot exceed ${maximum} characters.`)
      .optional()
  );

const isTwoDecimalAmount = (value) =>
  Math.abs(value * 100 - Math.round(value * 100)) < 1e-8;

const feeAmountSchema = z
  .number()
  .min(0, "Fee cannot be negative.")
  .max(
    DOCTOR_PROFILE_LIMITS.MAX_FEE_AMOUNT,
    `Fee cannot exceed ${DOCTOR_PROFILE_LIMITS.MAX_FEE_AMOUNT}.`
  )
  .refine(isTwoDecimalAmount, "Fee can have at most two decimal places.")
  .nullable();

export const professionalDetailsSchema = z
  .object({
    designation: optionalText(120, "Designation"),
    biography: optionalText(2_000, "Biography"),
    department: optionalText(120, "Department"),
  })
  .strict();

export const qualificationSchema = z
  .object({
    id: objectIdSchema.optional(),
    degree: normalizedText(1, 120, "Degree or qualification"),
    institution: normalizedText(1, 160, "Institution"),
    year: yearSchema,
    description: optionalText(500, "Description"),
  })
  .strict();

const validateUniqueQualifications = (qualifications, context) => {
  const seen = new Map();
  const usedIds = new Set();
  qualifications.forEach((qualification, index) => {
    if (qualification.id) {
      if (usedIds.has(qualification.id)) {
        context.addIssue({
          code: "custom",
          path: [index, "id"],
          message: "Each qualification must have a unique identifier.",
        });
      }
      usedIds.add(qualification.id);
    }

    const key = [
      qualification.degree.toLowerCase(),
      qualification.institution.toLowerCase(),
      qualification.year,
    ].join("|");
    if (seen.has(key)) {
      context.addIssue({
        code: "custom",
        path: [index, "degree"],
        message: "This qualification is already listed.",
      });
    } else {
      seen.set(key, index);
    }
  });
};

export const qualificationsSchema = z
  .array(qualificationSchema)
  .max(
    DOCTOR_PROFILE_LIMITS.MAX_QUALIFICATIONS,
    `You can add up to ${DOCTOR_PROFILE_LIMITS.MAX_QUALIFICATIONS} qualifications.`
  )
  .superRefine(validateUniqueQualifications);

export const specialtiesSchema = z
  .object({
    primary: specialtySchema.nullable().default(null),
    additional: z
      .array(specialtySchema)
      .max(
        DOCTOR_PROFILE_LIMITS.MAX_ADDITIONAL_SPECIALTIES,
        `You can add up to ${DOCTOR_PROFILE_LIMITS.MAX_ADDITIONAL_SPECIALTIES} additional specialties.`
      )
      .default([]),
  })
  .strict()
  .superRefine((specialties, context) => {
    if (new Set(specialties.additional).size !== specialties.additional.length) {
      context.addIssue({
        code: "custom",
        path: ["additional"],
        message: "Additional specialties cannot contain duplicates.",
      });
    }

    if (specialties.primary && specialties.additional.includes(specialties.primary)) {
      context.addIssue({
        code: "custom",
        path: ["additional"],
        message: "Additional specialties cannot repeat the primary specialty.",
      });
    }

    if (!specialties.primary && specialties.additional.length > 0) {
      context.addIssue({
        code: "custom",
        path: ["primary"],
        message: "Choose a primary specialty before adding additional specialties.",
      });
    }
  });

export const experienceEntrySchema = z
  .object({
    id: objectIdSchema.optional(),
    institution: normalizedText(1, 160, "Institution"),
    position: normalizedText(1, 120, "Position"),
    startYear: yearSchema,
    endYear: yearSchema.nullable().default(null),
    isCurrent: z.boolean().default(false),
    description: optionalText(500, "Description"),
  })
  .strict()
  .superRefine((entry, context) => {
    if (entry.isCurrent) {
      if (entry.endYear !== null) {
        context.addIssue({
          code: "custom",
          path: ["endYear"],
          message: "A current position cannot have an end year.",
        });
      }
      return;
    }

    if (entry.endYear === null) {
      context.addIssue({
        code: "custom",
        path: ["endYear"],
        message: "Enter an end year, or mark this as your current position.",
      });
      return;
    }

    if (entry.endYear < entry.startYear) {
      context.addIssue({
        code: "custom",
        path: ["endYear"],
        message: "End year cannot be earlier than the start year.",
      });
    }
  });

export const experienceSchema = z
  .array(experienceEntrySchema)
  .max(
    DOCTOR_PROFILE_LIMITS.MAX_EXPERIENCE_ENTRIES,
    `You can add up to ${DOCTOR_PROFILE_LIMITS.MAX_EXPERIENCE_ENTRIES} experience entries.`
  )
  .superRefine((entries, context) => {
    const seen = new Set();
    const usedIds = new Set();
    entries.forEach((entry, index) => {
      if (entry.id) {
        if (usedIds.has(entry.id)) {
          context.addIssue({
            code: "custom",
            path: [index, "id"],
            message: "Each experience entry must have a unique identifier.",
          });
        }
        usedIds.add(entry.id);
      }

      const key = [
        entry.institution.toLowerCase(),
        entry.position.toLowerCase(),
        entry.startYear,
        entry.endYear ?? "current",
      ].join("|");
      if (seen.has(key)) {
        context.addIssue({
          code: "custom",
          path: [index, "position"],
          message: "This experience entry is already listed.",
        });
      } else {
        seen.add(key);
      }
    });
  });

export const consultationFeeSchema = z
  .object({
    type: z.enum(Object.values(APPOINTMENT_TYPES)),
    amount: feeAmountSchema.default(null),
    currency: z.literal(CONSULTATION_CURRENCY).optional().default(CONSULTATION_CURRENCY),
  })
  .strict();

export const consultationFeesSchema = z
  .array(consultationFeeSchema)
  .max(
    Object.values(APPOINTMENT_TYPES).length,
    "Only the supported consultation types can be configured."
  )
  .superRefine((fees, context) => {
    if (new Set(fees.map((fee) => fee.type)).size !== fees.length) {
      context.addIssue({
        code: "custom",
        path: ["fees"],
        message: "Each consultation type can only appear once.",
      });
    }
  });

export const updateDoctorProfileSchema = z
  .object({
    fullName: normalizedText(2, 100, "Full name").optional(),
    professional: professionalDetailsSchema.optional(),
    qualifications: qualificationsSchema.optional(),
    specialties: specialtiesSchema.optional(),
    experience: experienceSchema.optional(),
    consultationFees: consultationFeesSchema.optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one profile section to update."
  );
