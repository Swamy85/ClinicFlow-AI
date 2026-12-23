import api from "./api";

const unwrap = (response) => response.data?.data;

export const createAdminStaff = async ({
  fullName,
  email,
  password,
  designation,
  department,
}) =>
  unwrap(
    await api.post("/admin/staff", {
      fullName,
      email,
      password,
      designation,
      ...(department ? { department } : {}),
    })
  );

export const updateAdminStaffDesignation = async (
  staffId,
  { designation, department, reason }
) =>
  unwrap(
    await api.patch(`/admin/staff/${staffId}/designation`, {
      designation,
      ...(department ? { department } : {}),
      ...(reason ? { reason } : {}),
    })
  );

export const getAdminStaffPermissions = async (staffId) =>
  unwrap(await api.get(`/admin/staff/${staffId}/permissions`));

export const updateAdminStaffPermissions = async (
  staffId,
  { granted, revoked, reason }
) =>
  unwrap(
    await api.put(`/admin/staff/${staffId}/permissions`, {
      granted,
      revoked,
      ...(reason ? { reason } : {}),
    })
  );

export const updateAdminStaffStatus = async (
  staffId,
  { status, reason }
) =>
  unwrap(
    await api.patch(`/admin/staff/${staffId}/status`, {
      status,
      ...(reason ? { reason } : {}),
    })
  );

export const getAdminStaffActivity = async (staffId, { limit = 50 } = {}) =>
  unwrap(
    await api.get(`/admin/staff/${staffId}/activity`, {
      params: { limit },
    })
  );

export const getAdminAssignableStaff = async ({
  department = "",
  q = "",
  limit = 50,
} = {}) =>
  unwrap(
    await api.get("/admin/staff/assignable", {
      params: {
        ...(department ? { department } : {}),
        ...(q ? { q } : {}),
        limit,
      },
    })
  );

export const getAdminStaffTaskOverview = async () =>
  unwrap(await api.get("/admin/staff/tasks/overview"));

export const getAdminStaffTasks = async (
  staffId,
  { status = "", limit = 50 } = {}
) =>
  unwrap(
    await api.get(`/admin/staff/${staffId}/tasks`, {
      params: {
        ...(status ? { status } : {}),
        limit,
      },
    })
  );

export const assignAdminStaffTask = async (staffId, payload) =>
  unwrap(
    await api.post(`/admin/staff/${staffId}/tasks`, {
      title: payload.title,
      ...(payload.description ? { description: payload.description } : {}),
      ...(payload.category ? { category: payload.category } : {}),
      ...(payload.priority ? { priority: payload.priority } : {}),
      ...(payload.dueAt ? { dueAt: payload.dueAt } : {}),
    })
  );

export const reassignAdminStaffTask = async (
  taskId,
  { assigneeId, reason }
) =>
  unwrap(
    await api.post(`/admin/staff/tasks/${taskId}/reassign`, {
      assigneeId,
      ...(reason ? { reason } : {}),
    })
  );
