/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useMemo, useState } from "react";
import {
  BellRing,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  FlaskConical,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";

import useAuth from "../../hooks/useAuth";
import {
  createClinicService,
  getClinicAppointmentSettings,
  getClinicDepartments,
  getClinicNotificationSettings,
  getClinicOperatingHours,
  getClinicProfile,
  getClinicServices,
  updateClinicAppointmentSettings,
  updateClinicDepartments,
  updateClinicNotificationSettings,
  updateClinicOperatingHours,
  updateClinicProfile,
  updateClinicService,
} from "../../services/adminClinicService";
import { formatMoney, getApiError } from "./adminUtils";
import {
  ADMIN_PERMISSIONS,
  canViewClinicConfiguration,
  hasAdminPermission,
} from "./adminUserUtils";
import {
  AdminUserConfirmDialog,
  AdminUserEmpty,
  AdminUserError,
  AdminUserLoading,
  AdminUserNotice,
  AdminUserPagination,
} from "./AdminUserComponents";
import "../staff/StaffPages.css";
import "./AdminClinicConfigurationPage.css";

const TABS = [
  {
    id: "profile",
    label: "Clinic profile",
    description: "Public identity, contact details and timezone.",
    Icon: Building2,
    view: ADMIN_PERMISSIONS.CLINIC_PROFILE_VIEW,
    update: ADMIN_PERMISSIONS.CLINIC_PROFILE_UPDATE,
  },
  {
    id: "hours",
    label: "Operating hours",
    description: "Opening days, clinic hours and breaks.",
    Icon: Clock,
    view: ADMIN_PERMISSIONS.OPERATING_HOURS_VIEW,
    update: ADMIN_PERMISSIONS.OPERATING_HOURS_UPDATE,
  },
  {
    id: "departments",
    label: "Departments",
    description: "Clinical and operational department availability.",
    Icon: Layers,
    view: ADMIN_PERMISSIONS.DEPARTMENTS_VIEW,
    update: ADMIN_PERMISSIONS.DEPARTMENTS_UPDATE,
  },
  {
    id: "services",
    label: "Services and fees",
    description: "Service catalogue and existing consultation fees.",
    Icon: FlaskConical,
    view: ADMIN_PERMISSIONS.SERVICES_VIEW,
    update: ADMIN_PERMISSIONS.SERVICES_UPDATE,
  },
  {
    id: "appointments",
    label: "Appointment settings",
    description: "Booking window, buffers, duration and patient policy.",
    Icon: CalendarClock,
    view: ADMIN_PERMISSIONS.APPOINTMENT_SETTINGS_VIEW,
    update: ADMIN_PERMISSIONS.APPOINTMENT_SETTINGS_UPDATE,
  },
  {
    id: "notifications",
    label: "Notifications",
    description: "Enable or disable existing in-app notification categories.",
    Icon: BellRing,
    view: ADMIN_PERMISSIONS.NOTIFICATION_SETTINGS_VIEW,
    update: ADMIN_PERMISSIONS.NOTIFICATION_SETTINGS_UPDATE,
  },
];

const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const CLINIC_COPY = {
  eyebrow: "Clinic configuration",
  title: "Operational settings",
  subtitle:
    "Maintain the clinic profile, hours, departments, services, booking rules and in-app notification categories. Changes are audited and affect new activity only; existing appointments, clinical records and billing history are never rewritten.",
};

const emptyProfileForm = () => ({
  name: "",
  legalName: "",
  description: "",
  about: "",
  registrationNumber: "",
  email: "",
  phone: "",
  alternatePhone: "",
  website: "",
  logoUrl: "",
  timezone: "Asia/Kolkata",
  address: {
    line1: "",
    line2: "",
    city: "",
    state: "",
    postalCode: "",
    country: "India",
  },
});

const profileFormFrom = (profile) => ({
  ...emptyProfileForm(),
  ...profile,
  address: { ...emptyProfileForm().address, ...(profile?.address || {}) },
});

const toNumber = (value) => {
  if (value === "" || value === null || value === undefined) return value;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? value : parsed;
};

function Field({ label, hint, children, wide = false }) {
  return (
    <label
      className={`clinic-field${wide ? " clinic-field--wide" : ""}`}
    >
      <span className="clinic-field__label">{label}</span>
      {children}
      {hint && <span className="clinic-field__hint">{hint}</span>}
    </label>
  );
}

function ReadOnlyNotice({ children }) {
  return (
    <div className="clinic-readonly" role="status">
      <ShieldAlert size={15} aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

function TabLoading({ label }) {
  return (
    <div className="staff-panel">
      <AdminUserLoading label={label} />
    </div>
  );
}

function TabError({ message, onRetry }) {
  return (
    <div className="staff-panel clinic-state">
      <AdminUserError message={message} />
      <button
        type="button"
        className="staff-button staff-button--secondary"
        onClick={onRetry}
      >
        <RefreshCw size={14} aria-hidden="true" />
        Try again
      </button>
    </div>
  );
}

function useClinicTopic(loader) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    loader()
      .then((response) => {
        if (active) setData(response);
      })
      .catch((requestError) => {
        if (active) {
          setError(getApiError(requestError, "Could not load these settings."));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [loader, refreshKey]);

  return {
    data,
    setData,
    loading,
    error,
    refresh: () => setRefreshKey((value) => value + 1),
  };
}

function ProfileTab({ canEdit }) {
  const topic = useClinicTopic(getClinicProfile);
  const [form, setForm] = useState(emptyProfileForm);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    if (topic.data?.profile) {
      setForm(profileFormFrom(topic.data.profile));
    }
  }, [topic.data]);

  const updateField = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));
  const updateAddress = (key, value) =>
    setForm((current) => ({
      ...current,
      address: { ...current.address, [key]: value },
    }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canEdit || saving) return;
    setSaving(true);
    setSaveError("");
    setNotice(null);

    try {
      const response = await updateClinicProfile(form);
      setForm(profileFormFrom(response.profile));
      setNotice("Clinic profile saved. Public details now reflect this change.");
      topic.setData(response);
    } catch (requestError) {
      setSaveError(getApiError(requestError, "Could not save the clinic profile."));
    } finally {
      setSaving(false);
    }
  };

  if (topic.loading) return <TabLoading label="Loading clinic profile..." />;
  if (topic.error) return <TabError message={topic.error} onRetry={topic.refresh} />;

  return (
    <form className="staff-panel clinic-form" onSubmit={handleSubmit}>
      <header className="clinic-form__header">
        <div>
          <h3 className="staff-panel__title">Clinic profile</h3>
          <p className="staff-panel__subtitle">
            These details are safe to publish. Internal settings, credentials and
            private asset identifiers are never stored here.
          </p>
        </div>
      </header>

      {!canEdit && (
        <ReadOnlyNotice>
          You have view-only access to the clinic profile.
        </ReadOnlyNotice>
      )}
      {notice && <AdminUserNotice tone="success">{notice}</AdminUserNotice>}
      {saveError && <AdminUserNotice tone="error">{saveError}</AdminUserNotice>}

      <fieldset className="clinic-fieldset" disabled={!canEdit || saving}>
        <div className="clinic-grid clinic-grid--two">
          <Field label="Clinic name">
            <input
              className="staff-input"
              value={form.name}
              onChange={(event) => updateField("name", event.target.value)}
              required
              maxLength={120}
            />
          </Field>
          <Field label="Legal name" hint="Optional registered business name.">
            <input
              className="staff-input"
              value={form.legalName}
              onChange={(event) => updateField("legalName", event.target.value)}
              maxLength={160}
            />
          </Field>
          <Field label="Short description" wide>
            <textarea
              className="staff-input clinic-textarea"
              value={form.description}
              onChange={(event) =>
                updateField("description", event.target.value)
              }
              maxLength={500}
              rows={2}
            />
          </Field>
          <Field label="About" wide>
            <textarea
              className="staff-input clinic-textarea"
              value={form.about}
              onChange={(event) => updateField("about", event.target.value)}
              maxLength={2000}
              rows={4}
            />
          </Field>
          <Field label="Registration number">
            <input
              className="staff-input"
              value={form.registrationNumber}
              onChange={(event) =>
                updateField("registrationNumber", event.target.value)
              }
              maxLength={80}
            />
          </Field>
          <Field label="Timezone">
            <select
              className="staff-input"
              value={form.timezone}
              onChange={(event) => updateField("timezone", event.target.value)}
            >
              {(topic.data?.options?.timezones || [form.timezone]).map(
                (timezone) => (
                  <option key={timezone} value={timezone}>
                    {timezone}
                  </option>
                )
              )}
            </select>
          </Field>
          <Field label="Email">
            <input
              className="staff-input"
              type="email"
              value={form.email}
              onChange={(event) => updateField("email", event.target.value)}
              maxLength={254}
            />
          </Field>
          <Field label="Phone">
            <input
              className="staff-input"
              type="tel"
              value={form.phone}
              onChange={(event) => updateField("phone", event.target.value)}
              maxLength={25}
            />
          </Field>
          <Field label="Alternate phone">
            <input
              className="staff-input"
              type="tel"
              value={form.alternatePhone}
              onChange={(event) =>
                updateField("alternatePhone", event.target.value)
              }
              maxLength={25}
            />
          </Field>
          <Field label="Website">
            <input
              className="staff-input"
              type="url"
              value={form.website}
              onChange={(event) => updateField("website", event.target.value)}
              placeholder="https://"
              maxLength={200}
            />
          </Field>
          <Field
            label="Public logo URL"
            hint="Optional https:// image URL. Uploads and storage credentials are not accepted."
            wide
          >
            <input
              className="staff-input"
              type="url"
              value={form.logoUrl}
              onChange={(event) => updateField("logoUrl", event.target.value)}
              placeholder="https://"
              maxLength={500}
            />
          </Field>
          <Field label="Address line 1" wide>
            <input
              className="staff-input"
              value={form.address.line1}
              onChange={(event) => updateAddress("line1", event.target.value)}
              maxLength={160}
            />
          </Field>
          <Field label="Address line 2" wide>
            <input
              className="staff-input"
              value={form.address.line2}
              onChange={(event) => updateAddress("line2", event.target.value)}
              maxLength={160}
            />
          </Field>
          <Field label="City">
            <input
              className="staff-input"
              value={form.address.city}
              onChange={(event) => updateAddress("city", event.target.value)}
              maxLength={100}
            />
          </Field>
          <Field label="State">
            <input
              className="staff-input"
              value={form.address.state}
              onChange={(event) => updateAddress("state", event.target.value)}
              maxLength={100}
            />
          </Field>
          <Field label="Postal code">
            <input
              className="staff-input"
              value={form.address.postalCode}
              onChange={(event) =>
                updateAddress("postalCode", event.target.value)
              }
              maxLength={20}
            />
          </Field>
          <Field label="Country">
            <input
              className="staff-input"
              value={form.address.country}
              onChange={(event) => updateAddress("country", event.target.value)}
              maxLength={100}
            />
          </Field>
        </div>
      </fieldset>

      <div className="clinic-form__actions">
        <button
          type="submit"
          className="staff-button staff-button--primary"
          disabled={!canEdit || saving}
        >
          <Save size={15} aria-hidden="true" />
          {saving ? "Saving..." : "Save clinic profile"}
        </button>
      </div>
    </form>
  );
}

function HoursTab({ canEdit }) {
  const topic = useClinicTopic(getClinicOperatingHours);
  const [days, setDays] = useState([]);
  const [configured, setConfigured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    if (topic.data?.operatingHours) {
      setDays(topic.data.operatingHours.days || []);
      setConfigured(Boolean(topic.data.operatingHours.configured));
    }
  }, [topic.data]);

  const updateDay = (index, patch) =>
    setDays((current) =>
      current.map((day, dayIndex) =>
        dayIndex === index ? { ...day, ...patch } : day
      )
    );

  const updateBreak = (dayIndex, breakIndex, patch) =>
    setDays((current) =>
      current.map((day, index) =>
        index === dayIndex
          ? {
              ...day,
              breaks: day.breaks.map((interval, intervalIndex) =>
                intervalIndex === breakIndex
                  ? { ...interval, ...patch }
                  : interval
              ),
            }
          : day
      )
    );

  const addBreak = (dayIndex) =>
    setDays((current) =>
      current.map((day, index) =>
        index === dayIndex
          ? {
              ...day,
              breaks: [
                ...day.breaks,
                { startTime: "13:00", endTime: "13:30", label: "" },
              ],
            }
          : day
      )
    );

  const removeBreak = (dayIndex, breakIndex) =>
    setDays((current) =>
      current.map((day, index) =>
        index === dayIndex
          ? {
              ...day,
              breaks: day.breaks.filter(
                (_, intervalIndex) => intervalIndex !== breakIndex
              ),
            }
          : day
      )
    );

  const handleSave = async () => {
    if (!canEdit || saving) return;
    setConfirmOpen(false);
    setSaving(true);
    setSaveError("");
    setNotice(null);

    try {
      const response = await updateClinicOperatingHours({ configured, days });
      setDays(response.operatingHours.days || []);
      setConfigured(Boolean(response.operatingHours.configured));
      topic.setData(response);
      setNotice(
        configured
          ? "Operating hours saved. Clinic-hours enforcement now applies to new bookings; existing appointments are unchanged."
          : "Operating hours saved. Enforcement is off, so the previous booking behavior is preserved."
      );
    } catch (requestError) {
      setSaveError(
        getApiError(requestError, "Could not save clinic operating hours.")
      );
    } finally {
      setSaving(false);
    }
  };

  if (topic.loading) return <TabLoading label="Loading operating hours..." />;
  if (topic.error) return <TabError message={topic.error} onRetry={topic.refresh} />;

  return (
    <section className="staff-panel clinic-form">
      <header className="clinic-form__header">
        <div>
          <h3 className="staff-panel__title">Operating hours</h3>
          <p className="staff-panel__subtitle">
            Clinic hours apply to new bookings only after you save with
            enforcement switched on. Doctor schedules, leave, date overrides and
            confirmed appointments keep their existing rules.
          </p>
        </div>
      </header>

      {!canEdit && (
        <ReadOnlyNotice>
          You have view-only access to operating hours.
        </ReadOnlyNotice>
      )}
      {notice && <AdminUserNotice tone="success">{notice}</AdminUserNotice>}
      {saveError && <AdminUserNotice tone="error">{saveError}</AdminUserNotice>}

      <label className="clinic-switch">
        <input
          type="checkbox"
          checked={configured}
          onChange={(event) => setConfigured(event.target.checked)}
          disabled={!canEdit || saving}
        />
        <span>
          <strong>Enforce clinic operating hours for new bookings</strong>
          <small>
            When off, slots are limited only by each doctor&apos;s own schedule,
            exactly as before this configuration existed.
          </small>
        </span>
      </label>

      <div className="clinic-hours">
        {days.map((day, index) => (
          <article
            key={day.dayOfWeek}
            className={`clinic-day${day.isOpen ? " is-open" : ""}`}
          >
            <div className="clinic-day__heading">
              <label className="clinic-check">
                <input
                  type="checkbox"
                  checked={day.isOpen}
                  onChange={(event) =>
                    updateDay(index, { isOpen: event.target.checked })
                  }
                  disabled={!canEdit || saving}
                />
                <strong>
                  {WEEKDAY_NAMES[day.dayOfWeek] || `Day ${day.dayOfWeek}`}
                </strong>
              </label>
              {!day.isOpen && (
                <span className="staff-badge staff-badge--neutral">Closed</span>
              )}
            </div>

            {day.isOpen && (
              <fieldset
                className="clinic-day__body"
                disabled={!canEdit || saving}
              >
                <div className="clinic-day__times">
                  <label>
                    <span>Opens</span>
                    <input
                      className="staff-input"
                      type="time"
                      value={day.openTime}
                      onChange={(event) =>
                        updateDay(index, { openTime: event.target.value })
                      }
                    />
                  </label>
                  <label>
                    <span>Closes</span>
                    <input
                      className="staff-input"
                      type="time"
                      value={day.closeTime}
                      onChange={(event) =>
                        updateDay(index, { closeTime: event.target.value })
                      }
                    />
                  </label>
                </div>

                <div className="clinic-breaks">
                  <p className="clinic-breaks__title">Breaks</p>
                  {day.breaks.length === 0 && (
                    <p className="clinic-breaks__empty">No breaks configured.</p>
                  )}
                  {day.breaks.map((interval, breakIndex) => (
                    <div className="clinic-break-row" key={breakIndex}>
                      <input
                        className="staff-input"
                        type="time"
                        aria-label={`Break ${breakIndex + 1} start`}
                        value={interval.startTime}
                        onChange={(event) =>
                          updateBreak(index, breakIndex, {
                            startTime: event.target.value,
                          })
                        }
                      />
                      <span aria-hidden="true">to</span>
                      <input
                        className="staff-input"
                        type="time"
                        aria-label={`Break ${breakIndex + 1} end`}
                        value={interval.endTime}
                        onChange={(event) =>
                          updateBreak(index, breakIndex, {
                            endTime: event.target.value,
                          })
                        }
                      />
                      <input
                        className="staff-input clinic-break-row__label"
                        placeholder="Label (optional)"
                        aria-label={`Break ${breakIndex + 1} label`}
                        value={interval.label}
                        onChange={(event) =>
                          updateBreak(index, breakIndex, {
                            label: event.target.value,
                          })
                        }
                        maxLength={80}
                      />
                      <button
                        type="button"
                        className="staff-button staff-button--ghost staff-button--small"
                        onClick={() => removeBreak(index, breakIndex)}
                        disabled={!canEdit || saving}
                        aria-label={`Remove break ${breakIndex + 1}`}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="staff-button staff-button--secondary staff-button--small"
                    onClick={() => addBreak(index)}
                    disabled={!canEdit || saving || day.breaks.length >= 6}
                  >
                    <Plus size={13} aria-hidden="true" />
                    Add break
                  </button>
                </div>
              </fieldset>
            )}
          </article>
        ))}
      </div>

      <div className="clinic-form__actions">
        <button
          type="button"
          className="staff-button staff-button--primary"
          disabled={!canEdit || saving || days.length === 0}
          onClick={() => setConfirmOpen(true)}
        >
          <Save size={15} aria-hidden="true" />
          Save operating hours
        </button>
      </div>

      <AdminUserConfirmDialog
        open={confirmOpen}
        title="Save clinic operating hours?"
        description={
          configured
            ? "Clinic-hours enforcement will apply to new booking slots. Existing appointments, slot locks, doctor leave and date overrides are preserved."
            : "Hours will be stored but enforcement remains off, so the existing booking behavior is preserved."
        }
        confirmLabel={saving ? "Saving..." : "Save hours"}
        busy={saving}
        onConfirm={handleSave}
        onCancel={() => setConfirmOpen(false)}
      />
    </section>
  );
}

function DepartmentsTab({ canEdit }) {
  const topic = useClinicTopic(getClinicDepartments);
  const [disabledClinical, setDisabledClinical] = useState([]);
  const [disabledOperational, setDisabledOperational] = useState([]);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    if (!topic.data?.departments) return;
    setDisabledClinical(
      topic.data.departments.clinical
        .filter((department) => !department.enabled)
        .map((department) => department.value)
    );
    setDisabledOperational(
      topic.data.departments.operational
        .filter((department) => !department.enabled)
        .map((department) => department.value)
    );
  }, [topic.data]);

  const toggle = (value, enabled, setDisabled) =>
    setDisabled((current) =>
      enabled
        ? current.filter((item) => item !== value)
        : [...new Set([...current, value])]
    );

  const handleSave = async () => {
    if (!canEdit || saving) return;
    setConfirmOpen(false);
    setSaving(true);
    setSaveError("");
    setNotice(null);

    try {
      const response = await updateClinicDepartments({
        disabledClinicalDepartments: disabledClinical,
        disabledOperationalDepartments: disabledOperational,
      });
      topic.setData(response);
      setNotice(
        "Department availability saved. New assignments to disabled departments are now blocked; existing profiles, staff assignments, appointments and historical records are unchanged."
      );
    } catch (requestError) {
      setSaveError(
        getApiError(requestError, "Could not save department availability.")
      );
    } finally {
      setSaving(false);
    }
  };

  if (topic.loading) return <TabLoading label="Loading departments..." />;
  if (topic.error) return <TabError message={topic.error} onRetry={topic.refresh} />;

  const departments = topic.data?.departments;

  return (
    <section className="staff-panel clinic-form">
      <header className="clinic-form__header">
        <div>
          <h3 className="staff-panel__title">Department availability</h3>
          <p className="staff-panel__subtitle">
            Disabling a department blocks new doctor or staff assignments to it.
            Departments, existing assignments and historical clinical and
            billing records are never deleted or rewritten.
          </p>
        </div>
        <span className="staff-badge staff-badge--neutral">
          {departments?.enabledClinicalCount || 0} clinical ·{" "}
          {departments?.enabledOperationalCount || 0} operational enabled
        </span>
      </header>

      {!canEdit && (
        <ReadOnlyNotice>
          You have view-only access to department availability.
        </ReadOnlyNotice>
      )}
      {notice && <AdminUserNotice tone="success">{notice}</AdminUserNotice>}
      {saveError && <AdminUserNotice tone="error">{saveError}</AdminUserNotice>}

      <div className="clinic-grid clinic-grid--two">
        <section className="clinic-department-group">
          <h4>Clinical departments</h4>
          <p>Used by doctor profiles and specialty selection.</p>
          <fieldset disabled={!canEdit || saving}>
            {departments?.clinical?.map((department) => (
              <label className="clinic-check" key={department.value}>
                <input
                  type="checkbox"
                  checked={!disabledClinical.includes(department.value)}
                  onChange={(event) =>
                    toggle(
                      department.value,
                      event.target.checked,
                      setDisabledClinical
                    )
                  }
                />
                <span>{department.label}</span>
              </label>
            ))}
          </fieldset>
        </section>

        <section className="clinic-department-group">
          <h4>Operational departments</h4>
          <p>Used by staff designations, tasks and coordination workflows.</p>
          <fieldset disabled={!canEdit || saving}>
            {departments?.operational?.map((department) => (
              <label className="clinic-check" key={department.value}>
                <input
                  type="checkbox"
                  checked={!disabledOperational.includes(department.value)}
                  onChange={(event) =>
                    toggle(
                      department.value,
                      event.target.checked,
                      setDisabledOperational
                    )
                  }
                />
                <span>{department.label}</span>
              </label>
            ))}
          </fieldset>
        </section>
      </div>

      <div className="clinic-form__actions">
        <button
          type="button"
          className="staff-button staff-button--primary"
          disabled={!canEdit || saving}
          onClick={() => setConfirmOpen(true)}
        >
          <Save size={15} aria-hidden="true" />
          Save department availability
        </button>
      </div>

      <AdminUserConfirmDialog
        open={confirmOpen}
        title="Save department availability?"
        description="New doctor or staff assignments to disabled departments will be blocked. Existing profiles, assignments, appointments and historical records will not be modified."
        confirmLabel={saving ? "Saving..." : "Save departments"}
        busy={saving}
        onConfirm={handleSave}
        onCancel={() => setConfirmOpen(false)}
      />
    </section>
  );
}

const emptyServiceForm = () => ({
  id: null,
  testName: "",
  testCode: "",
  amount: "",
  active: true,
});

function ServicesTab({ canEdit }) {
  const [query, setQuery] = useState({ q: "", status: "all", page: 1 });
  const [search, setSearch] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const [saveError, setSaveError] = useState("");

  const load = async (nextQuery = query) => {
    setLoading(true);
    setError("");
    try {
      const response = await getClinicServices({
        q: nextQuery.q,
        status: nextQuery.status,
        page: nextQuery.page,
        limit: 10,
      });
      setData(response);
    } catch (requestError) {
      setError(getApiError(requestError, "Could not load clinic services."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.q, query.status, query.page]);

  const submitSearch = (event) => {
    event.preventDefault();
    setQuery((current) => ({ ...current, q: search.trim(), page: 1 }));
  };

  const openCreate = () => {
    setForm(emptyServiceForm());
    setSaveError("");
    setNotice(null);
  };

  const openEdit = (service) => {
    setForm({
      id: service.id,
      testName: service.testName,
      testCode: service.testCode || "",
      amount: String(service.amount ?? ""),
      active: service.active,
    });
    setSaveError("");
    setNotice(null);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (!canEdit || saving || !form) return;
    setSaving(true);
    setSaveError("");
    setNotice(null);

    try {
      const payload = {
        testName: form.testName,
        testCode: form.testCode,
        amount: toNumber(form.amount),
        active: form.active,
      };
      if (form.id) {
        await updateClinicService(form.id, payload);
        setNotice(`Service "${form.testName}" updated.`);
      } else {
        await createClinicService(payload);
        setNotice(`Service "${form.testName}" added.`);
      }
      setForm(null);
      await load(query);
    } catch (requestError) {
      setSaveError(
        getApiError(requestError, "Could not save the clinic service.")
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = (service) => {
    if (!canEdit) return;
    setForm({
      id: service.id,
      testName: service.testName,
      testCode: service.testCode || "",
      amount: String(service.amount ?? ""),
      active: !service.active,
    });
    setNotice(null);
    setSaveError("");
  };

  return (
    <section className="staff-panel clinic-form">
      <header className="clinic-form__header">
        <div>
          <h3 className="staff-panel__title">Services and fees</h3>
          <p className="staff-panel__subtitle">
            Manage the existing service catalogue. Doctor consultation fees are
            shown read-only here because they remain doctor-owned and are edited
            from doctor management.
          </p>
        </div>
        <button
          type="button"
          className="staff-button staff-button--primary"
          onClick={openCreate}
          disabled={!canEdit}
        >
          <Plus size={15} aria-hidden="true" />
          Add service
        </button>
      </header>

      {!canEdit && (
        <ReadOnlyNotice>
          You have view-only access to services and fees.
        </ReadOnlyNotice>
      )}
      {notice && <AdminUserNotice tone="success">{notice}</AdminUserNotice>}
      {saveError && <AdminUserNotice tone="error">{saveError}</AdminUserNotice>}

      <form className="clinic-filters" onSubmit={submitSearch}>
        <div className="clinic-search">
          <Search size={15} aria-hidden="true" />
          <input
            className="staff-input"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search service name or code"
            aria-label="Search services"
            maxLength={100}
          />
        </div>
        <select
          className="staff-input"
          value={query.status}
          aria-label="Filter services by status"
          onChange={(event) =>
            setQuery((current) => ({
              ...current,
              status: event.target.value,
              page: 1,
            }))
          }
        >
          <option value="all">All services</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
        <button
          type="submit"
          className="staff-button staff-button--secondary"
          disabled={loading}
        >
          <Search size={14} aria-hidden="true" />
          Search
        </button>
        <button
          type="button"
          className="staff-button staff-button--ghost"
          onClick={() => {
            setSearch("");
            setQuery({ q: "", status: "all", page: 1 });
          }}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Reset
        </button>
      </form>

      {form && (
        <form className="clinic-service-editor" onSubmit={handleSave}>
          <div className="clinic-service-editor__heading">
            <h4>{form.id ? "Edit service" : "New service"}</h4>
            <button
              type="button"
              className="staff-button staff-button--ghost staff-button--small"
              onClick={() => setForm(null)}
              aria-label="Close service editor"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
          <div className="clinic-grid clinic-grid--three">
            <Field label="Service name">
              <input
                className="staff-input"
                value={form.testName}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    testName: event.target.value,
                  }))
                }
                required
                maxLength={200}
              />
            </Field>
            <Field label="Service code">
              <input
                className="staff-input"
                value={form.testCode}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    testCode: event.target.value,
                  }))
                }
                maxLength={60}
              />
            </Field>
            <Field label="Amount (INR)">
              <input
                className="staff-input"
                inputMode="decimal"
                value={form.amount}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    amount: event.target.value,
                  }))
                }
                required
              />
            </Field>
          </div>
          <label className="clinic-switch">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  active: event.target.checked,
                }))
              }
            />
            <span>
              <strong>Active service</strong>
              <small>Inactive services remain in history but are not offered.</small>
            </span>
          </label>
          <div className="clinic-form__actions">
            <button
              type="submit"
              className="staff-button staff-button--primary"
              disabled={saving}
            >
              <Save size={15} aria-hidden="true" />
              {saving ? "Saving..." : form.id ? "Save service" : "Add service"}
            </button>
            <button
              type="button"
              className="staff-button staff-button--secondary"
              onClick={() => setForm(null)}
              disabled={saving}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <AdminUserLoading label="Loading services..." />
      ) : error ? (
        <AdminUserError message={error} />
      ) : !data?.services?.length ? (
        <AdminUserEmpty
          title="No services found"
          description={
            query.q || query.status !== "all"
              ? "Try a different search or status filter."
              : "Add the first clinic service to make it available for selection."
          }
        />
      ) : (
        <>
          <div className="clinic-table-wrap">
            <table className="clinic-table">
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Code</th>
                  <th className="clinic-table__number">Amount</th>
                  <th>Status</th>
                  <th className="clinic-table__actions-heading">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.services.map((service) => (
                  <tr key={service.id}>
                    <td>
                      <strong>{service.testName}</strong>
                    </td>
                    <td className="clinic-table__muted">
                      {service.testCode || "—"}
                    </td>
                    <td className="clinic-table__number">
                      {typeof service.amount === "number"
                        ? formatMoney(service.amount)
                        : "—"}
                    </td>
                    <td>
                      <span
                        className={`staff-badge staff-badge--${
                          service.active ? "green" : "neutral"
                        }`}
                      >
                        {service.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <div className="clinic-table__actions">
                        <button
                          type="button"
                          className="staff-button staff-button--secondary staff-button--small"
                          onClick={() => openEdit(service)}
                          disabled={!canEdit}
                        >
                          <Pencil size={13} aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          className="staff-button staff-button--ghost staff-button--small"
                          onClick={() => toggleActive(service)}
                          disabled={!canEdit}
                        >
                          {service.active ? "Deactivate" : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <AdminUserPagination
            pagination={data.pagination}
            onPageChange={(page) =>
              setQuery((current) => ({ ...current, page }))
            }
          />
        </>
      )}

      <section className="clinic-consultation-fees">
        <h4>Doctor consultation fees</h4>
        <p>
          Read-only. Fee changes remain doctor-specific and are audited through
          doctor management.
        </p>
        {!data?.consultationFees?.length ? (
          <p className="clinic-muted">
            No active doctor consultation fees are recorded.
          </p>
        ) : (
          <div className="clinic-table-wrap">
            <table className="clinic-table">
              <thead>
                <tr>
                  <th>Doctor</th>
                  <th>Department</th>
                  <th>Consultation</th>
                  <th className="clinic-table__number">Fee</th>
                </tr>
              </thead>
              <tbody>
                {data.consultationFees.map((fee) => (
                  <tr key={fee.id}>
                    <td>
                      <strong>{fee.doctorName}</strong>
                    </td>
                    <td className="clinic-table__muted">
                      {fee.department || "—"}
                    </td>
                    <td>{fee.typeLabel}</td>
                    <td className="clinic-table__number">
                      {typeof fee.amount === "number"
                        ? formatMoney(fee.amount)
                        : "Not set"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}

const appointmentFields = [
  {
    key: "defaultDurationMinutes",
    label: "Default appointment duration (minutes)",
    min: 15,
    max: 120,
    hint: "Used only when a doctor has no specific duration; doctor settings always win.",
  },
  {
    key: "bufferMinutes",
    label: "Buffer around existing appointments (minutes)",
    min: 0,
    max: 120,
    hint: "Keeps a gap before and after booked appointments when suggesting slots.",
  },
  {
    key: "minimumAdvanceMinutes",
    label: "Minimum advance notice (minutes)",
    min: 0,
    max: 10080,
    hint: "How soon before an appointment a patient may book.",
  },
  {
    key: "maximumAdvanceDays",
    label: "Maximum booking window (days)",
    min: 1,
    max: 365,
    hint: "How far ahead patients may book.",
  },
  {
    key: "cancellationCutoffMinutes",
    label: "Cancellation cutoff (minutes)",
    min: 0,
    max: 10080,
    hint: "Patients cannot cancel online within this many minutes of the appointment.",
  },
  {
    key: "rescheduleCutoffMinutes",
    label: "Reschedule cutoff (minutes)",
    min: 0,
    max: 10080,
    hint: "Patients cannot reschedule online within this many minutes of the appointment.",
  },
];

function AppointmentsTab({ canEdit }) {
  const topic = useClinicTopic(getClinicAppointmentSettings);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    if (topic.data?.appointmentSettings) {
      const settings = { ...topic.data.appointmentSettings };
      delete settings.configured;
      delete settings.updatedAt;
      setForm({
        ...settings,
        allowPatientCancellation: settings.allowPatientCancellation !== false,
        allowPatientReschedule: settings.allowPatientReschedule !== false,
      });
    }
  }, [topic.data]);

  const handleSave = async () => {
    if (!canEdit || saving || !form) return;
    setConfirmOpen(false);
    setSaving(true);
    setSaveError("");
    setNotice(null);

    try {
      const response = await updateClinicAppointmentSettings(form);
      const settings = { ...response.appointmentSettings };
      delete settings.configured;
      delete settings.updatedAt;
      setForm({
        ...settings,
        allowPatientCancellation: settings.allowPatientCancellation !== false,
        allowPatientReschedule: settings.allowPatientReschedule !== false,
      });
      topic.setData(response);
      setNotice(
        "Appointment settings saved. New bookings use these rules; existing appointments keep their duration, status and slot history."
      );
    } catch (requestError) {
      setSaveError(
        getApiError(requestError, "Could not save appointment settings.")
      );
    } finally {
      setSaving(false);
    }
  };

  if (topic.loading) {
    return <TabLoading label="Loading appointment settings..." />;
  }
  if (topic.error) {
    return <TabError message={topic.error} onRetry={topic.refresh} />;
  }

  return (
    <section className="staff-panel clinic-form">
      <header className="clinic-form__header">
        <div>
          <h3 className="staff-panel__title">Appointment settings</h3>
          <p className="staff-panel__subtitle">
            These clinic-wide defaults complement doctor availability. The
            patient cancellation and reschedule policy applies to patient actions
            only; staff and doctor workflows are unaffected.
          </p>
        </div>
        <span
          className={`staff-badge staff-badge--${
            topic.data?.appointmentSettings?.configured ? "green" : "neutral"
          }`}
        >
          {topic.data?.appointmentSettings?.configured
            ? "Enforcement active"
            : "Defaults only"}
        </span>
      </header>

      {!canEdit && (
        <ReadOnlyNotice>
          You have view-only access to appointment settings.
        </ReadOnlyNotice>
      )}
      {notice && <AdminUserNotice tone="success">{notice}</AdminUserNotice>}
      {saveError && <AdminUserNotice tone="error">{saveError}</AdminUserNotice>}

      {form && (
        <fieldset
          className="clinic-fieldset"
          disabled={!canEdit || saving}
        >
          <div className="clinic-grid clinic-grid--two">
            {appointmentFields.map((field) => (
              <Field key={field.key} label={field.label} hint={field.hint}>
                <input
                  className="staff-input"
                  type="number"
                  min={field.min}
                  max={field.max}
                  step="1"
                  value={form[field.key] ?? ""}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      [field.key]: toNumber(event.target.value),
                    }))
                  }
                />
              </Field>
            ))}
          </div>

          <div className="clinic-grid clinic-grid--two">
            <label className="clinic-switch">
              <input
                type="checkbox"
                checked={form.allowPatientCancellation}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    allowPatientCancellation: event.target.checked,
                  }))
                }
              />
              <span>
                <strong>Allow patients to cancel online</strong>
                <small>
                  Staff and doctor cancellations remain available regardless of
                  this setting.
                </small>
              </span>
            </label>
            <label className="clinic-switch">
              <input
                type="checkbox"
                checked={form.allowPatientReschedule}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    allowPatientReschedule: event.target.checked,
                  }))
                }
              />
              <span>
                <strong>Allow patients to reschedule online</strong>
                <small>
                  Staff and doctor reschedules remain available regardless of
                  this setting.
                </small>
              </span>
            </label>
          </div>
        </fieldset>
      )}

      <AdminUserNotice tone="info">
        The first save activates these clinic-wide rules. Until then, existing
        behavior is preserved: no clinic-hours restriction, no added buffer and
        no advance-window change beyond each doctor&apos;s own schedule.
      </AdminUserNotice>

      <div className="clinic-form__actions">
        <button
          type="button"
          className="staff-button staff-button--primary"
          disabled={!canEdit || saving || !form}
          onClick={() => setConfirmOpen(true)}
        >
          <Save size={15} aria-hidden="true" />
          Save appointment settings
        </button>
      </div>

      <AdminUserConfirmDialog
        open={confirmOpen}
        title="Save appointment settings?"
        description="New bookings will use these rules immediately. Existing appointments, confirmed visits, slot locks, billing and clinical histories are not modified."
        confirmLabel={saving ? "Saving..." : "Save settings"}
        busy={saving}
        onConfirm={handleSave}
        onCancel={() => setConfirmOpen(false)}
      />
    </section>
  );
}

function NotificationsTab({ canEdit }) {
  const topic = useClinicTopic(getClinicNotificationSettings);
  const [settings, setSettings] = useState({});
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    if (topic.data?.notificationSettings?.settings) {
      setSettings(topic.data.notificationSettings.settings);
    }
  }, [topic.data]);

  const categories = useMemo(
    () => topic.data?.notificationSettings?.categories || [],
    [topic.data]
  );
  const disabled = useMemo(
    () => categories.filter((category) => settings[category.value] === false),
    [categories, settings]
  );

  const handleSave = async () => {
    if (!canEdit || saving) return;
    setConfirmOpen(false);
    setSaving(true);
    setSaveError("");
    setNotice(null);

    try {
      const response = await updateClinicNotificationSettings(settings);
      setSettings(response.notificationSettings.settings);
      topic.setData(response);
      setNotice(
        disabled.length
          ? `Notification settings saved. ${disabled.length} category${
              disabled.length === 1 ? " is" : "s are"
            } now disabled for new notifications.`
          : "Notification settings saved. All categories are enabled."
      );
    } catch (requestError) {
      setSaveError(
        getApiError(requestError, "Could not save notification settings.")
      );
    } finally {
      setSaving(false);
    }
  };

  if (topic.loading) {
    return <TabLoading label="Loading notification settings..." />;
  }
  if (topic.error) {
    return <TabError message={topic.error} onRetry={topic.refresh} />;
  }

  return (
    <section className="staff-panel clinic-form">
      <header className="clinic-form__header">
        <div>
          <h3 className="staff-panel__title">Notification settings</h3>
          <p className="staff-panel__subtitle">
            These switches control existing in-app notification categories.
            Disabling a category stops new notifications of that type; it does not
            delete existing notifications or change their read and unread state.
          </p>
        </div>
        <span className="staff-badge staff-badge--neutral">
          In-app only · no SMS or push providers
        </span>
      </header>

      {!canEdit && (
        <ReadOnlyNotice>
          You have view-only access to notification settings.
        </ReadOnlyNotice>
      )}
      {notice && <AdminUserNotice tone="success">{notice}</AdminUserNotice>}
      {saveError && <AdminUserNotice tone="error">{saveError}</AdminUserNotice>}

      <div className="clinic-notification-list">
        {categories.map((category) => (
          <label className="clinic-notification" key={category.value}>
            <input
              type="checkbox"
              checked={settings[category.value] !== false}
              onChange={(event) =>
                setSettings((current) => ({
                  ...current,
                  [category.value]: event.target.checked,
                }))
              }
              disabled={!canEdit || saving}
            />
            <span>
              <strong>{category.label}</strong>
              <small>{category.description}</small>
            </span>
            <span
              className={`staff-badge staff-badge--${
                settings[category.value] !== false ? "green" : "neutral"
              }`}
            >
              {settings[category.value] !== false ? "Enabled" : "Disabled"}
            </span>
          </label>
        ))}
        {categories.length === 0 && (
          <AdminUserEmpty
            title="No notification categories"
            description="The server did not return any configurable categories."
          />
        )}
      </div>

      <AdminUserNotice tone="info">
        Administrative messages, appointment updates, reminders, laboratory,
        billing, prescription, pharmacy and staff task notifications are toggled
        independently. Message content, recipients and privacy rules are
        unchanged.
      </AdminUserNotice>

      <div className="clinic-form__actions">
        <button
          type="button"
          className="staff-button staff-button--primary"
          disabled={!canEdit || saving || categories.length === 0}
          onClick={() => setConfirmOpen(true)}
        >
          <Save size={15} aria-hidden="true" />
          Save notification settings
        </button>
      </div>

      <AdminUserConfirmDialog
        open={confirmOpen}
        title="Save notification settings?"
        description={
          disabled.length
            ? `New notifications will be skipped for: ${disabled
                .map((category) => category.label)
                .join(", ")}. Existing notifications and unread counts are preserved.`
            : "All notification categories will remain enabled for new notifications."
        }
        confirmLabel={saving ? "Saving..." : "Save settings"}
        busy={saving}
        onConfirm={handleSave}
        onCancel={() => setConfirmOpen(false)}
      />
    </section>
  );
}

const TAB_COMPONENTS = {
  profile: ProfileTab,
  hours: HoursTab,
  departments: DepartmentsTab,
  services: ServicesTab,
  appointments: AppointmentsTab,
  notifications: NotificationsTab,
};

function AdminClinicConfigurationPage() {
  const { user } = useAuth();
  const allowed = canViewClinicConfiguration(user);
  const [activeTab, setActiveTab] = useState(null);

  const visibleTabs = TABS.filter((tab) =>
    hasAdminPermission(user, tab.view)
  );

  useEffect(() => {
    if (!activeTab && visibleTabs.length > 0) {
      setActiveTab(visibleTabs[0].id);
    }
  }, [activeTab, visibleTabs]);

  if (!allowed) {
    return (
      <div className="staff-page admin-clinic-page">
        <div className="staff-panel">
          <h2 className="staff-panel__title">Permission required</h2>
          <p className="staff-panel__subtitle">
            Your administrator account does not include clinic configuration
            access.
          </p>
        </div>
      </div>
    );
  }

  const tab = TABS.find((entry) => entry.id === activeTab) || visibleTabs[0];
  const canEdit = tab ? hasAdminPermission(user, tab.update) : false;
  const ActiveComponent = tab ? TAB_COMPONENTS[tab.id] : null;

  return (
    <div className="staff-page admin-clinic-page">
      <header className="staff-page__intro">
        <div>
          <p className="staff-page__eyebrow">{CLINIC_COPY.eyebrow}</p>
          <h2 className="staff-page__title">{CLINIC_COPY.title}</h2>
          <p className="staff-page__subtitle">{CLINIC_COPY.subtitle}</p>
        </div>
      </header>

      <nav className="clinic-tabs" aria-label="Clinic configuration topics">
        {visibleTabs.map(({ id, label, description, Icon }) => (
          <button
            key={id}
            type="button"
            className={`clinic-tab${activeTab === id ? " is-active" : ""}`}
            aria-selected={activeTab === id}
            onClick={() => setActiveTab(id)}
          >
            <span className="clinic-tab__icon">
              <Icon size={17} aria-hidden="true" />
            </span>
            <span>
              <strong>{label}</strong>
              <small>{description}</small>
            </span>
          </button>
        ))}
      </nav>

      {tab && (
        <div className="clinic-tab-panel" role="region" aria-label={tab.label}>
          <ActiveComponent canEdit={canEdit} />
        </div>
      )}

      <AdminUserNotice tone="info">
        <span className="clinic-audit-note">
          <CheckCircle2 size={14} aria-hidden="true" />
          Every save is recorded in staff activity with the configuration
          category and clinic configuration reference. Existing appointment
          duration, doctor availability, leave, slot locks, clinical histories and
          billing records are preserved.
        </span>
      </AdminUserNotice>
    </div>
  );
}

export default AdminClinicConfigurationPage;
