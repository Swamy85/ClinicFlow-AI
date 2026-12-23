import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  FlaskConical,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";

import { getLabDashboard } from "../../../services/labService";
import {
  LabEmpty,
  LabError,
  LabHeader,
  LabLoading,
  OrderStatusBadge,
  PriorityBadge,
} from "./LabComponents";
import {
  formatDateTime,
  personName,
  doctorName,
} from "./labUtils";
import "../StaffPages.css";
import "./LabPages.css";

function LabDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    getLabDashboard()
      .then((result) => {
        if (isCurrent) setData(result);
      })
      .catch(() => {
        if (isCurrent) setError(true);
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [retryKey]);

  const retry = () => {
    setLoading(true);
    setError(false);
    setRetryKey((value) => value + 1);
  };

  const stats = data?.stats;

  return (
    <div className="staff-page">
      <LabHeader
        eyebrow="Laboratory overview"
        title="Laboratory workspace"
        subtitle={`${data?.date || "Today"} - pending orders, sample collection, processing and verification at a glance.`}
      >
        <Link className="staff-button staff-button--primary" to="/staff/lab/orders">
          <FlaskConical size={14} aria-hidden="true" />
          Open lab orders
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
      </LabHeader>

      {loading ? (
        <LabLoading label="Loading the laboratory overview..." />
      ) : error ? (
        <LabError
          title="We could not load the laboratory overview"
          onRetry={retry}
        />
      ) : (
        <>
          <div className="staff-grid staff-grid--stats lab-stats">
            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--amber">
                <ClipboardList size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Pending orders</p>
              <p className="staff-stat__value">{stats?.pendingOrders ?? 0}</p>
              <p className="staff-stat__hint">Orders awaiting laboratory work</p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--blue">
                <FlaskConical size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Awaiting collection</p>
              <p className="staff-stat__value">
                {stats?.awaitingCollection ?? 0}
              </p>
              <p className="staff-stat__hint">Ordered tests without a sample</p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--green">
                <CheckCircle2 size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Received samples</p>
              <p className="staff-stat__value">{stats?.receivedSamples ?? 0}</p>
              <p className="staff-stat__hint">Samples ready to begin processing</p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon">
                <FlaskConical size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">In processing</p>
              <p className="staff-stat__value">
                {stats?.processingSamples ?? 0}
              </p>
              <p className="staff-stat__hint">Samples currently being tested</p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--blue">
                <ShieldCheck size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Awaiting verification</p>
              <p className="staff-stat__value">
                {stats?.awaitingVerification ?? 0}
              </p>
              <p className="staff-stat__hint">Submitted results needing review</p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--rose">
                <TriangleAlert size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Rejected / recollection</p>
              <p className="staff-stat__value">{stats?.rejectedSamples ?? 0}</p>
              <p className="staff-stat__hint">Samples requiring follow-up</p>
            </article>
          </div>

          <div className="staff-grid staff-grid--two">
            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Recent orders</h3>
                  <p className="staff-panel__subtitle">
                    Latest orders moving through the laboratory.
                  </p>
                </div>
                <Link className="staff-panel__link" to="/staff/lab/orders">
                  All orders
                  <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </div>

              {data?.recentOrders?.length ? (
                <ul className="lab-order-mini-list">
                  {data.recentOrders.map((order) => (
                    <li key={order.id}>
                      <Link to={`/staff/lab/orders/${order.id}`}>
                        <div className="lab-order-mini-list__main">
                          <strong>{order.orderNumber}</strong>
                          <span>
                            {personName(order.patient)} -{" "}
                            {doctorName(order.doctor)}
                          </span>
                        </div>
                        <div className="lab-order-mini-list__meta">
                          <PriorityBadge priority={order.priority} />
                          <OrderStatusBadge status={order.status} />
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <LabEmpty
                  title="No laboratory orders"
                  description="Orders created by doctors will appear here for collection and processing."
                />
              )}
            </section>

            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Recent activity</h3>
                  <p className="staff-panel__subtitle">
                    Your latest laboratory actions.
                  </p>
                </div>
                <Link className="staff-panel__link" to="/staff/activity">
                  History
                  <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </div>

              {data?.recentActivity?.length ? (
                <ul className="staff-list">
                  {data.recentActivity.map((activity) => (
                    <li className="staff-list__item" key={activity.id}>
                      <span className="staff-list__icon">
                        <FlaskConical size={16} aria-hidden="true" />
                      </span>
                      <div className="staff-list__main">
                        <p className="staff-list__title">
                          {activity.description}
                        </p>
                        <p className="staff-list__meta">
                          {formatDateTime(activity.createdAt)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <LabEmpty
                  title="No activity yet"
                  description="Sample collection, processing, results and report uploads will be recorded here."
                />
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

export default LabDashboardPage;
