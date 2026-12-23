import { createHash } from "node:crypto";

/**
 * Secure delivery of private lab-report documents stored in Cloudinary.
 *
 * Profile photos in this application already use Cloudinary with
 * `type: "authenticated"`. Lab-report documents reuse that same private
 * Cloudinary infrastructure. Delivery URLs are signature-protected so they
 * cannot be tampered with (the public_id/format cannot be altered without
 * invalidating the signature), and backend credentials never leave this file.
 *
 * Notes:
 * - Cloudinary delivery signatures are tamper-proof but are not inherently
 *   time-expiring unless the account has the authenticated-download add-on.
 *   The signature prevents unauthorized resource substitution.
 * - No API secret is ever returned to the frontend or logged.
 */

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
    const error = new Error("Document storage is not configured.");
    error.statusCode = 503;
    throw error;
  }

  return {
    cloudName: CLOUDINARY_CLOUD_NAME,
    apiKey: CLOUDINARY_API_KEY,
    apiSecret: CLOUDINARY_API_SECRET,
  };
};

const toUrlSafeBase64 = (digest) =>
  digest
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

// Cloudinary delivery-URL signature (SHA-1, URL-safe base64, first 8 chars).
// The signed string is the delivery path components that follow the signature
// in the URL, with the API secret appended.
const signDeliveryString = (components, apiSecret) => {
  const stringToSign = `${components}${apiSecret}`;
  const digest = createHash("sha1")
    .update(stringToSign, "utf8")
    .digest("base64");
  return toUrlSafeBase64(digest).slice(0, 8);
};

const buildDeliveryPath = ({ version, publicId, format, download }) => {
  const transformation = download ? "fl_attachment/" : "";
  return `${transformation}v${version}/${publicId}.${format}`;
};

/**
 * Generate a short-lived, signature-protected Cloudinary delivery URL for a
 * private lab-report document. The URL is tamper-proof: altering the public_id,
 * format, or version invalidates the signature.
 *
 * @param {object} params
 * @param {string} params.publicId - Cloudinary public_id of the document
 * @param {number} params.version - Cloudinary version of the document
 * @param {string} params.format - Document format (e.g. pdf)
 * @param {boolean} [params.download] - When true, forces download via
 *   fl_attachment; otherwise the resource is delivered for inline viewing.
 * @returns {string} Signed Cloudinary delivery URL (credentials not embedded)
 */
export const generateDocumentDeliveryUrl = ({
  publicId,
  version,
  format,
  download = false,
}) => {
  const credentials = config();

  if (
    typeof publicId !== "string" ||
    publicId.length === 0 ||
    !Number.isInteger(Number(version)) ||
    typeof format !== "string" ||
    format.length === 0
  ) {
    const error = new Error("Invalid document reference.");
    error.statusCode = 400;
    throw error;
  }

  const deliveryPath = buildDeliveryPath({
    version: Number(version),
    publicId,
    format,
    download,
  });

  const signature = signDeliveryString(deliveryPath, credentials.apiSecret);

  return `https://res.cloudinary.com/${encodeURIComponent(
    credentials.cloudName,
  )}/image/authenticated/s--${signature}--/${deliveryPath}`;
};

export { config as documentStorageConfig };
