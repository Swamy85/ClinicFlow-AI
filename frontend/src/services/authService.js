
import api from "./api";

// Register a new patient account
export const registerUser = async (userData) => {
  const response = await api.post(
    "/auth/register",
    userData
  );

  return response.data;
};

// Verify the user's email address
export const verifyEmail = async (token) => {
  const response = await api.post(
    "/auth/verify-email",
    { token }
  );

  return response.data;
};

export const resendVerificationEmail = async (email) => {
  const response = await api.post("/auth/resend-verification", { email });
  return response.data;
};

// Request a password reset email
export const forgotPassword = async (email) => {
  const response = await api.post(
    "/auth/forgot-password",
    { email }
  );

  return response.data;
};

// Reset password using the email token
export const resetPassword = async ({
  token,
  newPassword,
}) => {
  const response = await api.post(
    "/auth/reset-password",
    {
      token,
      newPassword,
    }
  );

  return response.data;
};

// Retrieve the current authenticated user
export const getCurrentUser = async () => {
  const response = await api.get("/auth/me");

  return response.data;
};

// Login
export const loginUser = async (credentials) => {
  const response = await api.post(
    "/auth/login",
    credentials
  );

  return response.data;
};

// Logout
export const logoutUser = async () => {
  const response = await api.post("/auth/logout");

  return response.data;
};
