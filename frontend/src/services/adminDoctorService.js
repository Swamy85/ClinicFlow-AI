import api from "./api";

const unwrap = (response) => response.data?.data;

export const getAdminDoctorOptions = async () =>
  unwrap(await api.get("/admin/doctors/options"));

export const getAdminDoctors = async ({
  q = "",
  status = "all",
  specialty = "",
  department = "",
  page = 1,
  limit = 10,
} = {}) =>
  unwrap(
    await api.get("/admin/doctors", {
      params: {
        ...(q ? { q } : {}),
        ...(status && status !== "all" ? { status } : {}),
        ...(specialty ? { specialty } : {}),
        ...(department ? { department } : {}),
        page,
        limit,
      },
    })
  );

export const getAdminDoctorDetails = async (doctorId) =>
  unwrap(await api.get(`/admin/doctors/${doctorId}`));

export const createAdminDoctor = async ({
  fullName,
  email,
  password,
  designation,
  department,
  specialties,
}) =>
  unwrap(
    await api.post("/admin/doctors", {
      fullName,
      email,
      password,
      ...(designation ? { designation } : {}),
      department,
      specialties,
    })
  );

export const updateAdminDoctor = async (
  doctorId,
  { fullName, professional, specialties }
) =>
  unwrap(
    await api.patch(`/admin/doctors/${doctorId}`, {
      ...(fullName ? { fullName } : {}),
      ...(professional ? { professional } : {}),
      ...(specialties ? { specialties } : {}),
    })
  );

export const updateAdminDoctorFees = async (doctorId, consultationFees) =>
  unwrap(
    await api.put(`/admin/doctors/${doctorId}/fees`, { consultationFees })
  );

export const getAdminDoctorAvailability = async (doctorId) =>
  unwrap(await api.get(`/admin/doctors/${doctorId}/availability`));
