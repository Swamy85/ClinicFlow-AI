import api from "./api";

const unwrap = (response) => response.data?.data;

export const getAdminDashboard = async ({ days } = {}) =>
  unwrap(
    await api.get("/admin/dashboard", {
      params: days ? { days } : {},
    }),
  );

export const getAdminRevenueOverview = async ({ days } = {}) =>
  unwrap(
    await api.get("/admin/dashboard/revenue", {
      params: days ? { days } : {},
    }),
  );

export const getAdminActivity = async ({
  days = null,
  category = "",
  page = 1,
  limit = 10,
} = {}) =>
  unwrap(
    await api.get("/admin/dashboard/activity", {
      params: {
        ...(days ? { days } : {}),
        ...(category ? { category } : {}),
        page,
        limit,
      },
    }),
  );
