import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  CalendarDays,
  Clock3,
  Globe2,
  Plane,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";

import { getDoctorAvailability } from "../../../services/doctorProfileService";
import DateOverridesSection from "./DateOverridesSection";
import LeaveSection from "./LeaveSection";
import PreferencesSection from "./PreferencesSection";
import WeeklyScheduleSection from "./WeeklyScheduleSection";
import { formatDate } from "./scheduleUtils";
import "./DoctorSchedulePage.css";

const TABS = [
  {
    id: "weekly",
    label: "Weekly Schedule",
    Icon: Clock3,
    description: "Working hours and breaks",
  },
  {
    id: "overrides",
    label: "Date Overrides",
    Icon: CalendarDays,
    description: "Special hours or closures",
  },
  {
    id: "leave",
    label: "Leave",
    Icon: Plane,
    description: "Self-managed leave",
  },
  {
    id: "preferences",
    label: "Preferences",
    Icon: SlidersHorizontal,
    description: "Duration and booking toggle",
  },
];

const SECTION_LABELS = {
  weekly: "weekly schedule",
  overrides: "date overrides",
  leave: "leave",
  preferences: "preferences",
};

function DoctorSchedulePage() {
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [activeTab, setActiveTab] = useState("weekly");
  const [dirtySections, setDirtySections] = useState({});

  useEffect(() => {
    let isCurrentRequest = true;

    getDoctorAvailability()
      .then((responseData) => {
        if (!isCurrentRequest) return;
        setData(responseData || null);
      })
      .catch(() => {
        if (isCurrentRequest) setHasError(true);
      })
      .finally(() => {
        if (isCurrentRequest) setIsLoading(false);
      });

    return () => {
      isCurrentRequest = false;
    };
  }, [retryKey]);

  const handleDirtyChange = useCallback((section, dirty) => {
    setDirtySections((current) =>
      current[section] === dirty ? current : { ...current, [section]: dirty }
    );
  }, []);

  const handleSaved = useCallback((responseData) => {
    if (!responseData) return;
    setData((current) => ({
      availability:
        responseData.availability ?? current?.availability ?? null,
      currentAvailability:
        responseData.currentAvailability ?? current?.currentAvailability ?? null,
      options: responseData.options ?? current?.options ?? null,
    }));
  }, []);

  const dirtyLabels = useMemo(
    () =>
      Object.entries(dirtySections)
        .filter(([, dirty]) => dirty)
        .map(([section]) => SECTION_LABELS[section] || section),
    [dirtySections]
  );
  const hasUnsavedChanges = dirtyLabels.length > 0;

  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;
    const warnBeforeLeaving = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [hasUnsavedChanges]);

  const retry = () => {
    setIsLoading(true);
    setHasError(false);
    setRetryKey((value) => value + 1);
  };

  const availability = data?.availability || null;
  const currentAvailability = data?.currentAvailability || null;
  const options = data?.options || null;
  const timezone = availability?.timezone || options?.defaultTimezone || "UTC";
  const liveStatus = currentAvailability?.status || "not_configured";

  return (
    <main className="doctor-schedule" aria-labelledby="doctor-schedule-title">
      <header className="doctor-schedule__intro">
        <div>
          <span className="doctor-schedule__eyebrow">MY SCHEDULE</span>
          <h2 id="doctor-schedule-title">Schedule management</h2>
          <p>
            Configure weekly working hours, breaks, date overrides, leave, and
            appointment preferences. The backend uses these settings for every
            availability check and booking.
          </p>
        </div>
        <div className="doctor-schedule__intro-meta">
          <span className="doctor-schedule__intro-badge">
            <ShieldCheck size={15} aria-hidden="true" />
            Doctor-only settings
          </span>
          <span className="doctor-schedule__timezone-chip">
            <Globe2 size={14} aria-hidden="true" />
            {timezone}
          </span>
          <span
            className={`doctor-schedule__live-status status-${liveStatus.replaceAll(
              "_",
              "-"
            )}`}
          >
            {currentAvailability?.statusLabel || "Availability not configured"}
          </span>
        </div>
      </header>

      {hasUnsavedChanges && (
        <div className="doctor-schedule__unsaved" role="status">
          <AlertCircle size={17} aria-hidden="true" />
          <span>
            You have unsaved changes in {dirtyLabels.join(", ")}. Save or reset each
            section before leaving this page.
          </span>
        </div>
      )}

      {isLoading ? (
        <section
          className="doctor-schedule__card doctor-schedule__state-card"
          role="status"
          aria-live="polite"
        >
          <span className="doctor-schedule__spinner" aria-hidden="true" />
          <p>Loading your schedule…</p>
        </section>
      ) : hasError ? (
        <section
          className="doctor-schedule__card doctor-schedule__state-card is-error"
          role="alert"
        >
          <AlertCircle size={24} aria-hidden="true" />
          <h2>We couldn't load your schedule</h2>
          <p>Please check your connection and try again.</p>
          <button
            type="button"
            className="doctor-schedule__button doctor-schedule__button--secondary"
            onClick={retry}
          >
            <RefreshCw size={16} aria-hidden="true" />
            Try again
          </button>
        </section>
      ) : !availability ? (
        <section className="doctor-schedule__card doctor-schedule__state-card" role="status">
          <CalendarClock size={26} aria-hidden="true" />
          <h2>Your schedule is not configured yet</h2>
          <p>
            No working hours are assumed. Open the Weekly Schedule tab and enable
            the days you work to start offering appointment slots.
          </p>
          <button
            type="button"
            className="doctor-schedule__button doctor-schedule__button--primary"
            onClick={() => setActiveTab("weekly")}
          >
            Configure weekly schedule
          </button>
        </section>
      ) : null}

      {!isLoading && !hasError && (
        <>
          <div className="doctor-schedule__tabs" role="tablist" aria-label="Schedule sections">
            {TABS.map(({ id, label, Icon, description }) => (
              <button
                type="button"
                key={id}
                id={`schedule-tab-${id}`}
                role="tab"
                aria-selected={activeTab === id}
                aria-controls={`schedule-panel-${id}`}
                className={`doctor-schedule__tab${activeTab === id ? " is-active" : ""}`}
                onClick={() => setActiveTab(id)}
              >
                <Icon size={17} aria-hidden="true" />
                <span>
                  <strong>{label}</strong>
                  <small>{description}</small>
                </span>
                {dirtySections[id] && (
                  <span className="doctor-schedule__tab-dot" aria-label="Unsaved changes" />
                )}
              </button>
            ))}
          </div>

          <div
            className="doctor-schedule__panel"
            id="schedule-panel-weekly"
            role="tabpanel"
            aria-labelledby="schedule-tab-weekly"
            hidden={activeTab !== "weekly"}
          >
            <WeeklyScheduleSection
              availability={
                availability || {
                  timezone:
                    options?.defaultTimezone || "UTC",
                  weeklySchedule: [],
                }
              }
              options={options}
              onSaved={handleSaved}
              onDirtyChange={handleDirtyChange}
            />
          </div>

          <div
            className="doctor-schedule__panel"
            id="schedule-panel-overrides"
            role="tabpanel"
            aria-labelledby="schedule-tab-overrides"
            hidden={activeTab !== "overrides"}
          >
            <DateOverridesSection
              availability={availability || { dateOverrides: [] }}
              onSaved={handleSaved}
              onDirtyChange={handleDirtyChange}
            />
          </div>

          <div
            className="doctor-schedule__panel"
            id="schedule-panel-leave"
            role="tabpanel"
            aria-labelledby="schedule-tab-leave"
            hidden={activeTab !== "leave"}
          >
            <LeaveSection
              availability={availability || { leaves: [], timezone }}
              onSaved={handleSaved}
              onDirtyChange={handleDirtyChange}
            />
          </div>

          <div
            className="doctor-schedule__panel"
            id="schedule-panel-preferences"
            role="tabpanel"
            aria-labelledby="schedule-tab-preferences"
            hidden={activeTab !== "preferences"}
          >
            <PreferencesSection
              availability={
                availability || {
                  slotDurationMinutes: options?.slotDuration?.default || 30,
                  isAcceptingAppointments: false,
                }
              }
              currentAvailability={currentAvailability}
              options={options}
              onSaved={handleSaved}
              onDirtyChange={handleDirtyChange}
            />
          </div>

          {availability?.updatedAt && (
            <p className="doctor-schedule__updated">
              Last schedule update: {formatDate(availability.updatedAt.slice(0, 10))} ·{" "}
              {timezone}
            </p>
          )}
        </>
      )}
    </main>
  );
}

export default DoctorSchedulePage;
