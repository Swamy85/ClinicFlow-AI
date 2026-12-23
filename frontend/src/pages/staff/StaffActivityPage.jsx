import { useEffect, useState } from "react";
import {
  ClipboardList,
  History,
  RefreshCw,
  ShieldCheck,
  UserRound,
} from "lucide-react";

import { getStaffActivity } from "../../services/staffService";
import {
  formatActivityCategory,
  formatStaffDateTime,
} from "../../utils/staff";

const categoryIcon = (category) => {
  if (category === "task") return ClipboardList;
  if (category === "profile") return UserRound;
  return History;
};

const shortReference = (reference) =>
  reference?.id ? reference.id.slice(-6).toUpperCase() : null;

function StaffActivityPage() {
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;

    getStaffActivity({ limit: 50 })
      .then((result) => {
        if (isCurrent) setActivities(result.activities);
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

  const retryActivity = () => {
    setLoading(true);
    setError(false);
    setRetryKey((value) => value + 1);
  };

  return (
    <div className="staff-page">
      <header className="staff-page__intro">
        <div>
          <p className="staff-page__eyebrow">Activity history</p>
          <h2 className="staff-page__title">My activity</h2>
          <p className="staff-page__subtitle">
            A read-only audit trail of your recent staff actions, newest first.
          </p>
        </div>
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={retryActivity}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </header>

      <p className="staff-alert staff-alert--info">
        <ShieldCheck size={13} aria-hidden="true" /> Activity records are
        generated automatically and cannot be edited or deleted.
      </p>

      {loading ? (
        <section className="staff-panel staff-state" role="status">
          <span className="staff-spinner" aria-hidden="true" />
          <p>Loading your activity history…</p>
        </section>
      ) : error ? (
        <section className="staff-panel staff-state staff-state--error" role="alert">
          <strong>We couldn’t load your activity history</strong>
          <p>Please check your connection and try again.</p>
          <button
            type="button"
            className="staff-button staff-button--secondary"
            onClick={retryActivity}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Try again
          </button>
        </section>
      ) : activities.length === 0 ? (
        <section className="staff-panel">
          <div className="staff-empty">
            <span className="staff-empty__icon">
              <History size={18} aria-hidden="true" />
            </span>
            <strong>No activity recorded yet</strong>
            <p>
              Profile updates and task status changes will appear here as you
              use the staff workspace.
            </p>
          </div>
        </section>
      ) : (
        <section className="staff-panel">
          <div className="staff-activity">
            {activities.map((activity) => {
              const Icon = categoryIcon(activity.category);
              const reference = shortReference(activity.reference);
              return (
                <div className="staff-activity__item" key={activity.id}>
                  <span className="staff-activity__marker">
                    <Icon size={10} aria-hidden="true" />
                  </span>
                  <div className="staff-activity__body">
                    <div className="staff-activity__head">
                      <span
                        className={`staff-badge staff-badge--${activity.category}`}
                      >
                        {formatActivityCategory(activity.category)}
                      </span>
                      <span className="staff-activity__meta">
                        {formatStaffDateTime(activity.createdAt)}
                      </span>
                    </div>
                    <p className="staff-activity__description">
                      {activity.description}
                    </p>
                    <p className="staff-activity__meta">
                      <span>{activity.action.replaceAll("_", " ")}</span>
                      {reference && (
                        <span>
                          {activity.reference.type} · {reference}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

export default StaffActivityPage;
