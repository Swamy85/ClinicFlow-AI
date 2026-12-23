import { randomUUID } from "node:crypto";

import {
  ALLOWED_DOCUMENT_MIME_TYPES_FROZEN,
} from "../models/LabReport.js";

/**
 * Private Cloudinary storage for laboratory report uploads.
 *
 * The module reuses the application's existing authenticated Cloudinary
 * resource type. Delivery continues to go through the authenticated document
 * streaming service; raw storage URLs are never returned to a client.
 */

const FORMAT_BY_MIME = Object.freeze({
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
});

const config = () => {
  const {
    CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET,
  } = process.env;

  if (
    !CLOUDINARY_CLOUD_NAME ||
    !CLOUDINARY_API_KEY ||
    !CLOUDINARY_API_SECRET
  ) {
    const error = new Error("Laboratory report storage is not configured.");
    error.statusCode = 503;
    throw error;
  }

  return {
    cloudName: CLOUDINARY_CLOUD_NAME,
    apiKey: CLOUDINARY_API_KEY,
    apiSecret: CLOUDINARY_API_SECRET,
  };
};

const safeProviderMessage = (message, credentials) => {
  if (typeof message !== "string") return undefined;
  let safeMessage = message.slice(0, 300);
  for (const secret of [credentials?.apiSecret, credentials?.apiKey]) {
    if (secret) safeMessage = safeMessage.split(secret).join("[redacted]");
  }
  return safeMessage.replace(
    /clinicflow\/lab-reports\/[^\s,]+/gi,
    "[laboratory report reference]",
  );
};

const request = async (url, options, credentials) => {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    const error = new Error(
      "Laboratory report storage is temporarily unavailable.",
    );
    error.statusCode = 502;
    throw error;
  }

  const body = await response.json().catch(() => null);
  if (!response.ok || body?.error) {
    const error = new Error("Laboratory report storage request failed.");
    error.statusCode = 502;
    error.providerStatus = response.status;
    error.providerMessage = safeProviderMessage(body?.error?.message, credentials);
    throw error;
  }
  return body;
};

const basicAuth = ({ apiKey, apiSecret }) =>
  `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`;

const isValidId = (value) =>
  typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

export const uploadLabReportDocument = async ({
  buffer,
  mimeType,
  originalFilename,
  orderId,
  patientId,
  testId,
}) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    const error = new Error("Choose a laboratory report file to upload.");
    error.statusCode = 400;
    throw error;
  }
  if (!ALLOWED_DOCUMENT_MIME_TYPES_FROZEN.includes(mimeType)) {
    const error = new Error(
      "Laboratory reports must be a PDF, PNG or JPEG file.",
    );
    error.statusCode = 400;
    throw error;
  }
  if (!isValidId(orderId) || !isValidId(patientId)) {
    const error = new Error("Invalid laboratory report reference.");
    error.statusCode = 400;
    throw error;
  }

  const credentials = config();
  const format = FORMAT_BY_MIME[mimeType] || "pdf";
  const publicId = `clinicflow/lab-reports/${patientId}/${orderId}/${randomUUID()}`;
  const fallbackName = `lab-report-${String(testId || orderId)}.${format}`;
  const filename =
    typeof originalFilename === "string" && originalFilename.trim()
      ? originalFilename.trim().slice(0, 200)
      : fallbackName;

  const form = new FormData();
  form.append("file", new Blob([buffer], { type: mimeType }), filename);
  form.append("type", "authenticated");
  form.append("public_id", publicId);
  form.append("overwrite", "false");
  form.append("format", format);

  const uploaded = await request(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(credentials.cloudName)}/image/upload`,
    {
      method: "POST",
      headers: { Authorization: basicAuth(credentials) },
      body: form,
    },
    credentials,
  );

  if (
    !uploaded.public_id ||
    !Number.isInteger(Number(uploaded.version)) ||
    !uploaded.format
  ) {
    const error = new Error(
      "Laboratory report storage returned an invalid response.",
    );
    error.statusCode = 502;
    throw error;
  }

  return {
    provider: "cloudinary",
    publicId: uploaded.public_id,
    version: Number(uploaded.version),
    format: uploaded.format,
    mimeType,
    size: Number(uploaded.bytes) > 0 ? Number(uploaded.bytes) : buffer.length,
    originalFilename: filename,
    uploadedAt: new Date(),
  };
};

export const labReportStorageInternal = {
  FORMAT_BY_MIME,
  config,
};
