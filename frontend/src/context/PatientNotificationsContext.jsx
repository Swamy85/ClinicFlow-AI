import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import useAuth from "../hooks/useAuth";
import api from "../services/api";
import { PatientNotificationsContext } from "./patientNotificationsContext.js";

export function PatientNotificationsProvider({ children }) {
  const { user } = useAuth();
  return <PatientNotificationsState key={user?.id || "anonymous"} role={user?.role}>{children}</PatientNotificationsState>;
}

function PatientNotificationsState({ children, role }) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [actionError, setActionError] = useState("");
  const [pendingNotificationId, setPendingNotificationId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);
  const requestRef = useRef(null);
  const actionLockRef = useRef(false);

  const refresh = useCallback(() => {
    if (requestRef.current) return requestRef.current;
    setLoading(true);
    setError(false);
    const request = api.get("/notifications?limit=20")
      .then((response) => {
        const result = response.data?.data;
        if (!Array.isArray(result?.notifications) || !Number.isInteger(result.unreadCount) || result.unreadCount < 0) {
          throw new Error("Invalid notifications response");
        }
        setNotifications(result.notifications);
        setUnreadCount(result.unreadCount);
        return true;
      })
      .catch((requestError) => {
        console.error("Unable to load notifications", {
          status: requestError.response?.status,
          code: requestError.code,
        });
        setError(true);
        return false;
      })
      .finally(() => {
        requestRef.current = null;
        setLoading(false);
      });
    requestRef.current = request;
    return request;
  }, []);

  useEffect(() => {
    if (role === "patient") {
      void refresh();
    }
  }, [role, refresh]);

  const markAsRead = useCallback(async (notificationId) => {
    if (!notificationId || actionLockRef.current) return false;
    actionLockRef.current = true;
    setPendingNotificationId(notificationId);
    setMarkingAll(false);
    setActionError("");
    try {
      const response = await api.patch(`/notifications/${encodeURIComponent(notificationId)}/read`);
      const result = response.data?.data;
      if (!result?.notification || !Number.isInteger(result.unreadCount)) throw new Error("Invalid notification update response");
      setNotifications((current) => current.map((notification) => notification.id === notificationId ? result.notification : notification));
      setUnreadCount(result.unreadCount);
      return true;
    } catch (requestError) {
      console.error("Unable to mark notification as read", {
        status: requestError.response?.status,
        code: requestError.code,
      });
      setActionError("We couldn't update that notification. Please try again.");
      return false;
    } finally {
      actionLockRef.current = false;
      setPendingNotificationId(null);
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    if (actionLockRef.current || unreadCount === 0) return false;
    actionLockRef.current = true;
    setMarkingAll(true);
    setPendingNotificationId(null);
    setActionError("");
    try {
      const response = await api.patch("/notifications/read-all");
      const result = response.data?.data;
      if (!Number.isInteger(result?.unreadCount) || !result?.readAt) throw new Error("Invalid notification update response");
      setNotifications((current) => current.map((notification) => ({
        ...notification,
        readAt: notification.readAt || result.readAt,
      })));
      setUnreadCount(result.unreadCount);
      return true;
    } catch (requestError) {
      console.error("Unable to mark all notifications as read", {
        status: requestError.response?.status,
        code: requestError.code,
      });
      setActionError("We couldn't update your notifications. Please try again.");
      return false;
    } finally {
      actionLockRef.current = false;
      setMarkingAll(false);
    }
  }, [unreadCount]);

  const value = useMemo(() => ({
    notifications,
    unreadCount,
    loading,
    error,
    actionError,
    pendingNotificationId,
    markingAll,
    refresh,
    markAsRead,
    markAllAsRead,
  }), [notifications, unreadCount, loading, error, actionError, pendingNotificationId, markingAll, refresh, markAsRead, markAllAsRead]);

  return <PatientNotificationsContext.Provider value={value}>{children}</PatientNotificationsContext.Provider>;
}
