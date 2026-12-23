import { it } from "node:test";
import assert from "node:assert/strict";
import { getConfiguredEmailFrom } from "../src/config/email.js";

it("uses the configured Brevo sender identity instead of a placeholder EMAIL_FROM", () => {
  const oldValues = {
    emailFrom: process.env.EMAIL_FROM,
    senderEmail: process.env.BREVO_SENDER_EMAIL,
    senderName: process.env.BREVO_SENDER_NAME,
  };
  process.env.EMAIL_FROM = "ClinicFlow <noreply@example.com>";
  process.env.BREVO_SENDER_EMAIL = "verified-sender@gmail.com";
  process.env.BREVO_SENDER_NAME = "ClinicFlow AI";
  try {
    assert.deepEqual(getConfiguredEmailFrom(), {
      name: "ClinicFlow AI",
      address: "verified-sender@gmail.com",
    });
    delete process.env.BREVO_SENDER_EMAIL;
    assert.equal(getConfiguredEmailFrom(), "ClinicFlow <noreply@example.com>");
  } finally {
    if (oldValues.emailFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = oldValues.emailFrom;
    if (oldValues.senderEmail === undefined) delete process.env.BREVO_SENDER_EMAIL;
    else process.env.BREVO_SENDER_EMAIL = oldValues.senderEmail;
    if (oldValues.senderName === undefined) delete process.env.BREVO_SENDER_NAME;
    else process.env.BREVO_SENDER_NAME = oldValues.senderName;
  }
});
