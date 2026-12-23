import { useEffect, useRef, useState } from "react";
import { Activity, Bell, CalendarDays, CheckCheck, ChevronRight, FileText, Pill, X } from "lucide-react";
import { useNavigate } from "react-router-dom";

import usePatientNotifications from "../../hooks/usePatientNotifications";
import "./NotificationBell.css";

const APPOINTMENT_TYPES = new Set([
  "appointment_booked",
  "appointment_confirmed",
  "appointment_rescheduled",
  "appointment_cancelled",
  "appointment_completed",
  "appointment_no_show",
  "appointment_reminder",
]);

const OBJECT_ID = /^[a-f\d]{24}$/i;

const destinationFor = (notification) => {
  if (APPOINTMENT_TYPES.has(notification.type) && OBJECT_ID.test(notification.appointment?.id || "")) {
    return `/patient/appointments/${encodeURIComponent(notification.appointment.id)}`;
  }
  return "";
};

const iconFor = (type) => {
  if (type?.startsWith("appointment_")) return CalendarDays;
  if (type?.startsWith("lab_report_")) return FileText;
  if (type?.startsWith("diagnostic_report_")) return Activity;
  if (type?.startsWith("prescription_")) return Pill;
  return Bell;
};

const formatCreatedAt = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

function NotificationBell() {
  const {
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
  } = usePatientNotifications();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return undefined;
    const closeOutside = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  const togglePopup = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) void refresh();
  };

  const handleNotificationClick = async (notification) => {
    const destination = destinationFor(notification);
    if (!notification.readAt && !(await markAsRead(notification.id))) return;
    if (destination) {
      setOpen(false);
      navigate(destination);
    }
  };

  const handleMarkAll = async () => {
    await markAllAsRead();
  };

  return (
    <div className="notification-bell" ref={rootRef}>
      <button
        type="button"
        className="notification-bell__trigger"
        onClick={togglePopup}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Notifications"
      >
        <Bell size={19} aria-hidden="true" />
        {unreadCount > 0 && <span className="notification-bell__count">{unreadCount > 99 ? "99+" : unreadCount}</span>}
      </button>

      {open && (
        <section className="notification-bell__popup" role="dialog" aria-label="Notifications">
          <header className="notification-bell__popup-header">
            <div>
              <h2>Notifications</h2>
              <span>{unreadCount} unread</span>
            </div>
            <div className="notification-bell__popup-actions">
              {unreadCount > 0 && (
                <button type="button" onClick={handleMarkAll} disabled={markingAll || Boolean(pendingNotificationId)}>
                  <CheckCheck size={15} aria-hidden="true" />
                  {markingAll ? "Saving…" : "Mark all read"}
                </button>
              )}
              <button type="button" className="notification-bell__close" onClick={() => setOpen(false)} aria-label="Close notifications">
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </header>

          <div className="notification-bell__list" aria-live="polite">
            {loading && (
              <div className="notification-bell__state" role="status"><span className="notification-bell__spinner" />Loading notifications…</div>
            )}
            {!loading && error && (
              <div className="notification-bell__state is-error" role="alert">
                <span>We couldn’t load your notifications.</span>
                <button type="button" onClick={() => void refresh()}>Try again</button>
              </div>
            )}
            {!loading && !error && notifications.length === 0 && (
              <div className="notification-bell__state">You’re all caught up. New updates will appear here.</div>
            )}
            {!loading && !error && notifications.map((notification) => {
              const Icon = iconFor(notification.type);
              const destination = destinationFor(notification);
              return (
                <button
                  type="button"
                  className={`notification-bell__item${notification.readAt ? " is-read" : " is-unread"}`}
                  key={notification.id}
                  onClick={() => void handleNotificationClick(notification)}
                  disabled={Boolean(pendingNotificationId) || markingAll}
                >
                  <span className="notification-bell__item-icon"><Icon size={17} aria-hidden="true" /></span>
                  <span className="notification-bell__item-content">
                    <span className="notification-bell__item-title">{notification.title}</span>
                    <span className="notification-bell__item-message">{notification.message}</span>
                    {notification.appointment?.scheduledAt && (
                      <span className="notification-bell__item-time">
                        Appointment: {formatCreatedAt(notification.appointment.scheduledAt)}
                      </span>
                    )}
                    <time dateTime={notification.createdAt}>{formatCreatedAt(notification.createdAt)}</time>
                  </span>
                  {destination && <ChevronRight className="notification-bell__item-chevron" size={17} aria-hidden="true" />}
                  {!notification.readAt && <span className="notification-bell__unread-dot" aria-label="Unread" />}
                </button>
              );
            })}
          </div>

          <footer className="notification-bell__popup-footer">
            {actionError ? <span role="alert">{actionError}</span> : <span>Updates from your care team</span>}
          </footer>
        </section>
      )}
    </div>
  );
}

export default NotificationBell;
