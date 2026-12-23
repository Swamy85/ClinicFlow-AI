import { z } from "zod";

const normalizeContactValue = (value) => value.trim().replace(/\s+/g, " ");

const emergencyPhoneSchema = z
  .string()
  .transform(normalizeContactValue)
  .pipe(z.string().max(25, "Phone number cannot exceed 25 characters."))
  .refine(
    (value) => /^\+?[0-9().\-\s]+$/.test(value),
    "Enter a valid phone number."
  )
  .refine(
    (value) => {
      const digitCount = value.replace(/\D/g, "").length;
      return digitCount >= 7 && digitCount <= 15;
    },
    "Phone number must contain 7 to 15 digits."
  );

export const emergencyContactSchema = z
  .object({
    name: z
      .string()
      .transform(normalizeContactValue)
      .pipe(
        z
          .string()
          .min(1, "Contact name is required.")
          .max(100, "Contact name cannot exceed 100 characters.")
      ),
    relationship: z
      .string()
      .transform(normalizeContactValue)
      .pipe(
        z
          .string()
          .min(1, "Relationship is required.")
          .max(60, "Relationship cannot exceed 60 characters.")
      ),
    phone: emergencyPhoneSchema,
  })
  .strict();

const normalizeProfileName = (value) => value.trim().replace(/\s+/g, " ");

export const patientProfileSchema = z
  .object({
    fullName: z
      .string()
      .transform(normalizeProfileName)
      .pipe(
        z
          .string()
          .min(2, "Full name must contain at least 2 characters.")
          .max(100, "Full name cannot exceed 100 characters.")
      ),
    dateOfBirth: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date of birth.")
      .refine((value) => {
        const date = new Date(`${value}T00:00:00.000Z`);
        return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
      }, "Enter a valid date of birth.")
      .refine((value) => value <= new Date().toISOString().slice(0, 10), "Date of birth cannot be in the future.")
      .transform((value) => new Date(`${value}T00:00:00.000Z`))
      .or(z.literal("").transform(() => null))
      .optional(),
    bloodGroup: z
      .enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"])
      .or(z.literal("").transform(() => null))
      .optional(),
  })
  .strict();
