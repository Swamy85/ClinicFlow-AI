/**
 * Helpers for authenticated patient document previews and downloads.
 *
 * Documents are fetched through the API with the normal bearer token and
 * returned as binary content. They are then previewed from a local blob URL or
 * downloaded with an explicit filename, so no authentication token ever needs
 * to be placed in a navigable URL.
 */

const EXTENSION_BY_MIME = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "text/plain": "txt",
};

export const parseFilenameFromDisposition = (disposition) => {
  if (typeof disposition !== "string" || disposition.length === 0) return null;

  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      // Fall through to the ASCII filename.
    }
  }

  const asciiMatch = /filename="?([^";]+)"?/i.exec(disposition);
  return asciiMatch?.[1] ? asciiMatch[1].trim() : null;
};

const withExtension = (name, mimeType) => {
  if (typeof name !== "string" || name.length === 0) {
    return `document.${EXTENSION_BY_MIME[mimeType] || "bin"}`;
  }
  if (/\.[a-z0-9]{1,8}$/i.test(name)) return name;
  return `${name}.${EXTENSION_BY_MIME[mimeType] || "bin"}`;
};

/**
 * Normalize an axios binary response into { blob, filename }.
 * `baseName` is used only when the server filename cannot be parsed.
 */
export const toBlobDocument = (response, baseName = "document") => {
  const payload = response?.data;
  const mimeType =
    (typeof response?.headers?.["content-type"] === "string"
      ? response.headers["content-type"].split(";")[0].trim()
      : null) || "application/octet-stream";

  const blob =
    payload instanceof Blob
      ? payload
      : new Blob([payload], { type: mimeType });

  const filename =
    parseFilenameFromDisposition(response?.headers?.["content-disposition"]) ||
    withExtension(baseName, blob.type || mimeType);

  return { blob, filename };
};

/** Open a blank preview window during the click event to avoid popup blocking. */
export const openPreviewWindow = () => {
  try {
    const previewWindow = window.open("", "_blank");
    if (previewWindow) previewWindow.opener = null;
    return previewWindow;
  } catch {
    return null;
  }
};

export const closePreviewWindow = (previewWindow) => {
  try {
    previewWindow?.close();
  } catch {
    // Ignore cleanup failures.
  }
};

/** Render a fetched blob inline in the prepared window (PDFs and images). */
export const showBlobInWindow = (previewWindow, blob) => {
  const url = URL.createObjectURL(blob);
  if (previewWindow && !previewWindow.closed) {
    previewWindow.location.href = url;
  } else {
    const opened = window.open(url, "_blank", "noopener,noreferrer");
    if (!opened) {
      URL.revokeObjectURL(url);
      throw new Error(
        "Your browser blocked the document preview. Please allow pop-ups for this site and try again."
      );
    }
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

/** Download a fetched blob using the exact filename supplied by the server. */
export const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename || "document";
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
};
