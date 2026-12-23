import api from "./api";
import { toBlobDocument } from "./documentBlob";

const appointmentPath = (appointmentId) =>
  `/doctor/appointments/${encodeURIComponent(appointmentId)}/prescriptions`;

const prescriptionPath = (appointmentId, prescriptionId) =>
  `${appointmentPath(appointmentId)}/${encodeURIComponent(prescriptionId)}`;

export const getPrescriptionWorkspace = async (appointmentId, { signal } = {}) => {
  const response = await api.get(appointmentPath(appointmentId), { signal });
  return response.data.data.workspace;
};

export const createPrescription = async (appointmentId, payload) => {
  const response = await api.post(appointmentPath(appointmentId), payload);
  return response.data.data.prescription;
};

export const getPrescriptionDetails = async (appointmentId, prescriptionId, { signal } = {}) => {
  const response = await api.get(prescriptionPath(appointmentId, prescriptionId), { signal });
  return response.data.data.prescription;
};

export const updatePrescription = async (appointmentId, prescriptionId, payload) => {
  const response = await api.put(prescriptionPath(appointmentId, prescriptionId), payload);
  return response.data.data.prescription;
};

export const finalizePrescription = async (appointmentId, prescriptionId, payload) => {
  const response = await api.post(`${prescriptionPath(appointmentId, prescriptionId)}/finalize`, payload);
  return response.data.data;
};

export const amendPrescription = async (appointmentId, prescriptionId, payload = {}) => {
  const response = await api.post(`${prescriptionPath(appointmentId, prescriptionId)}/amend`, payload);
  return response.data.data.prescription;
};

export const releasePrescription = async (appointmentId, prescriptionId) => {
  const response = await api.post(
    `${prescriptionPath(appointmentId, prescriptionId)}/release`
  );
  return response.data.data;
};

export const releasePrescriptionById = async (prescriptionId) => {
  const response = await api.post(
    `/doctor/prescriptions/${encodeURIComponent(prescriptionId)}/release`
  );
  return response.data.data;
};

export const getPrescriptionDocument = async (appointmentId, prescriptionId, { download = false } = {}) => {
  const response = await api.get(`${prescriptionPath(appointmentId, prescriptionId)}/document`, {
    params: { download },
  });
  return response.data.data;
};

export const regeneratePrescriptionDocument = async (appointmentId, prescriptionId) => {
  const response = await api.post(`${prescriptionPath(appointmentId, prescriptionId)}/document`);
  return response.data.data;
};

export const getPrescriptionHistory = async ({ page = 1, limit = 10, status, signal } = {}) => {
  const response = await api.get("/doctor/prescriptions", {
    params: { page, limit, ...(status ? { status } : {}) },
    signal,
  });
  return response.data.data;
};

export const getDoctorPrescriptionOverview = async ({
  page = 1,
  limit = 10,
  search,
  status,
  lifecycle,
  from,
  to,
  sort,
  signal,
} = {}) => {
  const response = await api.get("/doctor/prescriptions", {
    params: {
      page,
      limit,
      ...(search ? { search } : {}),
      ...(status ? { status } : {}),
      ...(lifecycle ? { lifecycle } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
      ...(sort ? { sort } : {}),
    },
    signal,
  });
  return response.data.data;
};

export const getDoctorPrescriptionById = async (prescriptionId, { signal } = {}) => {
  const response = await api.get(
    `/doctor/prescriptions/${encodeURIComponent(prescriptionId)}`,
    { signal }
  );
  return response.data.data.prescription;
};

export const getDoctorPrescriptionDocumentById = async (
  prescriptionId,
  { download = false } = {}
) => {
  const response = await api.get(
    `/doctor/prescriptions/${encodeURIComponent(prescriptionId)}/document`,
    { params: { download } }
  );
  return response.data.data;
};

export const getDoctorPrescriptionDocumentContent = async (
  prescriptionId,
  { download = false, signal } = {}
) => {
  const response = await api.get(
    `/doctor/prescriptions/${encodeURIComponent(prescriptionId)}/document/content`,
    { params: { download }, responseType: "blob", signal }
  );
  return toBlobDocument(response, `prescription-${prescriptionId}`);
};
