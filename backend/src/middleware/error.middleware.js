import mongoose from "mongoose";
import logger from "../config/logger.js";

// Handle requests that do not match registered routes
export const notFound = (req, res, next) => {
  const error = new Error(`Route not found: ${req.originalUrl}`);

  error.statusCode = 404;

  next(error);
};

// Convert known errors into consistent API responses
const normalizeError = (error) => {
  // Zod validation errors
  if (error.name === "ZodError") {
    return {
      statusCode: 400,
      message: "Request validation failed",
    };
  }

  // MongoDB duplicate-key errors
  if (error.code === 11000) {
    return {
      statusCode: 409,
      message: "A record with this information already exists",
    };
  }

  // Mongoose invalid ObjectId or casting errors
  if (error instanceof mongoose.Error.CastError) {
    return {
      statusCode: 400,
      message: "Invalid resource identifier",
    };
  }

  // Mongoose schema validation errors
  if (error instanceof mongoose.Error.ValidationError) {
    return {
      statusCode: 400,
      message: "Database validation failed",
    };
  }

  return {
    statusCode: error.statusCode || 500,
    message: error.message || "Internal server error",
  };
};

// Application-wide error handler
export const errorHandler = (err, req, res, next) => {
  const normalized = normalizeError(err);

  const statusCode = normalized.statusCode;

  // Log diagnostic information without logging request bodies
  logger.error(
    {
      errorName: err.name,
      statusCode,
      providerStatus: err.providerStatus,
      providerMessage: err.providerMessage,
      method: req.method,
      path: req.originalUrl,
    },
    "API request failed"
  );

  const isProduction = process.env.NODE_ENV === "production";

  res.status(statusCode).json({
    success: false,
    message:
      isProduction && statusCode >= 500
        ? "Internal server error"
        : normalized.message,
    statusCode,
    ...(!isProduction && err.providerMessage
      ? { providerMessage: err.providerMessage }
      : {}),
  });
};
