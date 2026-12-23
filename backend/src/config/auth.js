
const isProduction = process.env.NODE_ENV === "production";
const requestedSameSite = process.env.COOKIE_SAME_SITE?.toLowerCase();
const cookieSameSite = requestedSameSite === "none" && !isProduction
  ? "lax"
  : requestedSameSite || (isProduction ? "none" : "lax");

export const AUTH_CONFIG = Object.freeze({
  cookie: Object.freeze({
    name: isProduction
      ? "__Host-clinicflow_session"
      : "clinicflow_session",
    httpOnly: true,
    secure: isProduction,
    sameSite: cookieSameSite,
    path: "/",
  }),

  session: Object.freeze({
    durationMs: 24 * 60 * 60 * 1000,
  }),

  password: Object.freeze({
    minimumLength: 8,
    maximumBytes: 72,
    bcryptRounds: 12,
  }),
});
