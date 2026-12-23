import { z } from "zod";

import { ADMIN_LIMITS } from "../constants/admin.js";
import {
  DOCTOR_DEPARTMENTS,
  DOCTOR_SPECIALTIES,
} from "../constants/doctorProfile.js";
import { ACCOUNT_STATUS } from "../constants/roles.js";
import {
  consultationFeesSchema,
  specialtiesSchema,
} from "./doctorProfile.validators.js";
import { passwordSchema } from "./auth.validators.js";

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid doctor identifier.");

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
      typeof value === "string" ? value.trim().replace(/\s+/g, " ") : value,
    z
      .string()
      .max(maximum, `${label} cannot exceed ${maximum} characters.`)
      .optional()
  );

const integerQuery = (defaultValue, maximum) =>
  z.preprocess(
    (value) =>
      value === undefined
        ? defaultValue
        : typeof value === "string" && /^\d+$/.test(value)
          ? Number(value)
          : value,
    z.number().int().min(1).max(maximum)
  );

const specialtySchema = z.enum([...DOCTOR_SPECIALTIES]);
const departmentSchema = z.enum([...DOCTOR_DEPARTMENTS]);

export const adminDoctorParamsSchema = z
  .object({
    doctorId: objectIdSchema,
  })
  .strict();

export const adminDoctorDirectoryQuerySchema = z
  .object({
    q: z.preprocess(
      (value) => (typeof value === "string" ? value.trim() : value),
      z
        .string()
        .max(
          ADMIN_LIMITS.MAX_USER_SEARCH_LENGTH,
          `Search text cannot exceed ${ADMIN_LIMITS.MAX_USER_SEARCH_LENGTH} characters.`
        )
        .optional()
    ),
    status: z
      .enum(["all", ...Object.values(ACCOUNT_STATUS)])
      .optional()
      .default("all"),
    specialty: specialtySchema.optional(),
    department: departmentSchema.optional(),
    page: integerQuery(1, 1_000_000),
    limit: integerQuery(
      ADMIN_LIMITS.DEFAULT_USER_LIMIT,
      ADMIN_LIMITS.MAX_USER_LIMIT
    ),
  })
  .strict();

export const adminCreateDoctorSchema = z
  .object({
    fullName: normalizedText(2, 100, "Full name"),
    email: z
      .string()
      .trim()
      .email("Please enter a valid email address.")
      .max(254)
      .transform((email) => email.toLowerCase()),
    // The administrator supplies the initial credential. It is hashed before
    // storage and never echoed back; the account still has to verify its email.
    password: passwordSchema,
    designation: optionalText(120, "Designation"),
    department: departmentSchema,
    specialties: specialtiesSchema.refine(
      (value) => Boolean(value.primary),
      "Choose a primary specialty."
    ),
  })
  .strict();

const adminProfessionalDetailsSchema = z
  .object({
    designation: optionalText(120, "Designation"),
    biography: optionalText(2_000, "Biography"),
    department: departmentSchema,
  })
  .strict();

export const adminUpdateDoctorSchema = z
  .object({
    fullName: normalizedText(2, 100, "Full name").optional(),
    professional: adminProfessionalDetailsSchema.optional(),
    specialties: specialtiesSchema.optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one doctor detail to update."
  );

export const adminDoctorFeesSchema = z
  .object({
    consultationFees: consultationFeesSchema,
  })
  .strict();
