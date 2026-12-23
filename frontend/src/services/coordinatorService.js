import api from "./api";

const unwrap = (response) => response.data?.data;

export const getCoordinatorDashboard = async () =>
  unwrap(await api.get("/staff/coordinator/dashboard"));

export const listCoordinatorStaff = async ({
  q = "",
  department = "",
  designation = "",
  status = "active",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/coordinator/staff", {
      params: {
        ...(q ? { q } : {}),
        ...(department ? { department } : {}),
        ...(designation ? { designation } : {}),
        ...(status ? { status } : {}),
        page,
        limit,
      },
    }),
  );

export const listCoordinatorTasks = async ({
  status = "",
  department = "",
  assigneeId = "",
  q = "",
  overdue = false,
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/coordinator/tasks", {
      params: {
        ...(status ? { status } : {}),
        ...(department ? { department } : {}),
        ...(assigneeId ? { assigneeId } : {}),
        ...(q ? { q } : {}),
        ...(overdue ? { overdue: "true" } : {}),
        page,
        limit,
      },
    }),
  );

export const getCoordinatorTask = async (taskId) =>
  unwrap(await api.get(`/staff/coordinator/tasks/${taskId}`));

export const createCoordinatorTask = async ({
  assigneeId,
  title,
  description = "",
  category = "other",
  department = "",
  priority = "normal",
  dueAt,
}) =>
  unwrap(
    await api.post("/staff/coordinator/tasks", {
      assigneeId,
      title,
      description,
      category,
      ...(department ? { department } : {}),
      priority,
      ...(dueAt ? { dueAt } : {}),
    }),
  );

export const reassignCoordinatorTask = async (
  taskId,
  { assigneeId, department = "", reason = "" },
) =>
  unwrap(
    await api.patch(`/staff/coordinator/tasks/${taskId}/reassign`, {
      assigneeId,
      ...(department ? { department } : {}),
      ...(reason ? { reason } : {}),
    }),
  );

export const updateCoordinatorTaskStatus = async (taskId, status) =>
  unwrap(
    await api.patch(`/staff/coordinator/tasks/${taskId}/status`, { status }),
  );

export const getCoordinatorDepartments = async ({ from = "", to = "" } = {}) =>
  unwrap(
    await api.get("/staff/coordinator/departments", {
      params: { ...(from ? { from } : {}), ...(to ? { to } : {}) },
    }),
  );

export const getCoordinatorAppointmentFlow = async ({
  date = "",
  status = "",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/coordinator/appointment-flow", {
      params: {
        ...(date ? { date } : {}),
        ...(status ? { status } : {}),
        page,
        limit,
      },
    }),
  );

export const getCoordinatorReport = async ({
  type,
  from = "",
  to = "",
  department = "",
}) =>
  unwrap(
    await api.get("/staff/coordinator/reports", {
      params: {
        type,
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        ...(department ? { department } : {}),
      },
    }),
  );
