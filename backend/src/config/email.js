
import nodemailer from "nodemailer";

const requiredEmailVariables = [
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASSWORD",
];

export const getConfiguredEmailFrom = () => {
  const senderAddress = process.env.BREVO_SENDER_EMAIL?.trim();
  if (senderAddress) {
    return {
      name: process.env.BREVO_SENDER_NAME?.trim() || "ClinicFlow AI",
      address: senderAddress,
    };
  }
  return process.env.EMAIL_FROM;
};

export const isEmailConfigured = () =>
  requiredEmailVariables.every((key) => Boolean(process.env[key])) &&
  Boolean(process.env.BREVO_SENDER_EMAIL || process.env.EMAIL_FROM);

export const createEmailTransporter = () => {
  const missingVariables = requiredEmailVariables.filter(
    (key) => !process.env[key]
  );

  if (missingVariables.length > 0) {
    throw new Error(
      `Missing email configuration: ${missingVariables.join(", ")}`
    );
  }

  if (!process.env.BREVO_SENDER_EMAIL && !process.env.EMAIL_FROM) {
    throw new Error("Missing email configuration: BREVO_SENDER_EMAIL or EMAIL_FROM");
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
    },
  });
};
