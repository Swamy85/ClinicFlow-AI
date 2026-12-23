import api from "./api";
import { toBlobDocument } from "./documentBlob";

const unwrap = (response) => response.data?.data;

export const getLabDashboard = async () =>
  unwrap(await api.get("/staff/lab/dashboard"));

export const listLabOrders = async ({
  status = "all",
  priority,
  q = "",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/lab/orders", {
      params: {
        status,
        ...(priority ? { priority } : {}),
        ...(q ? { q } : {}),
        page,
        limit,
      },
    }),
  );

export const getLabOrder = async (orderId) =>
  unwrap(await api.get(`/staff/lab/orders/${encodeURIComponent(orderId)}`));

export const collectLabSample = async (orderId, payload) =>
  unwrap(
    await api.post(
      `/staff/lab/orders/${encodeURIComponent(orderId)}/samples`,
      payload,
    ),
  );

export const listLabSamples = async ({
  status,
  q = "",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/lab/samples", {
      params: {
        ...(status ? { status } : {}),
        ...(q ? { q } : {}),
        page,
        limit,
      },
    }),
  );

export const updateLabSampleStatus = async (sampleId, payload) =>
  unwrap(
    await api.patch(
      `/staff/lab/samples/${encodeURIComponent(sampleId)}/status`,
      payload,
    ),
  );

export const startLabProcessing = async (sampleId) =>
  unwrap(
    await api.post(
      `/staff/lab/samples/${encodeURIComponent(sampleId)}/processing/start`,
    ),
  );

export const completeLabProcessing = async (sampleId, payload = {}) =>
  unwrap(
    await api.post(
      `/staff/lab/samples/${encodeURIComponent(sampleId)}/processing/complete`,
      payload,
    ),
  );

export const listLabProcessing = async ({
  status,
  q = "",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/lab/processing", {
      params: {
        ...(status ? { status } : {}),
        ...(q ? { q } : {}),
        page,
        limit,
      },
    }),
  );

export const createLabResult = async (orderId, testId, payload) =>
  unwrap(
    await api.post(
      `/staff/lab/orders/${encodeURIComponent(orderId)}/tests/${encodeURIComponent(testId)}/results`,
      payload,
    ),
  );

export const updateLabResult = async (resultId, payload) =>
  unwrap(
    await api.patch(`/staff/lab/results/${encodeURIComponent(resultId)}`, payload),
  );

export const submitLabResult = async (resultId) =>
  unwrap(
    await api.post(
      `/staff/lab/results/${encodeURIComponent(resultId)}/submit`,
    ),
  );

export const amendLabResult = async (resultId, payload) =>
  unwrap(
    await api.post(
      `/staff/lab/results/${encodeURIComponent(resultId)}/amend`,
      payload,
    ),
  );

export const listLabResults = async ({
  status = "current",
  q = "",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/lab/results", {
      params: {
        status,
        ...(q ? { q } : {}),
        page,
        limit,
      },
    }),
  );

export const getLabVerificationQueue = async ({ page = 1, limit = 20 } = {}) =>
  unwrap(
    await api.get("/staff/lab/verification/queue", { params: { page, limit } }),
  );

export const verifyLabResult = async (resultId, payload) =>
  unwrap(
    await api.post(
      `/staff/lab/results/${encodeURIComponent(resultId)}/verify`,
      payload,
    ),
  );

export const verifyLabReport = async (reportId, payload) =>
  unwrap(
    await api.post(
      `/staff/lab/reports/${encodeURIComponent(reportId)}/verify`,
      payload,
    ),
  );

export const uploadLabReport = async (orderId, { file, ...fields }) => {
  const formData = new FormData();
  formData.append("report", file);
  Object.entries(fields).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      formData.append(key, value);
    }
  });

  return unwrap(
    await api.post(
      `/staff/lab/orders/${encodeURIComponent(orderId)}/reports`,
      formData,
    ),
  );
};

export const listLabReports = async (orderId) =>
  unwrap(
    await api.get(`/staff/lab/orders/${encodeURIComponent(orderId)}/reports`),
  );

export const getLabReportDocument = async (reportId, { download = false } = {}) => {
  const response = await api.get(
    `/staff/lab/reports/${encodeURIComponent(reportId)}/document/content`,
    { params: { download: Boolean(download) }, responseType: "blob" },
  );
  return toBlobDocument(response, `lab-report-${reportId}`);
};
