import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  Bell,
  BellOff,
  CheckCheck,
  RefreshCw,
} from "lucide-react";

import {
  getStaffNotifications,
  markAllStaffNotificationsRead,
  markStaffNotificationRead,
} from "../../services/staffService";
import { formatStaffDateTime } from "../../utils/staff";

const formatType = (type) =>
  (type || "notification")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());

function StaffNotificationsPage() {
  const { refreshUnreadCount } = useOutletContext();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [pendingId, setPendingId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    let isCurrent = true;

    getStaffNotifications({ limit: 50 })
      .then((result) => {
        if (!isCurrent) return;
        setNotifications(result.notifications);
        setUnreadCount(result.unreadCount);
      })
      .catch(() => {
        if (isCurrent) setError(true);
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [retryKey]);

  const retryNotifications = () => {
    setLoading(true);
    setError(false);
    setRetryKey((value) => value + 1);
  };

  const handleMarkRead = async (notification) => {
    if (pendingId || markingAll || notification.readAt) return;
    setPendingId(notification.id);
    setActionError("");
    setSuccessMessage("");

    try {
      const result = await markStaffNotificationRead(notification.id);
      setNotifications((current) =>
        current.map((item) =>
          item.id === result.notification.id ? result.notification : item
        )
      );
      setUnreadCount(result.unreadCount);
      void refreshUnreadCount?.();
    } catch (requestError) {
      setActionError(
        requestError.response?.data?.message ||
          "We couldn’t mark this notification as read."
      );
    } finally {
      setPendingId(null);
    }
  };

  const handleMarkAll = async () => {
    if (markingAll || pendingId || unreadCount === 0) return;
    setMarkingAll(true);
    setActionError("");
    setSuccessMessage("");

    try {
      const result = await markAllStaffNotificationsRead();
      setNotifications((current) =>
        current.map((item) =>
          item.readAt ? item : { ...item, readAt: result.readAt }
        )
      );
      setUnreadCount(result.unreadCount);
      setSuccessMessage(
        result.updatedCount > 0
          ? "All notifications marked as read."
          : "There were no unread notifications."
      );
      void refreshUnreadCount?.();
    } catch (requestError) {
      setActionError(
        requestError.response?.data?.message ||
          "We couldn’t mark your notifications as read."
      );
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="staff-page">
      <header className="staff-page__intro">
        <div>
          <p className="staff-page__eyebrow">Notifications</p>
          <h2 className="staff-page__title">My notifications</h2>
          <p className="staff-page__subtitle">
            Updates delivered to your staff account. Notifications are private
            to you and cannot be viewed by other staff members.
          </p>
        </div>
        <div className="staff-week-nav">
          <button
            type="button"
            className="staff-button staff-button--secondary"
            onClick={retryNotifications}
            disabled={loading || markingAll}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            className="staff-button staff-button--primary"
            onClick={handleMarkAll}
            disabled={markingAll || unreadCount === 0}
          >
            <CheckCheck size={14} aria-hidden="true" />
            {markingAll ? "Marking…" : "Mark all as read"}
          </button>
        </div>
      </header>

      {!loading && !error && (
        <p className="staff-alert staff-alert--info">
          You have <strong>{unreadCount}</strong> unread{" "}
          {unreadCount === 1 ? "notification" : "notifications"}.
        </p>
      )}

      {successMessage && (
        <p className="staff-alert staff-alert--success" role="status">
          {successMessage}
        </p>
      )}
      {actionError && (
        <p className="staff-alert staff-alert--error" role="alert">
          {actionError}
        </p>
      )}

      {loading ? (
        <section className="staff-panel staff-state" role="status">
          <span className="staff-spinner" aria-hidden="true" />
          <p>Loading your notifications…</p>
        </section>
      ) : error ? (
        <section className="staff-panel staff-state staff-state--error" role="alert">
          <strong>We couldn’t load your notifications</strong>
          <p>Please check your connection and try again.</p>
          <button
            type="button"
            className="staff-button staff-button--secondary"
            onClick={retryNotifications}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Try again
          </button>
        </section>
      ) : notifications.length === 0 ? (
        <section className="staff-panel">
          <div className="staff-empty">
            <span className="staff-empty__icon">
              <BellOff size={18} aria-hidden="true" />
            </span>
            <strong>You’re all caught up</strong>
            <p>There are no staff notifications for your account right now.</p>
          </div>
        </section>
      ) : (
        <div className="staff-stack">
          {notifications.map((notification) => {
            const isUnread = !notification.readAt;
            return (
              <article
                key={notification.id}
                className={`staff-notification${isUnread ? " is-unread" : ""}`}
              >
                <span className="staff-notification__icon">
                  <Bell size={16} aria-hidden="true" />
                </span>
                <div className="staff-notification__main">
                  <h3 className="staff-notification__title">
                    {notification.title}
                    {isUnread && (
                      <span
                        className="staff-notification__dot"
                        aria-label="Unread"
                      />
                    )}
                  </h3>
                  <p className="staff-notification__message">
                    {notification.message}
                  </p>
                  <p className="staff-notification__meta">
                    <span>{formatType(notification.type)}</span>
                    <span>{formatStaffDateTime(notification.createdAt)}</span>
                    {notification.readAt && (
                      <span>Read {formatStaffDateTime(notification.readAt)}</span>
                    )}
                  </p>
                </div>
                {isUnread && (
                  <button
                    type="button"
                    className="staff-notification__action"
                    onClick={() => handleMarkRead(notification)}
                    disabled={pendingId === notification.id || markingAll}
                  >
                    {pendingId === notification.id ? "Marking…" : "Mark read"}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default StaffNotificationsPage;
