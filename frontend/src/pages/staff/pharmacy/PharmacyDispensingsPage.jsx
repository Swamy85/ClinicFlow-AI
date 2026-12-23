import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, RefreshCw, Search } from "lucide-react";

import { listPharmacyDispensings } from "../../../services/pharmacyService";
import {
  Pagination,
  PharmacyEmpty,
  PharmacyError,
  PharmacyHeader,
  PharmacyLoading,
} from "./PharmacyComponents";
import {
  doctorName,
  formatDateTime,
  getApiError,
  personName,
} from "./pharmacyUtils";
import "../StaffPages.css";
import "./PharmacyPages.css";

function PharmacyDispensingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const prescriptionId = searchParams.get("prescriptionId") || "";
  const patientId = searchParams.get("patientId") || "";
  const [dispensings, setDispensings] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    listPharmacyDispensings({
      prescriptionId,
      patientId,
      q: query,
      page,
      limit: 20,
    })
      .then((result) => {
        if (!isCurrent) return;
        setDispensings(result.dispensings || []);
        setPagination(result.pagination);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(requestError, "We could not load dispensing history."),
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [prescriptionId, patientId, query, page, retryKey]);

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setQuery(search.trim());
  };

  const retry = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const hasScope = Boolean(prescriptionId) || Boolean(patientId);

  return (
    <div className="staff-page">
      <PharmacyHeader
        eyebrow="Dispensing"
        title="Dispensing history"
        subtitle="Immutable records of every medicine dispensed by the pharmacy."
      >
        <Link className="staff-button staff-button--secondary" to="/staff/pharmacy/dashboard">
          <ArrowLeft size={14} aria-hidden="true" />
          Dashboard
        </Link>
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={retry}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </PharmacyHeader>

      {hasScope && (
        <section className="staff-panel pharmacy-inline-notice">
          <span>
            Showing a filtered dispensing view.{" "}
            <button
              type="button"
              className="pharmacy-link"
              onClick={() => {
                setPage(1);
                setSearchParams({});
              }}
            >
              Clear scope
            </button>
          </span>
        </section>
      )}

      <section className="staff-panel pharmacy-toolbar">
        <form className="pharmacy-searchbar" onSubmit={submitSearch} role="search">
          <div className="pharmacy-search-input">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search dispensing reference, prescription, patient or phone"
              aria-label="Search dispensing records"
            />
          </div>
          <button type="submit" className="staff-button staff-button--primary">
            Search
          </button>
        </form>
      </section>

      {loading ? (
        <PharmacyLoading label="Loading dispensing history..." />
      ) : error ? (
        <PharmacyError
          title="We could not load dispensing history"
          description={error}
          onRetry={retry}
        />
      ) : dispensings.length === 0 ? (
        <section className="staff-panel">
          <PharmacyEmpty
            title="No dispensing records match these filters"
            description="Dispensing events recorded by the pharmacy will appear here."
          />
        </section>
      ) : (
        <section className="staff-panel">
          <div className="pharmacy-table-wrap">
            <table className="pharmacy-table">
              <caption className="pharmacy-sr-only">
                Pharmacy dispensing history
              </caption>
              <thead>
                <tr>
                  <th scope="col">Reference</th>
                  <th scope="col">Prescription</th>
                  <th scope="col">Patient</th>
                  <th scope="col">Prescriber</th>
                  <th scope="col">Dispensed</th>
                  <th scope="col">Items</th>
                  <th scope="col">Units</th>
                  <th scope="col">Pharmacist</th>
                  <th scope="col">
                    <span className="pharmacy-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {dispensings.map((record) => (
                  <tr key={record.id}>
                    <td>
                      <Link
                        className="pharmacy-link"
                        to={`/staff/pharmacy/dispensings/${record.id}`}
                      >
                        {record.dispensingNumber}
                      </Link>
                    </td>
                    <td>
                      {record.prescription?.id ? (
                        <Link
                          className="pharmacy-link"
                          to={`/staff/pharmacy/prescriptions/${record.prescription.id}`}
                        >
                          {record.prescription.prescriptionNumber ||
                            "Prescription"}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <span className="pharmacy-table__strong">
                        {personName(record.patient)}
                      </span>
                      <span className="pharmacy-table__muted">
                        {record.patient?.phone || "Phone not recorded"}
                      </span>
                    </td>
                    <td>{doctorName(record.prescription?.doctor)}</td>
                    <td>{formatDateTime(record.dispensedAt)}</td>
                    <td>{record.itemCount}</td>
                    <td>{record.totalQuantity}</td>
                    <td>{record.pharmacist?.name || "Pharmacist"}</td>
                    <td>
                      <Link
                        className="staff-button staff-button--secondary staff-button--small"
                        to={`/staff/pharmacy/dispensings/${record.id}`}
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            pagination={pagination}
            onPageChange={setPage}
            label="dispensing records"
          />
        </section>
      )}
    </div>
  );
}

export default PharmacyDispensingsPage;
