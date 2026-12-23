
import { AUTH_CONFIG } from "../config/auth.js";

export const setAuthCookie = (res, token) => {
  res.cookie(
    AUTH_CONFIG.cookie.name,
    token,
    {
      ...AUTH_CONFIG.cookie,
      maxAge: AUTH_CONFIG.session.durationMs,
    }
  );
};

export const clearAuthCookie = (res) => {
  res.clearCookie(
    AUTH_CONFIG.cookie.name,
    AUTH_CONFIG.cookie
  );
};
