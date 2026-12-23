import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import healthRoutes from "./routes/health.routes.js";
import requestLogger from "./middleware/requestLogger.middleware.js";
import apiV1Routes from "./routes/v1/index.js";
import { apiLimiter } from "./middleware/rateLimit.middleware.js";


import {
  notFound,
  errorHandler,
} from "./middleware/error.middleware.js";

// Create Express application
const app = express();

// Disable Express technology header
app.disable("x-powered-by");

// Security headers
app.use(helmet());

// Configure frontend access
const allowedOrigins = [
  process.env.CLIENT_URL || "http://localhost:5173",
];

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token"],
    exposedHeaders: ["Content-Disposition", "Content-Type", "Content-Length"],
  })
);

// Parse incoming JSON data
app.use(express.json({ limit: "1mb" }));

// Parse URL-encoded form data
app.use(
  express.urlencoded({
    extended: false,
    limit: "1mb",
    parameterLimit: 100,
  })
);
// Parse cookies
app.use(cookieParser());

// Log incoming HTTP requests
app.use(requestLogger);
// Temporary API welcome endpoint
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to ClinicFlow AI API",
  });
});

// Health check API
app.use("/api/health", healthRoutes);

// API version 1 routes
// Apply general rate limiting to version 1 APIs
app.use("/api/v1", apiLimiter, apiV1Routes);
// Handle unknown routes
app.use(notFound);

// Centralized error handler (must be last)
app.use(errorHandler);

export default app;