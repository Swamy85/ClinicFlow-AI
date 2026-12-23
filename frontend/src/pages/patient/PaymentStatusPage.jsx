import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Clock3, CreditCard, LoaderCircle, RotateCw } from "lucide-react";
import { Link } from "react-router-dom";
import { getPatientPayments, getPatientPaymentStatusSummary } from "../../services/paymentService";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";
import { PatientPortalSidebar } from "./PatientAppointmentsPage";
import BillingNavigation from "./BillingNavigation";
import "./PaymentStatusPage.css";

const statusLabels = {
  successful: "Successful", pending: "Pending", processing: "Processing", failed: "Failed", cancelled: "Cancelled", refunded: "Refunded", partially_refunded: "Partially refunded",
};
const explanations = {
  successful: "Payment confirmation has been recorded by the server.",
  pending: "Your transaction has been recorded but is not yet confirmed.",
  processing: "Your transaction is currently recorded as being processed.",
  failed: "The recorded payment attempt was unsuccessful.",
  cancelled: "The transaction is recorded as cancelled.",
  refunded: "A refund has been recorded for this transaction.",
  partially_refunded: "A partial refund has been recorded for this transaction.",
};
const summaryCards = [
  { key: "successful", label: "Successful", Icon: CheckCircle2, tone: "success" },
  { key: "pending", label: "Pending", Icon: Clock3, tone: "pending" },
  { key: "processing", label: "Processing", Icon: LoaderCircle, tone: "processing" },
  { key: "failed", label: "Failed", Icon: AlertCircle, tone: "failed" },
];
const dateText = (value, options = { dateStyle: "medium", timeStyle: "short" }) => {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not recorded" : new Intl.DateTimeFormat(undefined, options).format(date);
};
const moneyText = (value, currency) => {
  if (!Number.isFinite(value) || !/^[A-Z]{3}$/.test(currency || "")) return "Amount unavailable";
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(value); }
  catch { return `${value.toFixed(2)} ${currency}`; }
};

export default function PaymentStatusPage() {
  const [summary, setSummary] = useState(null);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [lastRefreshedAt, setLastRefreshedAt] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const [summaryResponse, paymentsResponse] = await Promise.all([
          getPatientPaymentStatusSummary({ signal: controller.signal }),
          getPatientPayments({ page: 1, limit: 5, status: "all", signal: controller.signal }),
        ]);
        const freshSummary = summaryResponse?.data?.summary;
        const freshPayments = paymentsResponse?.data?.payments;
        if (!freshSummary?.counts || !Number.isInteger(freshSummary.totalTransactions) || freshSummary.totalTransactions < 0 || Object.keys(statusLabels).some((key) => !Number.isInteger(freshSummary.counts[key]) || freshSummary.counts[key] < 0) || !Array.isArray(freshPayments)) throw new Error("Invalid payment status response");
        setSummary(freshSummary);
        setPayments(freshPayments);
        setLastRefreshedAt(new Date());
      } catch (requestError) {
        if (controller.signal.aborted) return;
        console.error("Unable to load payment status", { status: requestError.response?.status, code: requestError.code });
        setError("We couldn't load the latest recorded payment status. Please try again.");
      } finally {
        if (!controller.signal.aborted) { setLoading(false); setRefreshing(false); }
      }
    };
    load();
    return () => controller.abort();
  }, [retryKey]);

  const refresh = () => {
    if (refreshing) return;
    setRefreshing(true);
    setError("");
    setRetryKey((key) => key + 1);
  };

  const counts = summary?.counts || {};
  const refundCount = (counts.refunded || 0) + (counts.partially_refunded || 0);
  const cards = [...summaryCards, { key: "refunded", label: "Refunds", Icon: RotateCw, tone: "refunded", value: refundCount }];
  const relevantStatuses = Object.keys(statusLabels);

  return <main className="patient-dashboard">
    <PatientPortalSidebar active="Billing" />
    <section className="patient-dashboard__main">
      <header className="patient-dashboard__topbar">
        <div><span className="patient-dashboard__portal-label">PATIENT PORTAL</span><h1>Billing</h1></div>
        <PatientPortalHeaderActions />
      </header>
      <BillingNavigation />
      <div className="patient-dashboard__content payment-status-page">
        <header className="payment-status-page__intro"><div><span className="patient-dashboard__eyebrow">PATIENT BILLING</span><h2>Payment Status</h2><p>Track the latest recorded status of your healthcare payments.</p></div><button type="button" className="payment-status-page__refresh" onClick={refresh} disabled={refreshing} aria-busy={refreshing}><RotateCw size={16} className={refreshing ? "is-spinning" : ""} />{refreshing ? "Refreshing…" : "Refresh Status"}</button></header>
        {lastRefreshedAt && <p className="payment-status-page__freshness" aria-live="polite">Last refreshed {dateText(lastRefreshedAt.toISOString())}</p>}
        {loading && !summary && <div className="payment-status-page__state" role="status"><span className="patient-dashboard__loader" />Loading recorded payment statuses…</div>}
        {!loading && error && <div className="payment-status-page__state is-error" role="alert"><p>{error}</p><button type="button" onClick={refresh} disabled={refreshing}>Try again</button></div>}
        {summary && !error && <>
          <div className="payment-status-page__cards" aria-label="Recorded payment counts">{cards.map(({ key, label, Icon, tone, value }) => <article key={key} className={`payment-status-page__card payment-status-page__card--${tone}`}><span><Icon size={19} /></span><div><p>{label}</p><strong>{value ?? counts[key] ?? 0}</strong><small>{(value ?? counts[key] ?? 0) === 1 ? "transaction" : "transactions"}</small></div></article>)}</div>
          <section className="payment-status-page__activity"><header><div><span className="payment-status-page__eyebrow">LATEST ACTIVITY</span><h3>Recent payment transactions</h3></div><Link to="/patient/billing/payments">View Payment History <span aria-hidden="true">→</span></Link></header>
            {payments.length === 0 ? <div className="payment-status-page__empty"><span><CreditCard size={21} /></span><p>No payment transactions have been recorded yet.</p></div> : <div className="payment-status-page__list">{payments.map((payment) => <article className="payment-status-page__row" key={payment.id}>
              <div className="payment-status-page__row-main"><span className="payment-status-page__transaction">{payment.transactionReference}</span><span>{dateText(payment.transactionDate)}{payment.paymentMethod ? ` · ${payment.paymentMethod}` : ""}</span>{payment.invoice && <Link to={`/patient/billing/invoices/${encodeURIComponent(payment.invoice.id)}`}>{payment.invoice.invoiceNumber} <small>Invoice status: {payment.invoice.status}</small></Link>}</div>
              <strong className="payment-status-page__amount">{moneyText(payment.amount, payment.currency)}</strong>
              <span className={`payment-status-page__status payment-status-page__status--${payment.status}`}>{statusLabels[payment.status] || payment.status}</span>
              <Link className="payment-status-page__details" to={`/patient/billing/payments/${encodeURIComponent(payment.id)}`} aria-label={`View transaction ${payment.transactionReference}`}>Details <span aria-hidden="true">→</span></Link>
            </article>)}</div>}
          </section>
          <section className="payment-status-page__explanations"><span className="payment-status-page__eyebrow">STATUS GUIDE</span><h3>What payment statuses mean</h3><div>{relevantStatuses.map((status) => <article key={status}><strong className={`payment-status-page__status payment-status-page__status--${status}`}>{statusLabels[status]}</strong><p>{explanations[status]}</p></article>)}</div></section>
          <p className="payment-status-page__note">This page reflects payment records stored by the clinic. Refresh retrieves the latest server-recorded information; it does not independently verify with a payment provider. Invoice status is shown separately and does not determine payment status.</p>
        </>}
      </div>
    </section>
  </main>;
}
