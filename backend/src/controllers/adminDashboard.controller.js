import {
  getAdminActivity,
  getAdminDashboard,
  getAdminRevenueOverview,
} from "../services/adminDashboard.service.js";
import {
  adminActivityQuerySchema,
  adminRangeQuerySchema,
} from "../validators/admin.validators.js";
import { getEffectiveAdminPermissions } from "../constants/admin.js";

const validationErrorResponse = (res, error) =>
  res.status(400).json({
    success: false,
    message: "Request validation failed",
    errors: error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })),
  });

const parse = (schema, value, res) => {
  const parsed = schema.safeParse(value);

  if (!parsed.success) {
    validationErrorResponse(res, parsed.error);
    return null;
  }

  return parsed.data;
};

const ok = (res, message, data, status = 200) =>
  res.status(status).json({ success: true, message, data });

const requestPermissions = (req) =>
  getEffectiveAdminPermissions(req.user.adminPermissions);

export const getAdminDashboardController = async (req, res) => {
  const query = parse(adminRangeQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await getAdminDashboard({
    ...query,
    permissions: requestPermissions(req),
  });

  return ok(res, "Admin dashboard retrieved successfully.", data);
};

export const getAdminRevenueOverviewController = async (req, res) => {
  const query = parse(adminRangeQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await getAdminRevenueOverview(query);

  return ok(res, "Admin revenue overview retrieved successfully.", data);
};

export const getAdminActivityController = async (req, res) => {
  const query = parse(adminActivityQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await getAdminActivity(query);

  return ok(res, "Operational activity retrieved successfully.", data);
};
