
import express from "express";

import {
  register,
  login,
  logout,
  getCurrentUser,
  verifyEmail,
  resendVerificationEmailController,
} from "../../controllers/auth.controller.js";

import validate from "../../middleware/validate.middleware.js";
import { authenticate } from "../../middleware/auth.middleware.js";

import { authRateLimiter } from "../../middleware/authRateLimit.middleware.js";

import {
  registerSchema,
  loginSchema,
  verifyEmailSchema,    
  resendVerificationSchema,
} from "../../validators/auth.validators.js";

import {
  forgotPassword,
  resetPasswordController,
} from "../../controllers/auth.controller.js";

import {
  forgotPasswordSchema,
  resetPasswordSchema,
} from "../../validators/auth.validators.js";

const router = express.Router();

// Public routes
router.post(
  "/register",
  authRateLimiter,
  validate(registerSchema),
  register
);

router.post(
  "/login",
  authRateLimiter,
  validate(loginSchema),
  login
);

router.post(
  "/verify-email",
  authRateLimiter,
  validate(verifyEmailSchema),
  verifyEmail
);

router.post(
  "/resend-verification",
  authRateLimiter,
  validate(resendVerificationSchema),
  resendVerificationEmailController
);


router.post(
  "/forgot-password",
  authRateLimiter,
  validate(forgotPasswordSchema),
  forgotPassword
);

router.post(
  "/reset-password",
  authRateLimiter,
  validate(resetPasswordSchema),
  resetPasswordController
);


// Protected route
router.get("/me", authenticate, getCurrentUser);

// Logout remains accessible so expired sessions can also clear their cookies.
router.post("/logout", logout);

export default router;
