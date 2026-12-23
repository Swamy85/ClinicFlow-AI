import api from "./api";

export const getPatientClinicalNotes = async ({ page = 1, limit = 10, signal } = {}) => {
  const response = await api.get("/patients/me/clinical-notes", {
    params: { page, limit },
    signal,
  });
  return response.data;
};
