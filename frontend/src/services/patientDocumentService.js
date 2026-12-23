import api from "./api.js";
import { toBlobDocument } from "./documentBlob.js";

export const getPatientDocuments = async ({ page = 1, limit = 10, type = "all", signal } = {}) => {
  const response = await api.get("/patients/me/documents", { params: { page, limit, type }, signal });
  return response.data;
};

export const getPatientDocumentDownload = async (sourceType, sourceRecordId, { download = true } = {}) => {
  const response = await api.get(`/patients/me/documents/${encodeURIComponent(sourceType)}/${encodeURIComponent(sourceRecordId)}/download`, { params: { download } });
  return response.data;
};

export const getPatientDocumentContent = async (sourceType, sourceRecordId, { download = false, signal } = {}) => {
  const response = await api.get(
    `/patients/me/documents/${encodeURIComponent(sourceType)}/${encodeURIComponent(sourceRecordId)}/content`,
    { params: { download: Boolean(download) }, responseType: "blob", signal }
  );
  return toBlobDocument(response, `${sourceType}-${sourceRecordId}`);
};
