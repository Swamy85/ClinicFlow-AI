import api from "./api";

export const bookAppointment = async ({
  doctorId,
  scheduledAt,
  type,
  reason,
}) => {
  const response = await api.post("/appointments", {
    doctorId,
    scheduledAt,
    type,
    reason,
  });

  return response.data;
};

export const rescheduleAppointment = async (
  appointmentId,
  { scheduledAt },
  config = {}
) => {
  const response = await api.patch(
    `/appointments/${encodeURIComponent(appointmentId)}/reschedule`,
    { scheduledAt },
    config
  );

  return response.data;
};

export const cancelAppointment = async (appointmentId, cancellationReason = "") => {
  const response = await api.patch(
    `/appointments/${encodeURIComponent(appointmentId)}/cancel`,
    { cancellationReason }
  );
  return response.data;
};

export const getPatientAppointmentHistory = async ({ page = 1, limit = 10, status, signal } = {}) => {
  const response = await api.get("/appointments/history", {
    params: { page, limit, ...(status ? { status } : {}) },
    signal,
  });
  return response.data;
};

export const getPatientVisitHistory = async ({ page = 1, limit = 10, signal } = {}) => {
  const response = await api.get("/patients/me/visit-history", {
    params: { page, limit },
    signal,
  });
  return response.data;
};

export const getPatientAppointmentById = async (appointmentId, config = {}) => {
  const response = await api.get(
    `/appointments/${encodeURIComponent(appointmentId)}`,
    config
  );
  return response.data;
};
