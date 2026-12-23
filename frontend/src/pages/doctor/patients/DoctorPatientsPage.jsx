import { useEffect, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Mail,
  Phone,
  RefreshCw,
  Search,
  SearchX,
  Stethoscope,
  UsersRound,
} from "lucide-react";
import { Link } from "react-router-dom";

import { getDoctorPatients } from "../../../services/doctorPatientService";
import { getActionError } from "../appointments/appointmentUtils";
import {
  accountStatusClass,
  accountStatusLabel,
  formatAge,
  formatDate,
  formatDateOnly,
  formatDateTime,
  formatReference,
} from "../shared/doctorDisplayUtils";
import "./DoctorPatientsPage.css";

const PAGE_SIZE = 10;

const RELATIONSHIP_OPTIONS = [
  { value: "all", label: "All patients" },
  { value: "upcoming", label: "Upcoming visit" },
  { value: "past", label: "Past visit" },
];

function DoctorPatientsPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [relationship, setRelationship] = useState("all");
  const [page, setPage] = useState(1);
  const [patients, setPatients] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();

    getDoctorPatients(
      { page, limit: PAGE_SIZE, search, relationship },
      { signal: controller.signal }
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        if (!Array.isArray(data?.patients)) {
          throw new Error("The patient response was incomplete.");
        }
        setPatients(data.patients);
        setPagination(data.pagination || null);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        setError(
          getActionError(
            requestError,
            "We couldn't load your patients. Please try again."
          )
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [page, search, relationship, refreshKey]);

  const updateRelationship = (value) => {
    setLoading(true);
    setError("");
    setRelationship(value);
    setPage(1);
  };

  const refresh = () => {
    setLoading(true);
    setError("");
    setRefreshKey((key) => key + 1);
  };

  const resetFilters = () => {
    setLoading(true);
    setError("");
    setSearchInput("");
    setSearch("");
    setRelationship("all");
    setPage(1);
  };

  const changePage = (nextPage) => {
    setLoading(true);
    setError("");
    setPage(nextPage);
  };

  const hasFilters = Boolean(search) || relationship !== "all";
  const total = pagination?.total ?? 0;
  const totalPages = pagination?.totalPages ?? 1;

  return (
    <main className="doctor-patients" aria-labelledby="doctor-patients-title">
      <header className="doctor-patients__intro">
        <div>
          <span className="doctor-patients__eyebrow">PATIENT DIRECTORY</span>
          <h2 id="doctor-patients-title">Your patients</h2>
          <p>
            Patients appear here only when a confirmed appointment or consultation
            connects them to your clinical workspace. Open a patient to review their
            history and authorized activity.
          </p>
        </div>
        <div className="doctor-patients__intro-meta">
          <span className="doctor-patients__meta-chip">
            <UsersRound size={14} aria-hidden="true" />
            {total} {total === 1 ? "patient" : "patients"}
          </span>
          <button
            type="button"
            className="doctor-patients__button is-secondary"
            onClick={refresh}
            disabled={loading}
          >
            <RefreshCw size={16} aria-hidden="true" className={loading ? "is-spinning" : ""} />
            Refresh
          </button>
        </div>
      </header>

      <section className="doctor-patients__toolbar" aria-label="Patient filters">
        <div className="doctor-patients__search">
          <label htmlFor="doctor-patient-search">Search patients</label>
          <div className="doctor-patients__search-control">
            <Search size={16} aria-hidden="true" />
            <input
              id="doctor-patient-search"
              type="search"
              value={searchInput}
              placeholder="Name, email, or patient reference"
              autoComplete="off"
              onChange={(event) => {
                setLoading(true);
                setError("");
                setSearchInput(event.target.value);
              }}
            />
            {searchInput && (
              <button
                type="button"
                className="doctor-patients__clear-search"
                onClick={() => {
                  setLoading(true);
                  setError("");
                  setSearchInput("");
                }}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="doctor-patients__filter-group">
          <span className="doctor-patients__filter-label">Relationship</span>
          <div
            className="doctor-patients__filter-options"
            role="group"
            aria-label="Filter patients by appointment relationship"
          >
            {RELATIONSHIP_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={relationship === option.value ? "is-active" : ""}
                aria-pressed={relationship === option.value}
                onClick={() => updateRelationship(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="doctor-patients__panel" aria-live="polite" aria-busy={loading}>
        <div className="doctor-patients__panel-heading">
          <div>
            <span className="doctor-patients__eyebrow">CLINICAL RELATIONSHIP</span>
            <h3>
              {relationship === "all"
                ? "All patients"
                : RELATIONSHIP_OPTIONS.find((option) => option.value === relationship)?.label}
            </h3>
          </div>
          {!loading && !error && (
            <span className="doctor-patients__count">
              {total} {total === 1 ? "patient" : "patients"}
            </span>
          )}
        </div>

        {loading ? (
          <div className="doctor-patients__state" role="status">
            <span className="doctor-patients__spinner" aria-hidden="true" />
            <p>Loading your patients…</p>
          </div>
        ) : error ? (
          <div className="doctor-patients__state is-error" role="alert">
            <SearchX size={25} aria-hidden="true" />
            <strong>Unable to load patients</strong>
            <p>{error}</p>
            <button
              type="button"
              className="doctor-patients__button is-primary"
              onClick={refresh}
            >
              <RefreshCw size={16} aria-hidden="true" />
              Try again
            </button>
          </div>
        ) : patients.length === 0 ? (
          <div className="doctor-patients__state is-empty">
            <span className="doctor-patients__state-icon">
              <UsersRound size={24} aria-hidden="true" />
            </span>
            <strong>No patients found</strong>
            <p>
              {hasFilters
                ? "No patient matches the selected search and relationship filter. Try clearing the filters."
                : "Patients connected to your appointments will appear here."}
            </p>
            {hasFilters && (
              <button
                type="button"
                className="doctor-patients__button is-secondary"
                onClick={resetFilters}
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="doctor-patients__list">
            {patients.map((patient) => (
              <article className="doctor-patients__card" key={patient.id}>
                <div className="doctor-patients__card-main">
                  <span className="doctor-patients__avatar" aria-hidden="true">
                    {(patient.name || "P").trim().charAt(0).toUpperCase()}
                  </span>
                  <div className="doctor-patients__card-copy">
                    <div className="doctor-patients__card-title">
                      <h4>{patient.name}</h4>
                      <span
                        className={`doctor-patients__status ${accountStatusClass(patient.accountStatus)}`}
                      >
                        {accountStatusLabel(patient.accountStatus)}
                      </span>
                      <span className="doctor-patients__reference">
                        Patient reference
                        <code title={patient.identifier}>
                          {formatReference(patient.identifier)}
                        </code>
                      </span>
                    </div>

                    <div className="doctor-patients__meta-grid">
                      <span>
                        <CalendarDays size={14} aria-hidden="true" />
                        {formatDateOnly(patient.dateOfBirth, "DOB unavailable")}
                        <em>{formatAge(patient.age, patient.dateOfBirth)}</em>
                      </span>
                      <span>
                        <Activity size={14} aria-hidden="true" />
                        Blood group {patient.bloodGroup || "not recorded"}
                      </span>
                      <span>
                        <Mail size={14} aria-hidden="true" />
                        {patient.email || "Contact not shared"}
                      </span>
                      <span>
                        <Phone size={14} aria-hidden="true" />
                        {patient.emergencyContact
                          ? `${patient.emergencyContact.name} (${patient.emergencyContact.relationship}) · ${patient.emergencyContact.phone}`
                          : "Authorized contact not recorded"}
                      </span>
                      <span>
                        <CalendarClock size={14} aria-hidden="true" />
                        Last visit {formatDate(patient.lastAppointmentAt, "No past visit")}
                      </span>
                      <span>
                        <CalendarDays size={14} aria-hidden="true" />
                        Next visit {patient.nextAppointmentAt
                          ? formatDateTime(patient.nextAppointmentAt)
                          : "Not scheduled"}
                      </span>
                      <span>
                        <Stethoscope size={14} aria-hidden="true" />
                        {patient.totalAppointments}{" "}
                        {patient.totalAppointments === 1 ? "appointment" : "appointments"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="doctor-patients__card-actions">
                  <Link
                    className="doctor-patients__details-link"
                    to={`/doctor/patients/${encodeURIComponent(patient.id)}`}
                  >
                    View patient
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}

        {!loading && !error && totalPages > 1 && (
          <nav className="doctor-patients__pagination" aria-label="Patient pages">
            <span>
              Page {pagination?.page || page} of {totalPages}
            </span>
            <div>
              <button
                type="button"
                aria-label="Previous page"
                onClick={() => changePage(Math.max(1, page - 1))}
                disabled={loading || page <= 1}
              >
                <ChevronLeft size={17} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Next page"
                onClick={() => changePage(Math.min(totalPages, page + 1))}
                disabled={loading || page >= totalPages}
              >
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            </div>
          </nav>
        )}
      </section>
    </main>
  );
}

export default DoctorPatientsPage;
