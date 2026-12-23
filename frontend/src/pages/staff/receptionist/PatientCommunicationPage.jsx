import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  Mail,
  MessageSquare,
  Search,
  Send,
  Smartphone,
  X,
} from "lucide-react";

import {
  getCommunicationHistory,
  getCommunicationOptions,
  getPatientAdministrativeDetails,
  searchPatients,
  sendCommunication,
} from "../../../services/receptionistService";
import {
  InlineNotice,
  ReceptionistEmpty,
  ReceptionistError,
  ReceptionistHeader,
  ReceptionistLoading,
} from "./ReceptionistComponents";
import {
  createRequestId,
  formatAppointmentTime,
} from "./receptionistUtils";
import "../StaffPages.css";
import "./ReceptionistPages.css";

const CHANNEL_ICONS = {
  in_app: MessageSquare,
  email: Mail,
  sms: Smartphone,
};

const CHANNEL_LABELS = {
  in_app: "In-app notification",
  email: "Email",
  sms: "SMS",
};

const STATUS_LABELS = {
  queued: "Queued",
  sent: "Sent",
  failed: "Failed",
};

function buildPreview({ category, appointment, template }) {
  if (!template) return "";
  if (!template.requiresAppointment) {
    return "This is an administrative update from ClinicFlow AI. Please contact reception if you need assistance.";
  }
  if (!appointment) return "Select an appointment to preview this message.";
  const doctorName = appointment.doctor?.name || "your doctor";
  const date = new Intl.DateTimeFormat(undefined, {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(appointment.scheduledAt));
  const time = `${new Intl.DateTimeFormat(undefined, {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(appointment.scheduledAt))} (Asia/Kolkata)`;

  switch (category) {
    case "appointment_confirmation":
      return `Your appointment with Dr. ${doctorName} on ${date} at ${time} is confirmed.`;
    case "appointment_reminder":
      return `This is a reminder of your appointment with Dr. ${doctorName} on ${date} at ${time}.`;
    case "appointment_rescheduled":
      return `Your appointment with Dr. ${doctorName} has been moved to ${date} at ${time}.`;
    case "check_in_confirmation":
      return `You are checked in for your appointment with Dr. ${doctorName} on ${date} at ${time}. Please wait to be called.`;
    default:
      return "";
  }
}

function PatientCommunicationPage() {
  const [searchParams] = useSearchParams();
  const initialPatientId = searchParams.get("patientId") || "";

  const [options, setOptions] = useState(null);
  const [optionsError, setOptionsError] = useState("");
  const [patientQuery, setPatientQuery] = useState("");
  const [patientResults, setPatientResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [patient, setPatient] = useState(null);
  const [patientDetails, setPatientDetails] = useState(null);
  const [loadingPatient, setLoadingPatient] = useState(false);

  const [category, setCategory] = useState("appointment_confirmation");
  const [channel, setChannel] = useState("in_app");
  const [appointmentId, setAppointmentId] = useState("");
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [requestId, setRequestId] = useState(createRequestId);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [success, setSuccess] = useState(null);

  useEffect(() => {
    getCommunicationOptions()
      .then(setOptions)
      .catch(() => {
        setOptionsError("We couldn’t load the communication options.");
      });
  }, []);

  const loadPatient = async (patientId) => {
    setLoadingPatient(true);
    setSearchError("");
    try {
      const data = await getPatientAdministrativeDetails(patientId);
      setPatient(data.patient);
      setPatientDetails(data);
      setAppointmentId("");
      setSuccess(null);
      setRequestId(createRequestId());
      loadHistory(patientId);
    } catch (error) {
      setSearchError(
        error.response?.data?.message || "We couldn’t load this patient."
      );
    } finally {
      setLoadingPatient(false);
    }
  };

  const loadHistory = (patientId) => {
    setHistoryLoading(true);
    setHistoryError("");
    getCommunicationHistory({ patientId, limit: 20 })
      .then((data) => setHistory(data.communications || []))
      .catch(() => setHistoryError("We couldn’t load communication history."))
      .finally(() => setHistoryLoading(false));
  };

  useEffect(() => {
    if (!initialPatientId) return;
    // Load the patient named by the incoming deep link.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadPatient(initialPatientId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPatientId]);

  const searchPatient = async (event) => {
    event.preventDefault();
    const trimmed = patientQuery.trim();
    if (trimmed.length < 2) {
      setSearchError("Enter at least 2 characters to search.");
      return;
    }
    setSearching(true);
    setSearchError("");
    try {
      const data = await searchPatients({ q: trimmed, limit: 8 });
      setPatientResults(data.patients || []);
    } catch (error) {
      setSearchError(
        error.response?.data?.message || "Patient search failed."
      );
    } finally {
      setSearching(false);
    }
  };

  const choosePatient = (selected) => {
    setPatientResults([]);
    setPatientQuery(selected.fullName);
    loadPatient(selected.id);
  };

  const templates = options?.templates || [];
  const selectedTemplate = templates.find((item) => item.category === category);
  const appointments = patientDetails?.appointments || [];
  const selectedAppointment = appointments.find(
    (appointment) => appointment.id === appointmentId
  );
  const channelOptions = useMemo(() => options?.channels || {}, [options]);
  const availableChannels = Object.entries(channelOptions).filter(
    ([key]) =>
      key !== "sms" &&
      channelOptions[key]?.available &&
      selectedTemplate?.channels?.includes(key)
  );
  const preview = buildPreview({
    category,
    appointment: selectedAppointment,
    template: selectedTemplate,
  });
  const requiresAppointment = Boolean(selectedTemplate?.requiresAppointment);

  useEffect(() => {
    if (!selectedTemplate) return;
    const allowed = selectedTemplate.channels.filter(
      (key) => channelOptions[key]?.available
    );
    if (!allowed.includes(channel)) {
      // Keep the selected channel valid for this template and configured clinic.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setChannel(allowed[0] || "in_app");
    }
  }, [selectedTemplate, channel, channelOptions]);

  const canSend =
    Boolean(patient) &&
    Boolean(selectedTemplate) &&
    Boolean(channelOptions[channel]?.available) &&
    (!requiresAppointment || Boolean(selectedAppointment)) &&
    !sending;

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    setSendError("");
    try {
      const result = await sendCommunication({
        patientId: patient.id,
        category,
        channel,
        ...(requiresAppointment ? { appointmentId } : {}),
        ...(!requiresAppointment ? { requestId } : {}),
      });
      setSuccess(result);
      setConfirming(false);
      setRequestId(createRequestId());
      loadHistory(patient.id);
    } catch (error) {
      setSendError(
        error.response?.data?.message ||
          "We couldn’t send this message. The delivery attempt may be recorded as failed."
      );
      if (patient) loadHistory(patient.id);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="staff-page">
      <ReceptionistHeader
        eyebrow="Patient communication"
        title="Administrative messages"
        subtitle="Use approved administrative templates only. Clinical notes, diagnoses, prescriptions and clinical advice cannot be sent from reception."
      />

      {optionsError && <InlineNotice tone="error">{optionsError}</InlineNotice>}

      <div className="staff-grid staff-grid--two">
        <div className="staff-stack">
          <section className="staff-panel">
            <div className="staff-panel__header">
              <div>
                <h3 className="staff-panel__title">Select a patient</h3>
                <p className="staff-panel__subtitle">
                  Search by name, phone, email or patient identifier.
                </p>
              </div>
            </div>

            <form className="receptionist-searchbar" onSubmit={searchPatient}>
              <label className="receptionist-field receptionist-field--grow">
                <span>Patient search</span>
                <div className="receptionist-search-input">
                  <Search size={17} aria-hidden="true" />
                  <input
                    value={patientQuery}
                    onChange={(event) => setPatientQuery(event.target.value)}
                    placeholder="Name, phone, email or patient ID"
                  />
                </div>
              </label>
              <button type="submit" className="staff-button staff-button--secondary">
                Search
              </button>
            </form>

            {searchError && <InlineNotice tone="error">{searchError}</InlineNotice>}

            {searching ? (
              <ReceptionistLoading label="Searching patients…" />
            ) : patientResults.length > 0 ? (
              <ul className="receptionist-result-list">
                {patientResults.map((result) => (
                  <li key={result.id}>
                    <div className="receptionist-person">
                      <span className="receptionist-avatar">
                        {result.fullName?.charAt(0) || "P"}
                      </span>
                      <div>
                        <strong>{result.fullName}</strong>
                        <small>
                          {result.email} · {result.phone || "No phone"}
                        </small>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="staff-button staff-button--primary"
                      onClick={() => choosePatient(result)}
                    >
                      Select
                    </button>
                  </li>
                ))}
              </ul>
            ) : patient ? (
              <div className="receptionist-selected-card">
                <span className="receptionist-avatar">
                  {patient.fullName?.charAt(0) || "P"}
                </span>
                <div>
                  <strong>{patient.fullName}</strong>
                  <span>{patient.email}</span>
                  <span>{patient.phone || "No phone on record"}</span>
                </div>
                <Link
                  className="staff-button staff-button--secondary"
                  to={`/staff/receptionist/patients/${patient.id}`}
                >
                  Profile
                </Link>
              </div>
            ) : loadingPatient ? (
              <ReceptionistLoading label="Loading patient…" />
            ) : (
              <ReceptionistEmpty
                title="No patient selected"
                description="Choose a patient to view communication history and send an approved administrative message."
              />
            )}
          </section>

          {patient && (
            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Compose message</h3>
                  <p className="staff-panel__subtitle">
                    Sending for {patient.fullName}.
                  </p>
                </div>
              </div>

              {success && (
                <InlineNotice tone={success.deliveryStatus === "sent" ? "success" : "warning"}>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  {success.duplicate
                    ? "This message was already sent. The existing record is shown in history."
                    : success.deliveryStatus === "sent"
                      ? "The provider confirmed delivery and the message was recorded."
                      : "The message was recorded but delivery was not confirmed."}
                </InlineNotice>
              )}

              <div className="receptionist-form-grid">
                <label className="receptionist-field">
                  <span>Message type</span>
                  <select
                    value={category}
                    onChange={(event) => {
                      setCategory(event.target.value);
                      setSuccess(null);
                      setSendError("");
                    }}
                  >
                    {templates.map((template) => (
                      <option value={template.category} key={template.category}>
                        {template.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="receptionist-field">
                  <span>Channel</span>
                  <select
                    value={channel}
                    onChange={(event) => {
                      setChannel(event.target.value);
                      setSuccess(null);
                      setSendError("");
                    }}
                  >
                    {availableChannels.map(([key]) => (
                      <option value={key} key={key}>
                        {CHANNEL_LABELS[key] || key}
                      </option>
                    ))}
                  </select>
                </label>

                {requiresAppointment && (
                  <label className="receptionist-field receptionist-field--wide">
                    <span>Related appointment</span>
                    <select
                      value={appointmentId}
                      onChange={(event) => {
                        setAppointmentId(event.target.value);
                        setSuccess(null);
                        setSendError("");
                      }}
                    >
                      <option value="">Select a patient appointment</option>
                      {appointments.map((appointment) => (
                        <option value={appointment.id} key={appointment.id}>
                          {formatAppointmentTime(appointment.scheduledAt, "Asia/Kolkata")}
                          {" · "}
                          {appointment.doctor?.name
                            ? `Dr. ${appointment.doctor.name}`
                            : "Doctor"}
                          {" · "}
                          {appointment.status}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              {requiresAppointment && appointments.length === 0 && (
                <InlineNotice tone="warning">
                  This patient has no appointment to attach to this template.
                  Book an appointment first or choose a general administrative
                  update.
                </InlineNotice>
              )}

              {channel === "email" && !channelOptions.email?.available && (
                <InlineNotice tone="warning">
                  {channelOptions.email?.unavailableReason ||
                    "Email is not configured."}
                </InlineNotice>
              )}

              <div className="receptionist-message-preview">
                <span>Message preview</span>
                <p>{preview}</p>
              </div>

              {selectedTemplate && (
                <p className="receptionist-help-text">
                  Available channels:{" "}
                  {selectedTemplate.channels
                    .map(
                      (key) =>
                        `${CHANNEL_LABELS[key]}${channelOptions[key]?.available ? "" : " (unavailable)"}`
                    )
                    .join(", ")}
                  . SMS is not configured in this clinic.
                </p>
              )}

              {sendError && <InlineNotice tone="error">{sendError}</InlineNotice>}

              <div className="receptionist-actions">
                <button
                  type="button"
                  className="staff-button staff-button--primary"
                  onClick={() => {
                    setConfirming(true);
                    setSendError("");
                    setSuccess(null);
                  }}
                  disabled={!canSend}
                >
                  <Send size={14} aria-hidden="true" />
                  Review and send
                </button>
              </div>
            </section>
          )}
        </div>

        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Communication history</h3>
              <p className="staff-panel__subtitle">
                Administrative delivery records for the selected patient only.
              </p>
            </div>
            {patient && (
              <button
                type="button"
                className="staff-panel__link"
                onClick={() => loadHistory(patient.id)}
                disabled={historyLoading}
              >
                Refresh
              </button>
            )}
          </div>

          {!patient ? (
            <ReceptionistEmpty
              title="No patient selected"
              description="Select a patient to view their administrative communication history."
            />
          ) : historyLoading ? (
            <ReceptionistLoading label="Loading communication history…" />
          ) : historyError ? (
            <ReceptionistError
              title="History unavailable"
              description={historyError}
              onRetry={() => loadHistory(patient.id)}
            />
          ) : history.length === 0 ? (
            <ReceptionistEmpty
              title="No messages yet"
              description="Approved administrative messages sent by reception will appear here."
            />
          ) : (
            <ul className="receptionist-history-list">
              {history.map((item) => {
                const Icon = CHANNEL_ICONS[item.channel] || MessageSquare;
                return (
                  <li key={item.id}>
                    <span className="receptionist-history-list__icon">
                      <Icon size={16} aria-hidden="true" />
                    </span>
                    <div>
                      <div className="receptionist-history-list__head">
                        <strong>{item.subject}</strong>
                        <span
                          className={`receptionist-badge receptionist-badge--delivery-${item.deliveryStatus}`}
                        >
                          {STATUS_LABELS[item.deliveryStatus] || item.deliveryStatus}
                        </span>
                      </div>
                      <p>{item.message}</p>
                      <small>
                        {CHANNEL_LABELS[item.channel] || item.channel} ·{" "}
                        {formatAppointmentTime(item.createdAt, "Asia/Kolkata")}
                        {item.failureReason ? ` · ${item.failureReason}` : ""}
                      </small>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {confirming && patient && (
        <div className="receptionist-modal-backdrop" role="presentation">
          <div
            className="receptionist-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="send-message-title"
          >
            <div className="receptionist-modal__header">
              <div>
                <p className="receptionist-modal__eyebrow">Confirm communication</p>
                <h3 id="send-message-title">Send this message?</h3>
              </div>
              <button
                type="button"
                aria-label="Close send confirmation"
                onClick={() => setConfirming(false)}
                disabled={sending}
              >
                <X size={18} />
              </button>
            </div>

            <dl className="receptionist-detail-grid receptionist-detail-grid--review">
              <div>
                <dt>Patient</dt>
                <dd>{patient.fullName}</dd>
              </div>
              <div>
                <dt>Channel</dt>
                <dd>{CHANNEL_LABELS[channel] || channel}</dd>
              </div>
              <div>
                <dt>Message type</dt>
                <dd>{selectedTemplate?.label}</dd>
              </div>
              <div>
                <dt>Related appointment</dt>
                <dd>
                  {selectedAppointment
                    ? formatAppointmentTime(selectedAppointment.scheduledAt, "Asia/Kolkata")
                    : "None"}
                </dd>
              </div>
            </dl>

            <div className="receptionist-message-preview">
              <span>Message</span>
              <p>{preview}</p>
            </div>

            <p className="receptionist-help-text">
              Delivery is only reported as sent when the configured provider
              confirms it. Failed attempts remain visible in history.
            </p>

            {sendError && <InlineNotice tone="error">{sendError}</InlineNotice>}

            <div className="receptionist-actions">
              <button
                type="button"
                className="staff-button staff-button--secondary"
                onClick={() => setConfirming(false)}
                disabled={sending}
              >
                Cancel
              </button>
              <button
                type="button"
                className="staff-button staff-button--primary"
                onClick={send}
                disabled={sending || !canSend}
              >
                <Send size={14} aria-hidden="true" />
                {sending ? "Sending…" : "Send message"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PatientCommunicationPage;
