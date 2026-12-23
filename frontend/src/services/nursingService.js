import api from "./api";

const unwrap = (response) => response.data?.data;

export const getNurseDashboard = async () =>
  unwrap(await api.get("/staff/nurse/dashboard"));

export const listNurseAssignments = async ({
  status = "active",
  q = "",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/nurse/assignments", {
      params: {
        status,
        ...(q ? { q } : {}),
        page,
        limit,
      },
    })
  );

export const listNursingCheckInCandidates = async ({
  q = "",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/nurse/check-in/candidates", {
      params: {
        ...(q ? { q } : {}),
        page,
        limit,
      },
    })
  );

export const nursingCheckIn = async (appointmentId) =>
  unwrap(
    await api.post(
      `/staff/nurse/appointments/${encodeURIComponent(appointmentId)}/check-in`
    )
  );

export const getNursingWorkspace = async (appointmentId) =>
  unwrap(
    await api.get(
      `/staff/nurse/appointments/${encodeURIComponent(appointmentId)}/workspace`
    )
  );

export const listNursingVitals = async (appointmentId) =>
  unwrap(
    await api.get(
      `/staff/nurse/appointments/${encodeURIComponent(appointmentId)}/vitals`
    )
  );

export const recordNursingVitals = async (appointmentId, payload) =>
  unwrap(
    await api.post(
      `/staff/nurse/appointments/${encodeURIComponent(appointmentId)}/vitals`,
      payload
    )
  );

export const listNursingNotes = async (appointmentId) =>
  unwrap(
    await api.get(
      `/staff/nurse/appointments/${encodeURIComponent(appointmentId)}/notes`
    )
  );

export const createNursingNote = async (appointmentId, payload) =>
  unwrap(
    await api.post(
      `/staff/nurse/appointments/${encodeURIComponent(appointmentId)}/notes`,
      payload
    )
  );

export const amendNursingNote = async (appointmentId, noteId, payload) =>
  unwrap(
    await api.patch(
      `/staff/nurse/appointments/${encodeURIComponent(appointmentId)}/notes/${encodeURIComponent(noteId)}`,
      payload
    )
  );
