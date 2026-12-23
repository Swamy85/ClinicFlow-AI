
import User from "../models/User.js";

import {
  registerPatient,
  authenticateUser,
} from "../services/auth.service.js";

import {
  createSession,
  revokeSession,
} from "../services/session.service.js";

import {
  clearAuthCookie,
} from "../utils/authCookie.js";

import {
  verifyEmailToken,
  resendEmailVerification,
} from "../services/emailVerification.service.js";

import {
  requestPasswordReset,
  resetPassword,
} from "../services/passwordReset.service.js";

import { AUTH_CONFIG } from "../config/auth.js";
import { getEffectiveAdminPermissions } from "../constants/admin.js";
import { USER_ROLES } from "../constants/roles.js";

export const register = async (req, res) => {
  const { user, verificationEmailSent } = await registerPatient(req.body);

  res.status(201).json({
    success: true,
    message: verificationEmailSent
      ? "Patient account created successfully. Please verify your email."
      : "Patient account created successfully, but the verification email could not be sent. Please request another email.",
    data: {
      verificationEmailSent,
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        dateOfBirth: user.dateOfBirth?.toISOString().slice(0, 10) || null,
        bloodGroup: user.bloodGroup || null,
        role: user.role,
        status: user.status,
        isEmailVerified: user.isEmailVerified,
        createdAt: user.createdAt,
      },
    },
  });
};

export const login = async (req, res) => {
  const user = await authenticateUser(req.body);

  const session = await createSession(user._id);

  try {
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          lastLoginAt: new Date(),
        },
      }
    );
  } catch (error) {
    await revokeSession(session.rawToken);
    throw error;
  }

  res.status(200).json({
    success: true,
    message: "Login successful",
    data: {
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        designation: user.designation,
        status: user.status,
        profilePhotoUrl: user.role === "patient" ? user.profilePhoto?.secureUrl || null : null,
        isEmailVerified: user.isEmailVerified,
        ...(user.role === USER_ROLES.ADMIN
          ? {
              adminPermissions: getEffectiveAdminPermissions(
                user.adminPermissions
              ),
            }
          : {}),
      },
      token: session.rawToken,
      expiresAt: session.expiresAt,
    },
  });
};

export const logout = async (req, res) => {
  const authorization = req.get("authorization");
  const token = authorization && /^Bearer\s+/i.test(authorization)
    ? authorization.replace(/^Bearer\s+/i, "")
    : req.cookies?.[AUTH_CONFIG.cookie.name];

  if (token) {
    await revokeSession(token);
  }

  clearAuthCookie(res);

  res.status(200).json({
    success: true,
    message: "Logout successful",
  });
};


export const getCurrentUser = async (req, res) => {
  res.status(200).json({
    success: true,
    message: "Authenticated user retrieved successfully",
    data: {
      user: {
        id: req.user.id,
        fullName: req.user.fullName,
        email: req.user.email,
        dateOfBirth: req.user.dateOfBirth || null,
        bloodGroup: req.user.bloodGroup || null,
        role: req.user.role,
        designation: req.user.designation,
        status: req.user.status,
        profilePhotoUrl: req.user.profilePhotoUrl || null,
        ...(req.user.role === USER_ROLES.ADMIN
          ? {
              adminPermissions: getEffectiveAdminPermissions(
                req.user.adminPermissions
              ),
            }
          : {}),
      },
      session: {
        id: req.session.id,
        expiresAt: req.session.expiresAt,
      },
    },
  });
};



export const verifyEmail = async (req, res) => {
  const user = await verifyEmailToken(req.body.token);

  res.status(200).json({
    success: true,
    message: "Email verified successfully. You can now log in.",
    data: {
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        status: user.status,
        isEmailVerified: user.isEmailVerified,
        emailVerifiedAt: user.emailVerifiedAt,
      },
    },
  });
};

export const resendVerificationEmailController = async (req, res) => {
  await resendEmailVerification(req.body.email);
  res.status(200).json({
    success: true,
    message: "If this email belongs to an unverified account, a verification email has been sent.",
  });
};


export const forgotPassword = async (req, res) => {
  await requestPasswordReset(req.body.email);

  // Always return the same response for known and unknown emails.
  res.status(200).json({
    success: true,
    message:
      "If an eligible account exists for this email, password reset instructions will be sent.",
  });
};

export const resetPasswordController = async (req, res) => {
  await resetPassword({
    token: req.body.token,
    newPassword: req.body.newPassword,
  });

  res.status(200).json({
    success: true,
    message:
      "Password reset successfully. Please log in with your new password.",
  });
};

