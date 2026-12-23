import {
  createCoordinatorTask,
  getCoordinatorAppointmentFlow,
  getCoordinatorDashboard,
  getCoordinatorDepartments,
  getCoordinatorReport,
  getCoordinatorTask,
  listCoordinatorStaff,
  listCoordinatorTasks,
  reassignCoordinatorTask,
  updateCoordinatorTaskStatus,
} from "../services/coordinator.service.js";
import {
  coordinatorAppointmentFlowQuerySchema,
  coordinatorDepartmentQuerySchema,
  coordinatorReportQuerySchema,
  coordinatorStaffDirectoryQuerySchema,
  coordinatorTaskCreateSchema,
  coordinatorTaskListQuerySchema,
  coordinatorTaskParamsSchema,
  coordinatorTaskReassignSchema,
  coordinatorTaskStatusSchema,
} from "../validators/coordinator.validators.js";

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

export const getCoordinatorDashboardController = async (req, res) => {
  const data = await getCoordinatorDashboard({ staffId: req.user.id });
  return ok(res, "Coordinator dashboard retrieved successfully.", data);
};

export const listCoordinatorStaffController = async (req, res) => {
  const query = parse(coordinatorStaffDirectoryQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await listCoordinatorStaff(query);
  return ok(res, "Staff directory retrieved successfully.", data);
};

export const listCoordinatorTasksController = async (req, res) => {
  const query = parse(coordinatorTaskListQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await listCoordinatorTasks(query);
  return ok(res, "Coordinator tasks retrieved successfully.", data);
};

export const getCoordinatorTaskController = async (req, res) => {
  const params = parse(coordinatorTaskParamsSchema, req.params, res);
  if (!params) return undefined;

  const data = await getCoordinatorTask({ taskId: params.taskId });
  return ok(res, "Task retrieved successfully.", data);
};

export const createCoordinatorTaskController = async (req, res) => {
  const body = parse(coordinatorTaskCreateSchema, req.body, res);
  if (!body) return undefined;

  const data = await createCoordinatorTask({
    coordinatorId: req.user.id,
    ...body,
  });
  return ok(res, "Task assigned successfully.", data, 201);
};

export const reassignCoordinatorTaskController = async (req, res) => {
  const params = parse(coordinatorTaskParamsSchema, req.params, res);
  if (!params) return undefined;

  const body = parse(coordinatorTaskReassignSchema, req.body, res);
  if (!body) return undefined;

  const data = await reassignCoordinatorTask({
    coordinatorId: req.user.id,
    taskId: params.taskId,
    ...body,
  });
  return ok(res, "Task reassigned successfully.", data);
};

export const updateCoordinatorTaskStatusController = async (req, res) => {
  const params = parse(coordinatorTaskParamsSchema, req.params, res);
  if (!params) return undefined;

  const body = parse(coordinatorTaskStatusSchema, req.body, res);
  if (!body) return undefined;

  const data = await updateCoordinatorTaskStatus({
    coordinatorId: req.user.id,
    taskId: params.taskId,
    status: body.status,
  });
  return ok(res, "Task status updated successfully.", data);
};

export const getCoordinatorDepartmentsController = async (req, res) => {
  const query = parse(coordinatorDepartmentQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await getCoordinatorDepartments(query);
  return ok(res, "Department coordination data retrieved successfully.", data);
};

export const getCoordinatorAppointmentFlowController = async (req, res) => {
  const query = parse(coordinatorAppointmentFlowQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await getCoordinatorAppointmentFlow(query);
  return ok(res, "Appointment flow retrieved successfully.", data);
};

export const getCoordinatorReportController = async (req, res) => {
  const query = parse(coordinatorReportQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await getCoordinatorReport(query);
  return ok(res, "Operational report retrieved successfully.", data);
};
