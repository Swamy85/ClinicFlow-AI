import api from "./api";

export const getDoctorPatients = async (
  { page = 1, limit = 10, search, relationship = "all" } = {},
  { signal } = {}
) => {
  const response = await api.get("/doctor/patients", {
    params: {
      page,
      limit,
      relationship,
      ...(search ? { search } : {}),
    },
    signal,
  });
  return response.data.data;
};

export const getDoctorPatientDetails = async (patientId, { signal } = {}) => {
  const response = await api.get(
    `/doctor/patients/${encodeURIComponent(patientId)}`,
    { signal }
  );
  return response.data.data;
};
