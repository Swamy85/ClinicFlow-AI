import api from "./api";

export const getDoctorProfile = async () => {
  const response = await api.get("/doctor/profile");
  return response.data.data;
};

export const updateDoctorProfile = async (payload) => {
  const response = await api.patch("/doctor/profile", payload);
  return response.data.data;
};

export const getDoctorAvailability = async () => {
  const response = await api.get("/doctor/availability");
  return response.data.data;
};

export const updateDoctorAvailabilityStatus = async (isAcceptingAppointments) => {
  const response = await api.patch("/doctor/availability/status", {
    isAcceptingAppointments,
  });
  return response.data.data;
};

export const updateDoctorAvailability = async (payload) => {
  const response = await api.put("/doctor/availability", payload);
  return response.data.data;
};

export const createDoctorLeave = async (payload) => {
  const response = await api.post("/doctor/availability/leaves", payload);
  return response.data.data;
};

export const updateDoctorLeave = async (leaveId, payload) => {
  const response = await api.patch(
    `/doctor/availability/leaves/${leaveId}`,
    payload
  );
  return response.data.data;
};

export const cancelDoctorLeave = async (leaveId) => {
  const response = await api.patch(
    `/doctor/availability/leaves/${leaveId}/cancel`
  );
  return response.data.data;
};
