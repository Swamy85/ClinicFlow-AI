import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  FileCheck2,
  FileClock,
  FileText,
  History,
  Pill,
  RefreshCw,
  Search,
  SearchX,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Link } from "react-router-dom";

import { getDoctorPrescriptionOverview } from "../../../services/doctorPrescriptionService";
import { getActionError } from "../appointments/appointmentUtils";
import {
  formatDate,
  formatDateTime,
  formatReference,
  prescriptionStatusClass,
  prescriptionStatusLabel,
} from "../shared/doctorDisplayUtils";
import "./DoctorPrescriptionsDashboardPage.css";

const PAGE_SIZE = 10;

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "draft", label: "Draft" },
  { value: "active", label: "Active / finalized" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "expired", label: "Expired" },
  { value: "withheld", label: "Withheld" },
];

const LIFECYCLE_OPTIONS = [
  { value: "all", label: "All records" },
  { value: "draft", label: "Drafts" },
  { value: "finalized", label: "Finalized" },
];

const SummaryCard = ({ label, value, Icon, tone }) => (
  <div className={`doctor-prescriptions__summary-card${tone ? ` ${tone}` : ""}`}>
    <span className="doctor-prescriptions__summary-icon">
      <Icon size={18} aria-hidden="true" />
    </span>
    <div>
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  </div>
);

function DoctorPrescriptionsDashboardPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [lifecycle, setLifecycle] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [prescriptions, setPrescriptions] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [summary, setSummary] = useState(null);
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

    getDoctorPrescriptionOverview(
      {
        page,
        limit: PAGE_SIZE,
        search,
        status: status === "all" ? undefined : status,
        lifecycle: lifecycle === "all" ? undefined : lifecycle,
        from: from || undefined,
        to: to || undefined,
        sort,
      },
      { signal: controller.signal }
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        if (!Array.isArray(data?.prescriptions)) {
          throw new Error("The prescription response was incomplete.");
        }
        setPrescriptions(data.prescriptions);
        setPagination(data.pagination || null);
        setSummary(data.summary || null);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        setError(
          getActionError(
            requestError,
            "We couldn't load your prescriptions. Please try again."
          )
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [page, search, status, lifecycle, from, to, sort, refreshKey]);

  const markLoading = () => {
    setLoading(true);
    setError("");
  };

  const updateStatus = (value) => {
    markLoading();
    setStatus(value);
    setPage(1);
  };

  const updateLifecycle = (value) => {
    markLoading();
    setLifecycle(value);
    setPage(1);
  };

  const refresh = () => {
    markLoading();
    setRefreshKey((key) => key + 1);
  };

  const resetFilters = () => {
    markLoading();
    setSearchInput("");
    setSearch("");
    setStatus("all");
    setLifecycle("all");
    setFrom("");
    setTo("");
    setSort("newest");
    setPage(1);
  };

  const changePage = (nextPage) => {
    markLoading();
    setPage(nextPage);
  };

  const hasFilters =
    Boolean(search) ||
    status !== "all" ||
    lifecycle !== "all" ||
    Boolean(from) ||
    Boolean(to) ||
    sort !== "newest";
  const total = pagination?.total ?? 0;
  const totalPages = pagination?.totalPages ?? 1;
  const recent = Array.isArray(summary?.recent) ? summary.recent : [];

  return (
    <main className="doctor-prescriptions" aria-labelledby="doctor-prescriptions-title">
      <header className="doctor-prescriptions__intro">
        <div>
          <span className="doctor-prescriptions__eyebrow">PRESCRIPTION MANAGEMENT</span>
          <h2 id="doctor-prescriptions-title">Your prescriptions</h2>
          <p>
            Review every prescription you created across your appointments. Drafts stay
            private, finalized records remain unreleased until an authorized release
            workflow exists, and creation or amendment continues in the appointment
            prescription workspace.
          </p>
        </div>
        <div className="doctor-prescriptions__intro-meta">
          <span className="doctor-prescriptions__meta-chip">
            <ShieldCheck size={14} aria-hidden="true" />
            Doctor-scoped records
          </span>
          <button
            type="button"
            className="doctor-prescriptions__button is-secondary"
            onClick={refresh}
            disabled={loading}
          >
            <RefreshCw size={16} aria-hidden="true" className={loading ? "is-spinning" : ""} />
            Refresh
          </button>
        </div>
      </header>

      <section className="doctor-prescriptions__summary" aria-label="Prescription summary">
        <SummaryCard label="Total prescriptions" value={summary?.total ?? 0} Icon={Pill} />
        <SummaryCard label="Draft prescriptions" value={summary?.draft ?? 0} Icon={FileText} tone="is-draft" />
        <SummaryCard label="Finalized" value={summary?.finalized ?? 0} Icon={FileCheck2} tone="is-final" />
        <SummaryCard
          label="Awaiting release"
          value={summary?.awaitingRelease ?? 0}
          Icon={FileClock}
          tone="is-waiting"
        />
        <SummaryCard label="Released" value={summary?.released ?? 0} Icon={CheckCircle2} tone="is-released" />
      </section>

      {recent.length > 0 && (
        <section className="doctor-prescriptions__recent" aria-labelledby="prescription-recent-title">
          <div className="doctor-prescriptions__recent-heading">
            <div>
              <span className="doctor-prescriptions__eyebrow">RECENT</span>
              <h3 id="prescription-recent-title">Most recent prescriptions</h3>
            </div>
            <History size={17} aria-hidden="true" />
          </div>
          <div className="doctor-prescriptions__recent-list">
            {recent.map((prescription) => (
              <Link
                className="doctor-prescriptions__recent-item"
                key={`recent-${prescription.id}`}
                to={`/doctor/prescriptions/${encodeURIComponent(prescription.id)}`}
              >
                <span className="doctor-prescriptions__recent-mark" aria-hidden="true">
                  <Pill size={14} />
                </span>
                <span>
                  <strong>{prescription.prescriptionNumber}</strong>
                  <small>
                    {prescription.patient?.name || "Patient"} · {formatDate(prescription.issueDate)}
                  </small>
                </span>
                <span className={`doctor-prescriptions__status ${prescriptionStatusClass(prescription.status)}`}>
                  {prescriptionStatusLabel(prescription.status)}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="doctor-prescriptions__toolbar" aria-label="Prescription filters">
        <div className="doctor-prescriptions__search">
          <label htmlFor="doctor-prescription-search">Search prescriptions</label>
          <div className="doctor-prescriptions__search-control">
            <Search size={16} aria-hidden="true" />
            <input
              id="doctor-prescription-search"
              type="search"
              value={searchInput}
              placeholder="Patient name or prescription number"
              autoComplete="off"
              onChange={(event) => {
                markLoading();
                setSearchInput(event.target.value);
              }}
            />
            {searchInput && (
              <button
                type="button"
                className="doctor-prescriptions__clear-search"
                onClick={() => {
                  markLoading();
                  setSearchInput("");
                }}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="doctor-prescriptions__filter-grid">
          <label className="doctor-prescriptions__select">
            <span>Status</span>
            <select value={status} onChange={(event) => updateStatus(event.target.value)}>
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="doctor-prescriptions__select">
            <span>Lifecycle</span>
            <select value={lifecycle} onChange={(event) => updateLifecycle(event.target.value)}>
              {LIFECYCLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="doctor-prescriptions__date">
            <span>From</span>
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => {
                markLoading();
                setFrom(event.target.value);
                setPage(1);
              }}
            />
          </label>

          <label className="doctor-prescriptions__date">
            <span>To</span>
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => {
                markLoading();
                setTo(event.target.value);
                setPage(1);
              }}
            />
          </label>

          <label className="doctor-prescriptions__select">
            <span>Sort</span>
            <select
              value={sort}
              onChange={(event) => {
                markLoading();
                setSort(event.target.value);
                setPage(1);
              }}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </label>
        </div>
      </section>

      <section className="doctor-prescriptions__panel" aria-live="polite" aria-busy={loading}>
        <div className="doctor-prescriptions__panel-heading">
          <div>
            <span className="doctor-prescriptions__eyebrow">HISTORY</span>
            <h3>Prescription history</h3>
          </div>
          {!loading && !error && (
            <span className="doctor-prescriptions__count">
              {total} {total === 1 ? "prescription" : "prescriptions"}
            </span>
          )}
        </div>

        {loading ? (
          <div className="doctor-prescriptions__state" role="status">
            <span className="doctor-prescriptions__spinner" aria-hidden="true" />
            <p>Loading your prescriptions…</p>
          </div>
        ) : error ? (
          <div className="doctor-prescriptions__state is-error" role="alert">
            <SearchX size={25} aria-hidden="true" />
            <strong>Unable to load prescriptions</strong>
            <p>{error}</p>
            <button type="button" className="doctor-prescriptions__button is-primary" onClick={refresh}>
              <RefreshCw size={16} aria-hidden="true" />
              Try again
            </button>
          </div>
        ) : prescriptions.length === 0 ? (
          <div className="doctor-prescriptions__state is-empty">
            <span className="doctor-prescriptions__state-icon">
              <Pill size={24} aria-hidden="true" />
            </span>
            <strong>No prescriptions found</strong>
            <p>
              {hasFilters
                ? "No prescription matches the selected search, status, lifecycle, or date range. Try clearing the filters."
                : "Prescriptions created during your appointments will appear here."}
            </p>
            {hasFilters && (
              <button
                type="button"
                className="doctor-prescriptions__button is-secondary"
                onClick={resetFilters}
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="doctor-prescriptions__list">
            {prescriptions.map((prescription) => (
              <article className="doctor-prescriptions__card" key={prescription.id}>
                <div className="doctor-prescriptions__card-main">
                  <span className="doctor-prescriptions__icon" aria-hidden="true">
                    <Pill size={18} />
                  </span>
                  <div className="doctor-prescriptions__card-copy">
                    <div className="doctor-prescriptions__card-title">
                      <h4>{prescription.prescriptionNumber}</h4>
                      <span className={`doctor-prescriptions__status ${prescriptionStatusClass(prescription.status)}`}>
                        {prescriptionStatusLabel(prescription.status)}
                      </span>
                      {prescription.finalizedAt && !prescription.releasedAt && (
                        <span className="doctor-prescriptions__flag is-waiting">Private · awaiting release</span>
                      )}
                      {prescription.releasedAt && (
                        <span className="doctor-prescriptions__flag is-released">Released</span>
                      )}
                      {prescription.supersededBy && (
                        <span className="doctor-prescriptions__flag is-superseded">Superseded</span>
                      )}
                    </div>

                    <div className="doctor-prescriptions__meta-grid">
                      <span>
                        <UserRound size={14} aria-hidden="true" />
                        {prescription.patient?.name || "Patient"}{" "}
                        <em>{formatReference(prescription.patient?.id)}</em>
                      </span>
                      <span>
                        <CalendarDays size={14} aria-hidden="true" />
                        Issued {formatDate(prescription.issueDate)}
                      </span>
                      <span>
                        <ClipboardList size={14} aria-hidden="true" />
                        {prescription.appointment?.scheduledAt
                          ? `Appointment ${formatDateTime(prescription.appointment.scheduledAt)}`
                          : "Appointment unavailable"}
                      </span>
                      <span>
                        <Clock3 size={14} aria-hidden="true" />
                        {prescription.medicationSummary || "No medication summary"}
                      </span>
                    </div>

                    <div className="doctor-prescriptions__flags">
                      <span>
                        {prescription.documentStatus === "generated" && prescription.hasDocument
                          ? "Document available"
                          : prescription.documentStatus === "failed"
                            ? "Document generation failed"
                            : "No document yet"}
                      </span>
                      {prescription.amendmentNumber > 0 && (
                        <span>
                          Amendment {prescription.amendmentNumber}
                          {prescription.amendsPrescriptionNumber
                            ? ` of ${prescription.amendsPrescriptionNumber}`
                            : ""}
                        </span>
                      )}
                      {prescription.supersededAt && (
                        <span>Superseded {formatDate(prescription.supersededAt)}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="doctor-prescriptions__card-actions">
                  <Link
                    className="doctor-prescriptions__details-link"
                    to={`/doctor/prescriptions/${encodeURIComponent(prescription.id)}`}
                  >
                    View details
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </Link>
                  {prescription.appointment?.id && (
                    <>
                      <Link
                        className="doctor-prescriptions__secondary-link"
                        to={`/doctor/appointments/${encodeURIComponent(prescription.appointment.id)}`}
                      >
                        Appointment
                      </Link>
                      <Link
                        className="doctor-prescriptions__secondary-link"
                        to={`/doctor/appointments/${encodeURIComponent(prescription.appointment.id)}/consultation/prescriptions`}
                      >
                        <Pill size={13} aria-hidden="true" />
                        Workspace
                      </Link>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        {!loading && !error && totalPages > 1 && (
          <nav className="doctor-prescriptions__pagination" aria-label="Prescription pages">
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

export default DoctorPrescriptionsDashboardPage;
