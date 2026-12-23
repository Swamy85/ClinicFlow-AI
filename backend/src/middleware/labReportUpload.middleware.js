import path from "node:path";

import multer from "multer";

import {
  ALLOWED_DOCUMENT_MIME_TYPES_FROZEN,
  MAX_DOCUMENT_SIZE,
} from "../models/LabReport.js";

const ALLOWED_EXTENSIONS = new Set([".pdf", ".png", ".jpg", ".jpeg"]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DOCUMENT_SIZE,
    files: 1,
    fields: 12,
  },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname || "").toLowerCase();
    if (
      !ALLOWED_DOCUMENT_MIME_TYPES_FROZEN.includes(file.mimetype) ||
      !ALLOWED_EXTENSIONS.has(extension)
    ) {
      const error = new Error(
        "Laboratory reports must be a PDF, PNG or JPEG file.",
      );
      error.statusCode = 400;
      callback(error);
      return;
    }
    callback(null, true);
  },
});

export const uploadLabReportFile = (req, res, next) => {
  upload.single("report")(req, res, (error) => {
    if (!error) return next();

    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        error.statusCode = 413;
        error.message = "Laboratory reports must be 25 MB or smaller.";
      } else {
        error.statusCode = 400;
        error.message = "Choose one valid laboratory report file.";
      }
    }
    return next(error);
  });
};
