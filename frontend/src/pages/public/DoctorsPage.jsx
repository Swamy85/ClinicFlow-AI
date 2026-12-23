import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Stethoscope,
  UserRound,
  X,
} from "lucide-react";

import api from "../../services/api";
import SEO from "../../components/common/SEO";
import "./DoctorsPage.css";

const PAGE_SIZE = 12;

function DoctorsPage({ patientMode = false }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSearch = searchParams.get("search") || "";
  const requestedAvailability = searchParams.get("acceptingAppointments") || "";
  const initialAvailability = ["true", "false"].includes(requestedAvailability) ? requestedAvailability : "";
  const requestedPage = Number(searchParams.get("page"));
  const initialPage = Number.isInteger(requestedPage) && requestedPage >= 1 && requestedPage <= 100000 ? requestedPage : 1;
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch.trim());
  const [availabilityFilter, setAvailabilityFilter] = useState(initialAvailability);
  const [page, setPage] = useState(initialPage);
  const [doctors, setDoctors] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, pages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const normalized = searchInput.trim().replace(/\s+/g, " ");
    const timeout = window.setTimeout(() => {
      if (search !== normalized) setPage(1);
      setSearch(normalized);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [searchInput, search]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (availabilityFilter) params.set("acceptingAppointments", availabilityFilter);
    params.set("page", String(page));
    params.set("limit", String(PAGE_SIZE));

    Promise.resolve().then(() => {
      if (controller.signal.aborted) return null;
      setLoading(true);
      setError(false);
      return api.get(`/doctors?${params.toString()}`, { signal: controller.signal });
    })
      .then((response) => {
        if (!response) return;
        const result = response.data?.data;
        if (!Array.isArray(result?.doctors) || !result?.pagination) {
          throw new Error("Invalid doctor listing response");
        }
        setDoctors(result.doctors);
        setPagination(result.pagination);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        console.error("Unable to load doctor directory", {
          status: requestError.response?.status,
          code: requestError.code,
        });
        setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [search, availabilityFilter, page, retryKey]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (availabilityFilter) params.set("acceptingAppointments", availabilityFilter);
    if (page > 1) params.set("page", String(page));
    setSearchParams(params, { replace: true });
  }, [search, availabilityFilter, page, setSearchParams]);

  const resetFilters = () => {
    setSearchInput("");
    setSearch("");
    setAvailabilityFilter("");
    setPage(1);
  };

  const hasFilters = Boolean(searchInput.trim() || availabilityFilter);

  return (
    <main className="doctors-page">
      <SEO
        title="Find a Doctor | ClinicFlow AI"
        description="Search verified, active doctors in the ClinicFlow directory by name and appointment request status."
      />

      <section className="doctors-hero">
        <div className="doctors-container">
          <span className="doctors-eyebrow"><Stethoscope size={15} /> DOCTOR DIRECTORY</span>
          <h1>Find care with <span>the right doctor.</span></h1>
          <p>Search the ClinicFlow doctor directory and review each doctor’s current appointment request status.</p>

          <div className="doctor-search-box">
            <Search size={21} aria-hidden="true" />
            <input
              type="search"
              placeholder="Search doctors by name..."
              value={searchInput}
              maxLength={80}
              onChange={(event) => setSearchInput(event.target.value)}
              aria-label="Search doctors by name"
              aria-controls="doctor-search-results"
            />
            {searchInput && (
              <button type="button" className="doctor-search-clear" onClick={() => setSearchInput("")} aria-label="Clear doctor search">
                <X size={18} />
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="doctors-directory" id="doctor-search-results">
        <div className="doctors-container">
          <div className="doctors-directory-heading">
            <div>
              <span className="doctors-section-kicker">CLINICFLOW NETWORK</span>
              <h2>Meet our doctors</h2>
              <p>Doctor profiles show verified information available to patients.</p>
            </div>
            {!loading && !error && (
              <span className="doctor-results-count" aria-live="polite">
                {pagination.total} {pagination.total === 1 ? "doctor" : "doctors"} found
              </span>
            )}
          </div>

          <div className="doctor-filters">
            <div className="doctor-filter-label"><SlidersHorizontal size={18} /><span>Filters</span></div>
            <label className="doctor-filter-control" htmlFor="doctor-accepting-filter">
              <span>Appointment requests</span>
              <select
                id="doctor-accepting-filter"
                value={availabilityFilter}
                onChange={(event) => { setAvailabilityFilter(event.target.value); setPage(1); }}
              >
                <option value="">Any status</option>
                <option value="true">Accepting requests</option>
                <option value="false">Not accepting requests</option>
              </select>
            </label>
            {hasFilters && <button type="button" className="doctor-reset-button" onClick={resetFilters}>Reset filters</button>}
          </div>

          {loading && (
            <div className="doctors-state" role="status">
              <span className="doctors-spinner" aria-hidden="true" />
              <strong>Loading doctors…</strong>
              <p>Searching the verified doctor directory.</p>
            </div>
          )}

          {!loading && error && (
            <div className="doctors-state doctors-state--error" role="alert">
              <Stethoscope size={34} aria-hidden="true" />
              <h3>We couldn’t load the doctor directory</h3>
              <p>Check your connection and try again.</p>
              <button type="button" onClick={() => setRetryKey((value) => value + 1)}><RefreshCw size={16} /> Try again</button>
            </div>
          )}

          {!loading && !error && doctors.length > 0 && (
            <>
              <div className="doctors-grid">
                {doctors.map((doctor) => {
                  const initials = doctor.fullName
                    .replace(/^Dr\.?\s*/i, "")
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((part) => part.charAt(0).toUpperCase())
                    .join("");
                  return (
                    <article className="doctor-directory-card" key={doctor.id}>
                      <div className="doctor-card-header">
                        <div className="doctor-avatar" aria-hidden="true">{initials || <UserRound size={28} />}</div>
                        <span className={`doctor-status-badge${doctor.acceptingAppointments === true ? " is-accepting" : doctor.acceptingAppointments === false ? " is-paused" : " is-unset"}`}>
                          {doctor.acceptingAppointments === true
                            ? "Accepting requests"
                            : doctor.acceptingAppointments === false
                              ? "Not accepting"
                              : "Status not set"}
                        </span>
                      </div>
                      <div className="doctor-card-content">
                        <span className="doctor-specialty">DOCTOR</span>
                        <h3>{doctor.fullName}</h3>
                        {doctor.designation && <p className="doctor-qualification">{doctor.designation}</p>}
                        <div className="doctor-information">
                          <div><CalendarCheck2 size={17} /><span>{doctor.acceptingAppointments === true ? "Open to appointment requests" : doctor.acceptingAppointments === false ? "Requests currently paused" : "Appointment status unavailable"}</span></div>
                        </div>
                        <div className="doctor-card-actions">
                          <Link to={`${patientMode ? "/patient/doctors" : "/doctors"}/${doctor.id}`} className="doctor-profile-btn">View doctor <ArrowRight size={17} /></Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {pagination.pages > 1 && (
                <nav className="doctor-pagination" aria-label="Doctor search results pages">
                  <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1 || loading}>
                    <ChevronLeft size={17} /> Previous
                  </button>
                  <span>Page {pagination.page} of {pagination.pages}</span>
                  <button type="button" onClick={() => setPage((current) => Math.min(pagination.pages, current + 1))} disabled={page >= pagination.pages || loading}>
                    Next <ChevronRight size={17} />
                  </button>
                </nav>
              )}
            </>
          )}

          {!loading && !error && doctors.length === 0 && (
            <div className="doctors-state">
              <UserRound size={38} aria-hidden="true" />
              <h3>{hasFilters ? "No doctors match these filters" : "No doctors are listed yet"}</h3>
              <p>{hasFilters ? "Try a different name or appointment request status." : "Verified active doctor profiles will appear here when available."}</p>
              {hasFilters && <button type="button" onClick={resetFilters}>Clear search and filters</button>}
            </div>
          )}

          <p className="doctors-directory-note">Only active, verified doctor profiles are shown. Specialty, qualifications, fees, and clinic location are not currently maintained in the doctor profile data.</p>
        </div>
      </section>
    </main>
  );
}

export default DoctorsPage;
