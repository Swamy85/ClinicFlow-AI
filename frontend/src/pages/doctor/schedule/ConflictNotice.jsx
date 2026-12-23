import { AlertTriangle, CalendarX2 } from "lucide-react";
import { Link } from "react-router-dom";

import { formatConflictTime } from "./scheduleUtils";

function ConflictNotice({ message, conflicts = [] }) {
  if (!message && conflicts.length === 0) return null;

  return (
    <div className="doctor-schedule__conflict" role="alert">
      <div className="doctor-schedule__conflict-heading">
        <AlertTriangle size={17} aria-hidden="true" />
        <strong>Existing appointments need attention</strong>
      </div>
      {message && <p>{message}</p>}
      {conflicts.length > 0 && (
        <ul className="doctor-schedule__conflict-list">
          {conflicts.map((conflict) => (
            <li key={conflict.id || `${conflict.localDate}-${conflict.localTime}`}>
              <CalendarX2 size={14} aria-hidden="true" />
              <span>
                {formatConflictTime(conflict)}
                {conflict.localDate ? ` · ${conflict.localDate}` : ""}
                {conflict.status ? ` · ${conflict.status}` : ""}
              </span>
              {conflict.id && (
                <Link
                  className="doctor-schedule__conflict-link"
                  to={`/doctor/appointments/${encodeURIComponent(conflict.id)}`}
                >
                  Review appointment
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="doctor-schedule__conflict-note">
        Nothing has been cancelled or rescheduled. Review these appointments before
        making this change.
      </p>
    </div>
  );
}

export default ConflictNotice;
