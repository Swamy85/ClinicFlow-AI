import api from "./api.js";
import { toBlobDocument } from "./documentBlob.js";

export const getPrescriptions = async ({ page = 1, limit = 10, status, signal } = {}) => {
  const response = await api.get("/patients/me/prescriptions", { params: { page, limit, ...(status ? { status } : {}) }, signal });
  return response.data;
};

export const getPrescriptionDetails = async (prescriptionId, { signal } = {}) => {
  const response = await api.get(`/patients/me/prescriptions/${encodeURIComponent(prescriptionId)}`, { signal });
  return response.data;
};

export const getPrescriptionDocument = async (prescriptionId, { download = false } = {}) => {
  const response = await api.get(`/patients/me/prescriptions/${encodeURIComponent(prescriptionId)}/document`, { params: { download } });
  return response.data;
};

export const getPrescriptionDocumentContent = async (prescriptionId, { download = false, signal } = {}) => {
  const response = await api.get(
    `/patients/me/prescriptions/${encodeURIComponent(prescriptionId)}/document/content`,
    { params: { download: Boolean(download) }, responseType: "blob", signal }
  );
  return toBlobDocument(response, `prescription-${prescriptionId}`);
};
