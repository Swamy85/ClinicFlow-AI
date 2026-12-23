import { randomUUID } from "node:crypto";

/**
 * Private Cloudinary storage for generated prescription PDFs.
 *
 * The existing application already stores profile photos and report documents
 * in Cloudinary. Prescription PDFs use the same authenticated resource type so
 * the existing signed-delivery mechanism can serve them.
 */

const config = () => {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    const error = new Error("Prescription document storage is not configured.");
    error.statusCode = 503;
    throw error;
  }
  return { cloudName: CLOUDINARY_CLOUD_NAME, apiKey: CLOUDINARY_API_KEY, apiSecret: CLOUDINARY_API_SECRET };
};

const safeProviderMessage = (message, credentials) => {
  if (typeof message !== "string") return undefined;
  let safeMessage = message.slice(0, 300);
  for (const secret of [credentials?.apiSecret, credentials?.apiKey]) {
    if (secret) safeMessage = safeMessage.split(secret).join("[redacted]");
  }
  return safeMessage.replace(/clinicflow\/prescriptions\/[^\s,]+/gi, "[prescription document reference]");
};

const request = async (url, options, credentials) => {
  let response;
  try {
    response = await fetch(url, { ...options, signal: AbortSignal.timeout(30_000) });
  } catch {
    const error = new Error("Prescription document storage is temporarily unavailable.");
    error.statusCode = 502;
    throw error;
  }

  const body = await response.json().catch(() => null);
  if (!response.ok || body?.error) {
    const error = new Error("Prescription document storage request failed.");
    error.statusCode = 502;
    error.providerStatus = response.status;
    error.providerMessage = safeProviderMessage(body?.error?.message, credentials);
    throw error;
  }
  return body;
};

const basicAuth = ({ apiKey, apiSecret }) =>
  `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`;

const isValidId = (value) => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

export const uploadPrescriptionDocument = async ({
  buffer,
  mimeType = "application/pdf",
  doctorId,
  patientId,
  prescriptionId,
  prescriptionNumber,
}) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    const error = new Error("The generated prescription document is empty.");
    error.statusCode = 500;
    throw error;
  }
  if (!isValidId(doctorId) || !isValidId(patientId) || !isValidId(prescriptionId)) {
    const error = new Error("Invalid prescription document reference.");
    error.statusCode = 400;
    throw error;
  }

  const credentials = config();
  const publicId = `clinicflow/prescriptions/${patientId}/${prescriptionId}/${randomUUID()}`;
  const filename = `${String(prescriptionNumber || "prescription").replace(/[^\w-]/g, "_")}.pdf`;
  const form = new FormData();
  form.append("file", new Blob([buffer], { type: mimeType }), filename);
  form.append("type", "authenticated");
  form.append("public_id", publicId);
  form.append("overwrite", "false");
  form.append("format", "pdf");

  const uploaded = await request(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(credentials.cloudName)}/image/upload`,
    { method: "POST", headers: { Authorization: basicAuth(credentials) }, body: form },
    credentials
  );

  if (
    !uploaded.public_id ||
    !Number.isInteger(Number(uploaded.version)) ||
    !uploaded.format
  ) {
    const error = new Error("Prescription document storage returned an invalid response.");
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
