import api from "./api";

const unwrap = (response) => response.data?.data;

export const getStaffContext = async () => unwrap(await api.get("/staff/context"));

export const getStaffProfile = async () =>
  unwrap(await api.get("/staff/profile"))?.profile;

export const updateStaffProfile = async (payload) =>
  unwrap(await api.patch("/staff/profile", payload))?.profile;

export const getStaffDashboard = async ({ from, to }) =>
  unwrap(
    await api.get("/staff/dashboard", {
      params: { from: from.toISOString(), to: to.toISOString() },
    })
  );

export const getStaffTasks = async ({ status, limit = 50 } = {}) =>
  unwrap(
    await api.get("/staff/tasks", {
      params: {
        ...(status ? { status } : {}),
        limit,
      },
    })
  );

export const updateStaffTaskStatus = async (taskId, status) =>
  unwrap(
    await api.patch(
      `/staff/tasks/${encodeURIComponent(taskId)}/status`,
      { status }
    )
  )?.task;

export const getStaffNotifications = async ({ limit = 50 } = {}) =>
  unwrap(
    await api.get("/staff/notifications", {
      params: { limit },
    })
  );

export const markStaffNotificationRead = async (notificationId) =>
  unwrap(
    await api.patch(
      `/staff/notifications/${encodeURIComponent(notificationId)}/read`
    )
  );

export const markAllStaffNotificationsRead = async () =>
  unwrap(await api.patch("/staff/notifications/read-all"));

export const getStaffActivity = async ({ limit = 50 } = {}) =>
  unwrap(
    await api.get("/staff/activity", {
      params: { limit },
    })
  );

export const getStaffSchedule = async ({ from, to }) =>
  unwrap(
    await api.get("/staff/schedule", {
      params: { from: from.toISOString(), to: to.toISOString() },
    })
  );
