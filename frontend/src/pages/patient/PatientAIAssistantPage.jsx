import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Copy,
  HeartPulse,
  Mic,
  Pill,
  Send,
  ShieldCheck,
  Stethoscope,
  Trash2,
  ClipboardList,
  Camera,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import useAuth from "../../hooks/useAuth";
import api from "../../services/api";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";
import { PatientPortalSidebar } from "./PatientAppointmentsPage";
import "./PatientAIAssistantPage.css";

const QUICK_ACTIONS = [
  "When is my next appointment?",
  "Can you explain my latest report?",
  "Show my prescription instructions.",
  "Do I have any outstanding invoices?",
  "How can I reschedule an appointment?",
  "Where can I find my medical records?",
];

const DEFAULT_CHAT_TIMEOUT_MS = 90_000;
const configuredChatTimeout = Number(import.meta.env.VITE_AI_CHAT_TIMEOUT_MS);
const CHAT_TIMEOUT_MS =
  Number.isFinite(configuredChatTimeout) && configuredChatTimeout > 0
    ? configuredChatTimeout
    : DEFAULT_CHAT_TIMEOUT_MS;

const getServerMessage = (requestError) => {
  const message = requestError?.response?.data?.message;
  return typeof message === "string" && message.trim() ? message.trim() : null;
};

const getRequestErrorMessage = (requestError) => {
  const statusCode = requestError?.response?.status;

  if (statusCode === 400 || statusCode === 422) {
    return "Please enter a valid message and try again.";
  }
  if (statusCode === 401) {
    return "Your session has expired. Please sign in again.";
  }
  if (statusCode === 403) {
    return "You do not have access to use this assistant.";
  }
  if (statusCode === 409) {
    return "You have reached the conversation limit. Clear an old conversation and try again.";
  }
  if (statusCode === 429) {
    return "Too many messages were sent. Please wait a moment and try again.";
  }
  if (statusCode === 502) {
    return "The assistant returned an invalid response. Please try again.";
  }
  if (statusCode === 503) {
    return (
      getServerMessage(requestError) ||
      "The AI assistant is temporarily unavailable. Please try again later."
    );
  }
  if (statusCode === 504) {
    return (
      getServerMessage(requestError) ||
      "The assistant took too long to respond. Please try again."
    );
  }
  if (
    requestError?.code === "ECONNABORTED" ||
    /timeout/i.test(requestError?.message || "")
  ) {
    return "The request timed out. Your message was not sent. Please try again.";
  }
  return "Could not reach the assistant. Check your connection and try again.";
};

const formatDate = (value, options) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat(undefined, options).format(date);
};

const escapeHtml = (text) => {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
};

const messageId = (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 11)}`;

export default function PatientAIAssistantPage() {
  const { user } = useAuth();
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const sendingRef = useRef(false);

  const [conversationId, setConversationId] = useState(null);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([]);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState(null);
  const [statusChecked, setStatusChecked] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);

  useEffect(() => {
    if (!overviewOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setOverviewOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [overviewOpen]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();
    api
      .get("/patient/ai/status", { signal: controller.signal })
      .then((response) => {
        if (!isMounted) return;
        setStatus(response.data?.data || null);
      })
      .catch(() => {
        if (!isMounted) return;
        setStatus({ available: false });
      })
      .finally(() => {
        if (isMounted) setStatusChecked(true);
      });
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, []);

  const clearConversation = useCallback(() => {
    if (sendingRef.current) return;
    setConversationId(null);
    setMessages([]);
    setDraft("");
    if (inputRef.current) inputRef.current.focus();
  }, []);

  const submit = async (value = draft) => {
    const text = value.trim();
    if (!text || sendingRef.current) return;

    const userMessage = {
      id: messageId("user"),
      sender: "patient",
      text,
      createdAt: new Date().toISOString(),
    };

    sendingRef.current = true;
    setSending(true);
    setMessages((items) => [
      ...items.filter((message) => message.sender !== "system"),
      userMessage,
    ]);
    setDraft("");

    try {
      const response = await api.post(
        "/patient/ai/chat",
        {
          message: text,
          ...(conversationId ? { conversationId } : {}),
        },
        { timeout: CHAT_TIMEOUT_MS }
      );

      const data = response.data?.data || {};
      const assistantMessage = {
        id: messageId("assistant"),
        sender: "assistant",
        text: data.reply || "I'm sorry, I couldn't generate a response. Please try again.",
        createdAt: new Date().toISOString(),
        grounded: Boolean(data.grounded),
        sources: data.sources || [],
      };

      setMessages((items) => [...items, assistantMessage]);
      if (data.conversationId) {
        setConversationId(data.conversationId);
      }
    } catch (requestError) {
      const message = getRequestErrorMessage(requestError);

      // The optimistic bubble is removed so a retry cannot duplicate a message
      // that was never successfully delivered. The text is restored for retry.
      setMessages((items) => [
        ...items.filter((item) => item.id !== userMessage.id),
        {
          id: messageId("system"),
          sender: "system",
          text: message,
          retryText: text,
          createdAt: new Date().toISOString(),
        },
      ]);
      setDraft(text);
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const handleSend = (event) => {
    event.preventDefault();
    submit();
  };

  const copyResponse = (text) => {
    navigator.clipboard.writeText(text);
  };

  const deleteCurrentConversation = async () => {
    if (!conversationId || sendingRef.current) return;
    if (!window.confirm("Clear this conversation?")) return;
    try {
      await api.delete(
        `/patient/ai/conversations/${encodeURIComponent(conversationId)}`
      );
    } catch (requestError) {
      console.error("Unable to delete conversation", requestError);
    }
    clearConversation();
  };

  const aiDisabled = statusChecked && status && status.enabled === false;
  const aiUnavailable = statusChecked && status && status.available === false;

  return (
    <main className="patient-ai-page">
      <PatientPortalSidebar active="Patient AI Assistant" className="patient-ai-sidebar" />
      <div className="patient-ai-main">
        <header className="patient-ai-topbar">
          <Link to="/patient/dashboard" className="patient-ai-brand" aria-label="ClinicFlow patient portal home">
            <span className="patient-ai-brand__mark"><Activity size={22} /></span>
            <span>
              <strong>ClinicFlow</strong>
              <small>AI Health Assistant</small>
              <em><CheckCircle2 size={12} /> Your private patient portal</em>
            </span>
          </Link>
          <div className="patient-ai-emergency">
            <AlertTriangle size={15} />
            <span>For medical emergencies, contact your local emergency services.</span>
          </div>
          <div className="patient-ai-user">
            <span className="patient-ai-user__avatar"><Stethoscope size={18} /></span>
            <span>
              <strong>{user?.fullName || "Patient"}</strong>
              <small>
                {statusChecked && status
                  ? status.enabled === false
                    ? "Assistant disabled"
                    : status.available
                      ? "Assistant ready"
                      : "Assistant unavailable"
                  : "Checking assistant…"}
              </small>
            </span>
          </div>
          <PatientPortalHeaderActions />
        </header>

        <div className="patient-ai-layout">
          <section className="patient-ai-chat" aria-label="ClinicFlow assistant conversation">
            <div className="patient-ai-conversation">
              {statusChecked && !status && (
                <div className="patient-ai-message patient-ai-message--system">
                  <div><small>ClinicFlow assistant</small><p>Connecting to your care assistant…</p></div>
                </div>
              )}
              {!statusChecked ? null : (
                <>
                  <div className="patient-ai-message patient-ai-message--assistant">
                    <span className="patient-ai-bot-mark"><Activity size={17} /></span>
                    <div>
                      <small>ClinicFlow assistant</small>
                      <p>
                        Good {new Date().getHours() < 12 ? "morning" : "afternoon"}, {firstNameFromUser(user)}.
                        I can help you find appointments, prescriptions, reports, invoices, and other information in your patient portal.
                        {" "}
                        {aiDisabled
                          ? "The assistant is currently disabled. You can still use the patient portal directly."
                          : aiUnavailable
                            ? "The assistant is currently unavailable. You can still use the patient portal directly."
                            : ""}
                      </p>
                    </div>
                  </div>
                  <div className="patient-ai-quick-actions" aria-label="Suggested questions">
                    {QUICK_ACTIONS.map((action) => (
                      <button
                        key={action}
                        type="button"
                        onClick={() => submit(action)}
                        disabled={sending || aiDisabled}
                      >
                        {action}
                      </button>
                    ))}
                  </div>
                  {messages.map((message) => (
                    <div
                      key={message.id}
                      className={`patient-ai-message patient-ai-message--${message.sender}${
                        message.sender === "system" ? " patient-ai-message--system" : ""
                      }${
                        message.sender === "assistant" && message.grounded ? " patient-ai-message--grounded" : ""
                      }`}
                    >
                      {message.sender === "assistant" && (
                        <>
                          <span className="patient-ai-bot-mark"><Activity size={17} /></span>
                          <div>
                            <small>ClinicFlow assistant</small>
                            <p
                              dangerouslySetInnerHTML={{ __html: escapeHtml(message.text) }}
                            />
                            {message.grounded && (
                              <span className="patient-ai-grounded">
                                <ShieldCheck size={11} /> Based on your records
                              </span>
                            )}
                            <button
                              type="button"
                              className="patient-ai-copy"
                              aria-label="Copy response"
                              title="Copy response"
                              onClick={() => copyResponse(message.text)}
                              disabled={sending}
                            >
                              <Copy size={13} />
                            </button>
                          </div>
                        </>
                      )}
                      {message.sender === "patient" && (
                        <div>
                          <p dangerouslySetInnerHTML={{ __html: escapeHtml(message.text) }} />
                        </div>
                      )}
                      {message.sender === "system" && (
                        <div role="alert">
                          <small>ClinicFlow assistant</small>
                          <p className="patient-ai-error-text">{message.text}</p>
                          {message.retryText && (
                            <button
                              type="button"
                              className="patient-ai-retry"
                              onClick={() => submit(message.retryText)}
                              disabled={sending || aiDisabled}
                            >
                              Retry message
                            </button>
                          )}
                        </div>
                      )}
                      <small className="patient-ai-message-time">{formatDate(message.createdAt, { hour: "numeric", minute: "2-digit" })}</small>
                    </div>
                  ))}
                  {sending && (
                    <div className="patient-ai-message patient-ai-message--assistant" role="status">
                      <span className="patient-ai-bot-mark"><Activity size={17} /></span>
                      <div>
                        <small>ClinicFlow assistant</small>
                        <p>One moment…</p>
                      </div>
                    </div>
                  )}
                  <div ref={endRef} />
                </>
              )}
            </div>
            {conversationId && (
              <div className="patient-ai-conversation-actions">
                <button
                  type="button"
                  onClick={clearConversation}
                  className="patient-ai-btn patient-ai-btn--outline"
                  disabled={sending}
                >
                  New conversation
                </button>
                <button
                  type="button"
                  onClick={deleteCurrentConversation}
                  className="patient-ai-btn patient-ai-btn--danger"
                  disabled={sending}
                >
                  <Trash2 size={16} /> Clear conversation
                </button>
              </div>
            )}
            <form className="patient-ai-composer" onSubmit={handleSend}>
              <label className="sr-only" htmlFor="patient-ai-input">Message the ClinicFlow assistant</label>
              <input
                id="patient-ai-input"
                ref={inputRef}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Ask how to find an appointment, prescription, or record…"
                maxLength={2000}
                disabled={sending || aiDisabled}
              />
              <button
                type="button"
                aria-label="Voice input is unavailable"
                title="Voice input unavailable"
                disabled
              >
                <Mic size={18} />
              </button>
              <button
                type="button"
                aria-label="Photo input is unavailable"
                title="Photo input unavailable"
                disabled
              >
                <Camera size={18} />
              </button>
              <button
                className="patient-ai-send"
                type="submit"
                aria-label="Send message"
                disabled={!draft.trim() || sending || aiDisabled}
              >
                <Send size={16} />
              </button>
            </form>
            <p className="patient-ai-privacy">
              <ShieldCheck size={12} />
              Your account information stays within your authenticated ClinicFlow session. This assistant does not provide medical advice.
            </p>
          </section>

          <button
            type="button"
            className={`patient-ai-overview-scrim${overviewOpen ? " is-open" : ""}`}
            aria-label="Close health overview"
            tabIndex={overviewOpen ? 0 : -1}
            onClick={() => setOverviewOpen(false)}
          />

          <aside
            id="patient-ai-overview-panel"
            className={`patient-ai-overview${overviewOpen ? " is-open" : ""}`}
            aria-label="Your health overview"
          >
            <div className="patient-ai-overview-heading">
              <h2>My Health Overview</h2>
              <button
                type="button"
                className="patient-ai-overview-close"
                aria-label="Close health overview"
                onClick={() => setOverviewOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <section className="patient-ai-card">
              <h3><HeartPulse size={16} /> Health records</h3>
              <p>View the health information and visit records available in your account.</p>
              <Link to="/patient/medical-records/allergies">Open medical records <ArrowRight size={14} /></Link>
            </section>
            <section className="patient-ai-card">
              <h3><Pill size={16} /> Prescriptions</h3>
              <p>Review prescriptions that have been added to your patient portal.</p>
              <Link to="/patient/reports/prescriptions">View prescriptions <ArrowRight size={14} /></Link>
            </section>
            <section className="patient-ai-card patient-ai-card--appointments">
              <h3><CalendarDays size={16} /> Care Team &amp; Appointments</h3>
              <p>Manage your upcoming and past appointments.</p>
              <Link className="patient-ai-confirm" to="/patient/appointments">View appointments <ArrowRight size={14} /></Link>
            </section>
            <p className="patient-ai-integration-note">
              <ClipboardList size={14} /> Health readings and medication details appear here when available in your ClinicFlow records.
            </p>
          </aside>

          <button
            type="button"
            className="patient-ai-overview-fab"
            aria-label={overviewOpen ? "Close health overview" : "Open health overview"}
            aria-expanded={overviewOpen}
            aria-controls="patient-ai-overview-panel"
            onClick={() => setOverviewOpen((open) => !open)}
          >
            {overviewOpen ? <X size={22} /> : <HeartPulse size={22} />}
          </button>
        </div>
        <footer className="patient-ai-footer">
          Assistant messaging is informational only and does not replace a clinician. For medical emergencies, contact your local emergency services.
        </footer>
      </div>
    </main>
  );
}

const firstNameFromUser = (user) => {
  return user?.fullName?.trim().split(/\s+/)[0] || "there";
};
