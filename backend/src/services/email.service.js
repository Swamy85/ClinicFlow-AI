
import { createEmailTransporter, getConfiguredEmailFrom } from "../config/email.js";

export const sendVerificationEmail = async ({
  email,
  fullName,
  verificationUrl,
}) => {
  const transporter = createEmailTransporter();

  await transporter.sendMail({
    from: getConfiguredEmailFrom(),
    to: email,
    subject: "Verify your ClinicFlow AI account",
    text: [
      `Hello ${fullName},`,
      "",
      "Thank you for registering with ClinicFlow AI.",
      "Please verify your email address using the link below:",
      "",
      verificationUrl,
      "",
      "This verification link expires in 15 minutes.",
      "If you did not create this account, you can ignore this email.",
    ].join("\n"),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; color: #1f2937;">
        <h2 style="color: #064e3b;">Welcome to ClinicFlow AI</h2>
        <p>Hello ${escapeHtml(fullName)},</p>
        <p>Thank you for creating your account. Please verify your email address to activate it.</p>
        <p style="margin: 28px 0;">
          <a href="${escapeHtml(verificationUrl)}"
             style="background: #064e3b; color: white; padding: 12px 22px; text-decoration: none; border-radius: 6px;">
            Verify Email Address
          </a>
        </p>
        <p>This link expires in 15 minutes.</p>
        <p>If you did not create this account, you can ignore this email.</p>
        <hr style="border: 0; border-top: 1px solid #e5e7eb; margin-top: 28px;" />
        <small>ClinicFlow AI — Your clinic, connected.</small>
      </div>
    `,
  });
};

export const sendPatientCommunicationEmail = async ({
  email,
  fullName,
  subject,
  message,
}) => {
  const transporter = createEmailTransporter();

  await transporter.sendMail({
    from: getConfiguredEmailFrom(),
    to: email,
    subject,
    text: [
      `Hello ${fullName},`,
      "",
      message,
      "",
      "ClinicFlow AI",
    ].join("\n"),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; color: #1f2937;">
        <h2 style="color: #064e3b;">${escapeHtml(subject)}</h2>
        <p>Hello ${escapeHtml(fullName)},</p>
        <p>${escapeHtml(message)}</p>
        <hr style="border: 0; border-top: 1px solid #e5e7eb; margin-top: 28px;" />
        <small>ClinicFlow AI</small>
      </div>
    `,
  });
};

const escapeHtml = (value) => {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
};


export const sendPasswordResetEmail = async ({
  email,
  fullName,
  resetUrl,
}) => {
  const transporter = createEmailTransporter();

  await transporter.sendMail({
    from: getConfiguredEmailFrom(),
    to: email,
    subject: "Reset your ClinicFlow AI password",
    text: [
      `Hello ${fullName},`,
      "",
      "We received a request to reset your ClinicFlow AI password.",
      "Use the link below to choose a new password:",
      "",
      resetUrl,
      "",
      "This link expires in 15 minutes.",
      "If you did not request a password reset, ignore this email.",
    ].join("\n"),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px; color: #1f2937;">
        <h2 style="color: #064e3b;">Password reset</h2>
        <p>Hello ${escapeHtml(fullName)},</p>
        <p>We received a request to reset your ClinicFlow AI password.</p>
        <p style="margin: 28px 0;">
          <a href="${escapeHtml(resetUrl)}"
             style="background: #064e3b; color: white; padding: 12px 22px; text-decoration: none; border-radius: 6px;">
            Reset Password
          </a>
        </p>
        <p>This link expires in 15 minutes and can only be used once.</p>
        <p>If you did not request this, you can safely ignore this email.</p>
        <hr style="border: 0; border-top: 1px solid #e5e7eb; margin-top: 28px;" />
        <small>ClinicFlow AI — Your clinic, connected.</small>
      </div>
    `,
  });
};
