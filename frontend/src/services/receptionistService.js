import api from "./api";

const unwrap = (response) => response.data?.data;

export const getReceptionistDashboard = async () =>
  unwrap(await api.get("/staff/receptionist/dashboard"));

export const registerPatient = async (payload) =>
  unwrap(await api.post("/staff/receptionist/patients", payload));

export const searchPatients = async ({ q, page = 1, limit = 10 }) =>
  unwrap(
    await api.get("/staff/receptionist/patients/search", {
      params: { q, page, limit },
    })
  );

export const getPatientAdministrativeDetails = async (patientId) =>
  unwrap(
    await api.get(
      `/staff/receptionist/patients/${encodeURIComponent(patientId)}`
    )
  );

export const listReceptionistDoctors = async ({
  search = "",
  page = 1,
  limit = 12,
} = {}) =>
  unwrap(
    await api.get("/staff/receptionist/doctors", {
      params: { search, page, limit },
    })
  );

export const getReceptionistDoctorAvailability = async (doctorId, date) =>
  unwrap(
    await api.get(
      `/staff/receptionist/doctors/${encodeURIComponent(doctorId)}/availability`,
      { params: { date } }
    )
  )?.availability;

export const listReceptionistAppointments = async ({
  view = "today",
  q = "",
  doctorId,
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/receptionist/appointments", {
      params: {
        view,
        ...(q ? { q } : {}),
        ...(doctorId ? { doctorId } : {}),
        page,
        limit,
      },
    })
  );

export const getReceptionistAppointment = async (appointmentId) =>
  unwrap(
    await api.get(
      `/staff/receptionist/appointments/${encodeURIComponent(appointmentId)}`
    )
  );

export const bookAppointmentForPatient = async (payload) =>
  unwrap(await api.post("/staff/receptionist/appointments", payload));

export const checkInAppointment = async (appointmentId) =>
  unwrap(
    await api.post(
      `/staff/receptionist/appointments/${encodeURIComponent(appointmentId)}/check-in`
    )
  );

export const rescheduleReceptionistAppointment = async (
  appointmentId,
  payload
) =>
  unwrap(
    await api.patch(
      `/staff/receptionist/appointments/${encodeURIComponent(appointmentId)}/reschedule`,
      payload
    )
  );

export const getReceptionistQueue = async ({
  status = "active",
  q = "",
  doctorId,
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/receptionist/queue", {
      params: {
        status,
        ...(q ? { q } : {}),
        ...(doctorId ? { doctorId } : {}),
        page,
        limit,
      },
    })
  );

export const updateQueueStatus = async (
  queueEntryId,
  { status, removedReason = "" }
) =>
  unwrap(
    await api.patch(
      `/staff/receptionist/queue/${encodeURIComponent(queueEntryId)}/status`,
      { status, ...(removedReason ? { removedReason } : {}) }
    )
  );

export const getCommunicationOptions = async () =>
  unwrap(await api.get("/staff/receptionist/communication/options"));

export const getCommunicationHistory = async ({ patientId, limit = 20 }) =>
  unwrap(
    await api.get("/staff/receptionist/communications", {
      params: { patientId, limit },
    })
  );

export const sendCommunication = async (payload) =>
  unwrap(await api.post("/staff/receptionist/communications", payload));
