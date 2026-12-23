import api from "./api";

export const getDailyAppointments = async () => {
  const response = await api.get("/doctor/appointments/today");
  return response.data.data;
};

export const getUpcomingConsultations = async ({ page = 1, limit = 10 } = {}) => {
  const response = await api.get("/doctor/appointments/upcoming", {
    params: { page, limit },
  });
  return response.data.data;
};

export const getDoctorStatistics = async () => {
  const response = await api.get("/doctor/statistics");
  return response.data.data;
};

export const getDoctorAvailability = async () => {
  const response = await api.get("/doctor/availability");
  return response.data.data;
};

export const getDoctorRecentActivity = async ({ limit = 10 } = {}) => {
  const response = await api.get("/doctor/activity/recent", { params: { limit } });
  return response.data.data;
};

export const getAppointments = async (
  { page = 1, limit = 10, status, date } = {},
  { signal } = {}
) => {
  const response = await api.get("/doctor/appointments", {
    params: {
      page,
      limit,
      ...(status ? { status } : {}),
      ...(date ? { date } : {}),
    },
    signal,
  });
  return response.data.data;
};

export const getAppointmentById = async (appointmentId, { signal } = {}) => {
  const response = await api.get(
    `/doctor/appointments/${encodeURIComponent(appointmentId)}`,
    { signal }
  );
  return response.data.data;
};

export const confirmAppointment = async (appointmentId) => {
  const response = await api.patch(
    `/doctor/appointments/${encodeURIComponent(appointmentId)}/confirm`
  );
  return response.data.data;
};

export const cancelAppointment = async (appointmentId, cancellationReason = "") => {
  const response = await api.patch(
    `/doctor/appointments/${encodeURIComponent(appointmentId)}/cancel`,
    { cancellationReason }
  );
  return response.data.data;
};

export const completeAppointment = async (appointmentId) => {
  const response = await api.patch(
    `/doctor/appointments/${encodeURIComponent(appointmentId)}/complete`
  );
  return response.data.data;
};

export const markAppointmentNoShow = async (appointmentId) => {
  const response = await api.patch(
    `/doctor/appointments/${encodeURIComponent(appointmentId)}/no-show`
  );
  return response.data.data;
};
