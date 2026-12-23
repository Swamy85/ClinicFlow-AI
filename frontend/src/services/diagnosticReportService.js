import api from "./api.js";
import { toBlobDocument } from "./documentBlob.js";

export const getDiagnosticReports = async ({ page = 1, limit = 10, signal } = {}) => {
  const response = await api.get("/patients/me/diagnostic-reports", { params: { page, limit }, signal });
  return response.data;
};

export const getDiagnosticReportDocument = async (reportId, { download = false } = {}) => {
  const response = await api.get(`/patients/me/diagnostic-reports/${encodeURIComponent(reportId)}/document`, { params: { download } });
  return response.data;
};

export const getDiagnosticReportDocumentContent = async (reportId, { download = false, signal } = {}) => {
  const response = await api.get(
    `/patients/me/diagnostic-reports/${encodeURIComponent(reportId)}/document/content`,
    { params: { download: Boolean(download) }, responseType: "blob", signal }
  );
  return toBlobDocument(response, `diagnostic-report-${reportId}`);
};
