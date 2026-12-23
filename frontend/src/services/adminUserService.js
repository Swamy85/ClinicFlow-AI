import api from "./api";

const unwrap = (response) => response.data?.data;

export const getAdminUserSummary = async () =>
  unwrap(await api.get("/admin/users/summary"));

export const getAdminAccounts = async (accountType, {
  q = "",
  status = "all",
  designation = "",
  department = "",
  from = "",
  to = "",
  page = 1,
  limit = 10,
} = {}) =>
  unwrap(
    await api.get(`/admin/users/${accountType}`, {
      params: {
        ...(q ? { q } : {}),
        ...(status && status !== "all" ? { status } : {}),
        ...(designation ? { designation } : {}),
        ...(department ? { department } : {}),
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        page,
        limit,
      },
    })
  );

export const getAdminAccountDetails = async (accountType, userId) =>
  unwrap(await api.get(`/admin/users/${accountType}/${userId}`));

export const activateAdminAccount = async (accountType, userId) =>
  unwrap(
    await api.post(`/admin/users/${accountType}/${userId}/activate`)
  );

export const deactivateAdminAccount = async (accountType, userId) =>
  unwrap(
    await api.post(`/admin/users/${accountType}/${userId}/deactivate`)
  );

export const createAdminAccount = async ({ fullName, email, password }) =>
  unwrap(
    await api.post("/admin/users/admins", {
      fullName,
      email,
      password,
    })
  );
