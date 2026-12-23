
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import api from "../services/api";
import { cancelPendingRequests } from "../services/api";
import AuthContext from "./authContext.js";

const AUTH_TOKEN_KEY = "clinicflow_session_token";

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading");

  const refreshUser = useCallback(async () => {
    setStatus("loading");

    try {
      const response = await api.get("/auth/me");
      const authenticatedUser = response.data?.data?.user;

      if (!authenticatedUser) {
        throw new Error("Invalid authentication response");
      }

      setUser(authenticatedUser);
      setStatus("authenticated");

      return authenticatedUser;
    } catch (error) {
      setUser(null);

      if (
        error.response?.status === 401 ||
        error.response?.status === 403
      ) {
        setStatus("unauthenticated");
        return null;
      }

      setStatus("error");
      throw error;
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      try {
        const response = await api.get("/auth/me");

        if (!isMounted) return;

        const authenticatedUser = response.data?.data?.user;

        if (!authenticatedUser) {
          setUser(null);
          setStatus("unauthenticated");
          return;
        }

        setUser(authenticatedUser);
        setStatus("authenticated");
      } catch (error) {
        if (!isMounted) return;

        setUser(null);

        if (
          error.response?.status === 401 ||
          error.response?.status === 403
        ) {
          setStatus("unauthenticated");
        } else {
          setStatus("error");
        }
      }
    };

    restoreSession();

    const handleSessionExpired = () => {
      window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
      setUser(null);
      setStatus("unauthenticated");
    };
    window.addEventListener("clinicflow:session-expired", handleSessionExpired);

    return () => {
      isMounted = false;
      window.removeEventListener("clinicflow:session-expired", handleSessionExpired);
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const response = await api.post("/auth/login", credentials);
    const authenticatedUser = response.data?.data?.user;
    const token = response.data?.data?.token;

    if (!authenticatedUser || !token) {
      throw new Error("Invalid login response");
    }

    window.sessionStorage.setItem(AUTH_TOKEN_KEY, token);
    setUser(authenticatedUser);
    setStatus("authenticated");

    return authenticatedUser;
  }, []);

  const logout = useCallback(async () => {
    // Stop protected work first, then issue logout on the replacement signal.
    cancelPendingRequests();
    try {
      await api.post("/auth/logout");
    } finally {
      window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
      cancelPendingRequests();
      setUser(null);
      setStatus("unauthenticated");
    }
  }, []);

  const updateProfilePhotoUrl = useCallback((profilePhotoUrl) => {
    setUser((current) => current ? { ...current, profilePhotoUrl } : current);
  }, []);

  const updateUserProfile = useCallback((profile) => {
    setUser((current) => {
      if (!current) return current;

      const next = { ...current };

      for (const key of ["fullName", "dateOfBirth", "bloodGroup"]) {
        if (Object.hasOwn(profile, key)) {
          next[key] = profile[key];
        }
      }

      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      user,
      status,
      isAuthenticated: status === "authenticated",
      isLoading: status === "loading",
      login,
      logout,
      refreshUser,
      updateProfilePhotoUrl,
      updateUserProfile,
    }),
    [user, status, login, logout, refreshUser, updateProfilePhotoUrl, updateUserProfile]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
