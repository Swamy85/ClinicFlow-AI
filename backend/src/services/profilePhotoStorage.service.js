import { randomUUID } from "node:crypto";

const config = () => {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    const error = new Error("Profile photo storage is not configured.");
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
  return safeMessage.replace(/clinicflow\/patient-profile\/[^\s,]+/gi, "[profile photo reference]");
};

const request = async (url, options, credentials) => {
  let response;
  try {
    response = await fetch(url, { ...options, signal: AbortSignal.timeout(30_000) });
  } catch {
    const error = new Error("Profile photo storage is temporarily unavailable.");
    error.statusCode = 502;
    throw error;
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || body?.error) {
    const error = new Error("Profile photo storage request failed.");
    error.statusCode = 502;
    error.providerStatus = response.status;
    error.providerMessage = safeProviderMessage(body?.error?.message, credentials);
    throw error;
  }
  return body;
};

const basicAuth = ({ apiKey, apiSecret }) =>
  `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`;

export const uploadProfilePhoto = async ({ buffer, mimeType, patientId }) => {
  const credentials = config();
  const publicId = `clinicflow/patient-profile/${patientId}/${randomUUID()}`;
  const form = new FormData();
  form.append("file", new Blob([buffer], { type: mimeType }), "profile-photo");
  form.append("type", "authenticated");
  form.append("public_id", publicId);
  form.append("overwrite", "false");
  form.append("eager", "c_fill,g_auto,w_512,h_512");

  const uploaded = await request(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(credentials.cloudName)}/image/upload`,
    { method: "POST", headers: { Authorization: basicAuth(credentials) }, body: form },
    credentials
  );
  const eager = uploaded.eager?.[0];
  if (!uploaded.public_id || !Number.isInteger(Number(uploaded.version)) || !eager?.secure_url) {
    if (uploaded.public_id) {
      await deleteProfilePhoto({ publicId: uploaded.public_id, patientId }).catch(() => {});
    }
    const error = new Error("Profile photo storage returned an invalid response.");
    error.statusCode = 502;
    throw error;
  }

  return {
    provider: "cloudinary",
    publicId: uploaded.public_id,
    secureUrl: eager.secure_url,
    format: uploaded.format,
    version: Number(uploaded.version),
  };
};

export const deleteProfilePhoto = async ({ publicId, patientId }) => {
  if (
    typeof patientId !== "string" ||
    !/^[a-f\d]{24}$/i.test(patientId) ||
    typeof publicId !== "string" ||
    !publicId.startsWith(`clinicflow/patient-profile/${patientId}/`) ||
    !/^clinicflow\/patient-profile\/[a-f\d]{24}\/[\w-]+$/i.test(publicId)
  ) {
    return;
  }
  const credentials = config();
  const form = new URLSearchParams({ public_id: publicId, type: "authenticated", invalidate: "true" });
  const deleted = await request(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(credentials.cloudName)}/image/destroy`,
    {
      method: "POST",
      headers: {
        Authorization: basicAuth(credentials),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form,
    },
    credentials
  );
  if (deleted.result !== "ok" && deleted.result !== "not found") {
    const error = new Error("Profile photo storage request failed.");
    error.statusCode = 502;
    throw error;
  }
};
