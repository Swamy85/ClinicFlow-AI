import api from "./api";
const unwrap = (r) => r.data?.data;
export const getAdminAuditReport = async (topic, params) => unwrap(await api.get(`/admin/${topic}`, { params }));
