import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, RefreshCw } from "lucide-react";

import { getPharmacyDispensing } from "../../../services/pharmacyService";
import {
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

function PharmacyDispensingDetailPage() {
  const { dispensingId } = useParams();
  const [dispensing, setDispensing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getPharmacyDispensing(dispensingId);
      setDispensing(result.dispensing);
    } catch (requestError) {
      setError(
        getApiError(requestError, "We could not load this dispensing record."),
      );
    } finally {
      setLoading(false);
    }
  }, [dispensingId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="staff-page">
        <PharmacyHeader
          eyebrow="Dispensing"
          title="Dispensing record"
          subtitle="Loading the dispensing event."
        />
        <PharmacyLoading label="Loading dispensing record..." />
      </div>
    );
  }

  if (error || !dispensing) {
    return (
      <div className="staff-page">
        <PharmacyHeader
          eyebrow="Dispensing"
          title="Dispensing record"
          subtitle="Immutable record of a pharmacy dispensing event."
        />
        <PharmacyError
          title="We could not load this dispensing record"
          description={error || "The dispensing record could not be found."}
          onRetry={load}
        />
      </div>
    );
  }

  return (
    <div className="staff-page">
      <PharmacyHeader
        eyebrow="Dispensing"
        title={dispensing.dispensingNumber}
        subtitle="Recorded dispensing event with batch-level allocation details."
      >
        <Link
          className="staff-button staff-button--secondary"
          to="/staff/pharmacy/dispensings"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Dispensing history
        </Link>
        {dispensing.prescription?.id && (
          <Link
            className="staff-button staff-button--secondary"
            to={`/staff/pharmacy/prescriptions/${dispensing.prescription.id}`}
          >
            Open prescription
          </Link>
        )}
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={load}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </PharmacyHeader>

      <div className="staff-grid staff-grid--halves">
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Dispensing summary</h3>
              <p className="staff-panel__subtitle">
                Pharmacist and patient details for this event.
              </p>
            </div>
          </div>
          <dl className="pharmacy-summary-grid">
            <div>
              <dt>Patient</dt>
              <dd>
                <strong>{personName(dispensing.patient)}</strong>
                <span>{dispensing.patient?.phone || "Phone not recorded"}</span>
              </dd>
            </div>
            <div>
              <dt>Prescription</dt>
              <dd>
                {dispensing.prescription?.prescriptionNumber || "Not recorded"}
              </dd>
            </div>
            <div>
              <dt>Prescriber</dt>
              <dd>{doctorName(dispensing.prescription?.doctor)}</dd>
            </div>
            <div>
              <dt>Pharmacist</dt>
              <dd>{dispensing.pharmacist?.name || "Pharmacist"}</dd>
            </div>
            <div>
              <dt>Dispensed at</dt>
              <dd>{formatDateTime(dispensing.dispensedAt)}</dd>
            </div>
            <div>
              <dt>Items / units</dt>
              <dd>
                {dispensing.itemCount} items · {dispensing.totalQuantity} units
              </dd>
            </div>
          </dl>
          {dispensing.notes && (
            <div className="pharmacy-instructions">
              <h4>Dispensing notes</h4>
              <p>{dispensing.notes}</p>
            </div>
          )}
        </section>

        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Batch allocation</h3>
              <p className="staff-panel__subtitle">
                Earliest-expiry batches were allocated first (FEFO).
              </p>
            </div>
          </div>
          {dispensing.items?.length ? (
            <div className="pharmacy-table-wrap">
              <table className="pharmacy-table">
                <caption className="pharmacy-sr-only">
                  Dispensed items and batch allocation
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Medicine</th>
                    <th scope="col">Dispensed</th>
                    <th scope="col">Batch allocation</th>
                  </tr>
                </thead>
                <tbody>
                  {dispensing.items.map((item) => (
                    <tr key={`${item.medicationIndex}-${item.medicationName}`}>
                      <td>
                        <span className="pharmacy-table__strong">
                          {item.medicationName}
                        </span>
                        <span className="pharmacy-table__muted">
                          {item.medicine?.strength || "Strength not recorded"}
                        </span>
                      </td>
                      <td>
                        {item.quantity} of {item.prescribedQuantity}
                      </td>
                      <td>
                        <ul className="pharmacy-allocation-list">
                          {item.batchAllocations.map((allocation) => (
                            <li key={allocation.batchId}>
                              Batch {allocation.batchNumber} —{" "}
                              {allocation.quantity} units · expires{" "}
                              {allocation.expiryDate}
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <PharmacyEmpty
              title="No items recorded"
              description="This dispensing record has no items."
            />
          )}
        </section>
      </div>
    </div>
  );
}

export default PharmacyDispensingDetailPage;
