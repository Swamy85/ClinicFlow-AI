import {
  activateAdminAccount,
  createAdministratorAccount,
  deactivateAdminAccount,
  getAdminAccountDetails,
  getAdminUserSummary,
  listAdminAccounts,
} from "../services/adminUserManagement.service.js";
import {
  adminCreateUserSchema,
  adminUserDirectoryQuerySchema,
  adminUserParamsSchema,
  adminUserTypeParamSchema,
} from "../validators/admin.validators.js";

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

const accountParams = (req) => ({
  ...req.params,
  ...(req.adminAccountType ? { accountType: req.adminAccountType } : {}),
});

export const getAdminUserSummaryController = async (req, res) => {
  const data = await getAdminUserSummary();

  return ok(res, "User management summary retrieved successfully.", data);
};

export const listAdminUsersController = async (req, res) => {
  const params = parse(adminUserTypeParamSchema, accountParams(req), res);
  if (!params) return undefined;

  const query = parse(adminUserDirectoryQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await listAdminAccounts({
    accountType: params.accountType,
    ...query,
  });

  return ok(res, "Account directory retrieved successfully.", data);
};

export const getAdminUserDetailsController = async (req, res) => {
  const params = parse(adminUserParamsSchema, accountParams(req), res);
  if (!params) return undefined;

  const data = await getAdminAccountDetails(params);

  return ok(res, "Account details retrieved successfully.", data);
};

export const activateAdminUserController = async (req, res) => {
  const params = parse(adminUserParamsSchema, req.params, res);
  if (!params) return undefined;

  const data = await activateAdminAccount({
    actorId: req.user.id,
    ...params,
  });

  return ok(res, "Account activated successfully.", data);
};

export const deactivateAdminUserController = async (req, res) => {
  const params = parse(adminUserParamsSchema, req.params, res);
  if (!params) return undefined;

  const data = await deactivateAdminAccount({
    actorId: req.user.id,
    ...params,
  });

  return ok(res, "Account deactivated successfully.", data);
};

export const createAdminUserController = async (req, res) => {
  const payload = parse(adminCreateUserSchema, req.body, res);
  if (!payload) return undefined;

  const data = await createAdministratorAccount({
    actorId: req.user.id,
    ...payload,
  });

  return ok(res, "Administrator account created successfully.", data, 201);
};
