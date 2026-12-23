import api from "./api";

const basePath = (appointmentId) =>
  `/doctor/appointments/${encodeURIComponent(appointmentId)}/consultation`;

export const getConsultationWorkspace = async (appointmentId, { signal } = {}) => {
  const response = await api.get(basePath(appointmentId), { signal });
  return response.data.data;
};

export const getConsultationVitals = async (appointmentId, { signal } = {}) => {
  const response = await api.get(`${basePath(appointmentId)}/vitals`, { signal });
  return response.data.data;
};

export const recordConsultationVitals = async (appointmentId, measurement) => {
  const response = await api.post(`${basePath(appointmentId)}/vitals`, measurement);
  return response.data.data.vitals;
};

export const saveConsultationSymptoms = async (appointmentId, symptoms) => {
  const response = await api.put(`${basePath(appointmentId)}/symptoms`, symptoms);
  return response.data.data.consultation;
};

export const saveConsultationDiagnosis = async (appointmentId, diagnosis) => {
  const response = await api.put(`${basePath(appointmentId)}/diagnosis`, diagnosis);
  return response.data.data.consultation;
};

export const saveConsultationTreatmentPlan = async (appointmentId, treatmentPlan) => {
  const response = await api.put(
    `${basePath(appointmentId)}/treatment-plan`,
    treatmentPlan
  );
  return response.data.data.consultation;
};

export const saveConsultationFollowUp = async (appointmentId, followUp) => {
  const response = await api.put(`${basePath(appointmentId)}/follow-up`, followUp);
  return response.data.data.consultation;
};

export const createConsultationNote = async (appointmentId, note) => {
  const response = await api.post(`${basePath(appointmentId)}/notes`, note);
  return response.data.data.note;
};

export const updateConsultationNote = async (appointmentId, noteId, note) => {
  const response = await api.patch(
    `${basePath(appointmentId)}/notes/${encodeURIComponent(noteId)}`,
    note
  );
  return response.data.data.note;
};

export const releaseConsultation = async (appointmentId) => {
  const response = await api.post(`${basePath(appointmentId)}/release`);
  return response.data.data.consultation;
};

export const releaseConsultationNote = async (appointmentId, noteId) => {
  const response = await api.post(
    `${basePath(appointmentId)}/notes/${encodeURIComponent(noteId)}/release`
  );
  return response.data.data.note;
};
