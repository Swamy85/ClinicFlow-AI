import api from "./api.js";
import { toBlobDocument } from "./documentBlob.js";

/**
 * Lab report API operations for the patient portal.
 *
 * All requests are scoped to the authenticated patient: the backend derives
 * patient identity from the session, so no patient identifier is ever sent
 * from the frontend. Private storage credentials are never returned to the
 * frontend; the backend authorizes and streams document bytes through the
 * authenticated API for preview or download.
 */

export const getLabReports = async (params = {}) => {
  const { page = 1, limit = 10, signal } = params;
  const response = await api.get("/patients/me/lab-reports", {
    params: { page, limit },
    signal,
  });
  return response.data;
};

export const getLabReportDocument = async (reportId, { download = false } = {}) => {
  const response = await api.get(`/patients/me/lab-reports/${encodeURIComponent(reportId)}/document`, {
    params: { download },
  });
  return response.data;
};

export const getLabReportDocumentContent = async (reportId, { download = false, signal } = {}) => {
  const response = await api.get(
    `/patients/me/lab-reports/${encodeURIComponent(reportId)}/document/content`,
    { params: { download: Boolean(download) }, responseType: "blob", signal }
  );
  return toBlobDocument(response, `lab-report-${reportId}`);
};
