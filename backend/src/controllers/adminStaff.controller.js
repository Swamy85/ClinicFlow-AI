import {
  assignStaffTask,
  createStaffAccount,
  getStaffPermissionState,
  getStaffTaskOverview,
  listAssignableStaff,
  listStaffAccountActivity,
  listStaffTasksForAdmin,
  reassignStaffTask,
  updateStaffDesignation,
  updateStaffPermissions,
  updateStaffStatus,
} from "../services/adminStaff.service.js";
import {
  adminStaffActivityQuerySchema,
  adminStaffAssignableQuerySchema,
  adminStaffCreateSchema,
  adminStaffDesignationSchema,
  adminStaffParamsSchema,
  adminStaffPermissionsSchema,
  adminStaffStatusSchema,
  adminStaffTaskCreateSchema,
  adminStaffTaskListQuerySchema,
  adminStaffTaskParamsSchema,
  adminStaffTaskReassignSchema,
} from "../validators/adminStaff.validators.js";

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

export const createAdminStaffController = async (req, res) => {
  const payload = parse(adminStaffCreateSchema, req.body, res);
  if (!payload) return undefined;

  const data = await createStaffAccount({
    actorId: req.user.id,
    ...payload,
  });

  return ok(res, "Staff account created successfully.", data, 201);
};

export const updateAdminStaffDesignationController = async (req, res) => {
  const params = parse(adminStaffParamsSchema, req.params, res);
  if (!params) return undefined;

  const payload = parse(adminStaffDesignationSchema, req.body, res);
  if (!payload) return undefined;

  const data = await updateStaffDesignation({
    actorId: req.user.id,
    staffId: params.staffId,
    ...payload,
  });

  return ok(res, "Staff designation updated successfully.", data);
};

export const getAdminStaffPermissionsController = async (req, res) => {
  const params = parse(adminStaffParamsSchema, req.params, res);
  if (!params) return undefined;

  const data = await getStaffPermissionState(params.staffId);

  return ok(res, "Staff permissions retrieved successfully.", data);
};

export const updateAdminStaffPermissionsController = async (req, res) => {
  const params = parse(adminStaffParamsSchema, req.params, res);
  if (!params) return undefined;

  const payload = parse(adminStaffPermissionsSchema, req.body, res);
  if (!payload) return undefined;

  const data = await updateStaffPermissions({
    actorId: req.user.id,
    staffId: params.staffId,
    ...payload,
  });

  return ok(res, "Staff permissions updated successfully.", data);
};

export const updateAdminStaffStatusController = async (req, res) => {
  const params = parse(adminStaffParamsSchema, req.params, res);
  if (!params) return undefined;

  const payload = parse(adminStaffStatusSchema, req.body, res);
  if (!payload) return undefined;

  const data = await updateStaffStatus({
    actorId: req.user.id,
    staffId: params.staffId,
    ...payload,
  });

  return ok(res, "Staff account status updated successfully.", data);
};

export const getAdminStaffActivityController = async (req, res) => {
  const params = parse(adminStaffParamsSchema, req.params, res);
  if (!params) return undefined;

  const query = parse(adminStaffActivityQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await listStaffAccountActivity({
    staffId: params.staffId,
    limit: query.limit,
  });

  return ok(res, "Staff account activity retrieved successfully.", data);
};

export const listAdminAssignableStaffController = async (req, res) => {
  const query = parse(adminStaffAssignableQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await listAssignableStaff(query);

  return ok(res, "Assignable staff retrieved successfully.", data);
};

export const getAdminStaffTaskOverviewController = async (req, res) => {
  const data = await getStaffTaskOverview();

  return ok(res, "Staff task overview retrieved successfully.", data);
};

export const listAdminStaffTasksController = async (req, res) => {
  const params = parse(adminStaffParamsSchema, req.params, res);
  if (!params) return undefined;

  const query = parse(adminStaffTaskListQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await listStaffTasksForAdmin({
    staffId: params.staffId,
    ...query,
  });

  return ok(res, "Staff tasks retrieved successfully.", data);
};

export const assignAdminStaffTaskController = async (req, res) => {
  const params = parse(adminStaffParamsSchema, req.params, res);
  if (!params) return undefined;

  const payload = parse(adminStaffTaskCreateSchema, req.body, res);
  if (!payload) return undefined;

  const data = await assignStaffTask({
    actorId: req.user.id,
    staffId: params.staffId,
    ...payload,
  });

  return ok(res, "Task assigned successfully.", data, 201);
};

export const reassignAdminStaffTaskController = async (req, res) => {
  const params = parse(adminStaffTaskParamsSchema, req.params, res);
  if (!params) return undefined;

  const payload = parse(adminStaffTaskReassignSchema, req.body, res);
  if (!payload) return undefined;

  const data = await reassignStaffTask({
    actorId: req.user.id,
    taskId: params.taskId,
    ...payload,
  });

  return ok(res, "Task reassigned successfully.", data);
};
