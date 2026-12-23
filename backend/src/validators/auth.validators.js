
import { z } from "zod";
import { AUTH_CONFIG } from "../config/auth.js";

export const passwordSchema = z
  .string()
  .min(
    AUTH_CONFIG.password.minimumLength,
    "Password must contain at least 8 characters"
  )
  .refine(
    (password) =>
      Buffer.byteLength(password, "utf8") <=
      AUTH_CONFIG.password.maximumBytes,
    "Password must not exceed 72 UTF-8 bytes"
  );



export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must contain at least 2 characters")
    .max(100, "Full name cannot exceed 100 characters"),

  email: z
    .string()
    .trim()
    .email("Please enter a valid email address")
    .max(254)
    .transform((email) => email.toLowerCase()),

  password: passwordSchema,

  redirect: z
    .string()
    .max(1000)
    .optional()
    .refine(
      (value) =>
        value === undefined ||
        /^\/appointments\/book(?:\?.*)?$/.test(value),
      "Invalid appointment redirect"
    ),
});



export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address")
    .max(254)
    .transform((email) => email.toLowerCase()),

  password: z
    .string()
    .min(1, "Password is required")
    .refine(
      (password) =>
        Buffer.byteLength(password, "utf8") <=
        AUTH_CONFIG.password.maximumBytes,
      "Invalid password"
    ),
});


export const verifyEmailSchema = z.object({
  token: z
    .string()
    .regex(
      /^[a-f0-9]{64}$/i,
      "Invalid verification token"
    ),
});


export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().max(254)
    .transform((email) => email.toLowerCase()),
});

export const resendVerificationSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").max(254)
    .transform((email) => email.toLowerCase()),
});


export const resetPasswordSchema = z.object({
  token: z.string().regex(
    /^[a-f0-9]{64}$/i,
    "Invalid password reset token"
  ),
  newPassword: passwordSchema,
});
