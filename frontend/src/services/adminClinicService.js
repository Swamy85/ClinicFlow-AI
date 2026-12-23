import api from "./api";

const unwrap = (response) => response.data?.data;

export const getClinicProfile = async () =>
  unwrap(await api.get("/admin/clinic/profile"));

export const updateClinicProfile = async (profile) =>
  unwrap(await api.put("/admin/clinic/profile", profile));

export const getClinicOperatingHours = async () =>
  unwrap(await api.get("/admin/clinic/operating-hours"));

export const updateClinicOperatingHours = async ({ configured, days }) =>
  unwrap(await api.put("/admin/clinic/operating-hours", { configured, days }));

export const getClinicDepartments = async () =>
  unwrap(await api.get("/admin/clinic/departments"));

export const updateClinicDepartments = async ({
  disabledClinicalDepartments,
  disabledOperationalDepartments,
}) =>
  unwrap(
    await api.put("/admin/clinic/departments", {
      disabledClinicalDepartments,
      disabledOperationalDepartments,
    })
  );

export const getClinicServices = async ({
  q = "",
  status = "all",
  page = 1,
  limit = 10,
} = {}) =>
  unwrap(
    await api.get("/admin/clinic/services", {
      params: {
        ...(q ? { q } : {}),
        ...(status && status !== "all" ? { status } : {}),
        page,
        limit,
      },
    })
  );

export const createClinicService = async ({
  testCode,
  testName,
  amount,
  active,
  effectiveFrom,
}) =>
  unwrap(
    await api.post("/admin/clinic/services", {
      ...(testCode ? { testCode } : {}),
      testName,
      amount,
      ...(active === undefined ? {} : { active }),
      ...(effectiveFrom ? { effectiveFrom } : {}),
    })
  );

export const updateClinicService = async (
  serviceId,
  { testCode, testName, amount, active, effectiveFrom }
) =>
  unwrap(
    await api.patch(`/admin/clinic/services/${serviceId}`, {
      ...(testCode === undefined ? {} : { testCode }),
      ...(testName ? { testName } : {}),
      ...(amount === undefined ? {} : { amount }),
      ...(active === undefined ? {} : { active }),
      ...(effectiveFrom ? { effectiveFrom } : {}),
    })
  );

export const getClinicAppointmentSettings = async () =>
  unwrap(await api.get("/admin/clinic/appointment-settings"));

export const updateClinicAppointmentSettings = async (settings) =>
  unwrap(await api.put("/admin/clinic/appointment-settings", settings));

export const getClinicNotificationSettings = async () =>
  unwrap(await api.get("/admin/clinic/notification-settings"));

export const updateClinicNotificationSettings = async (settings) =>
  unwrap(await api.put("/admin/clinic/notification-settings", settings));
