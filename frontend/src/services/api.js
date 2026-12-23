
import axios from "axios";

const AUTH_TOKEN_KEY = "clinicflow_session_token";
let requestController = new AbortController();

export const cancelPendingRequests = () => {
  requestController.abort();
  requestController = new AbortController();
};

const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_BASE_URL ||
    "http://localhost:5000/api/v1",

  // Authentication is carried in a per-tab sessionStorage bearer token.
  // Disabling credentials prevents an older shared cookie from overriding it.
  withCredentials: false,

  headers: {
    "Content-Type": "application/json",
  },

  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = window.sessionStorage.getItem(AUTH_TOKEN_KEY);
  config.headers.set("Authorization", token ? `Bearer ${token}` : "Bearer");
  if (!config.signal) config.signal = requestController.signal;

  if (typeof FormData !== "undefined" && config.data instanceof FormData) {
    config.headers.delete("Content-Type");
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = error.config?.url || "";
    if (error.response?.status === 401 && !/\/auth\/(login|logout)$/.test(requestUrl)) {
      window.dispatchEvent(new Event("clinicflow:session-expired"));
    }
    return Promise.reject(error);
  }
);

export default api;
