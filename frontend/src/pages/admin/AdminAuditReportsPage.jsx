import { useEffect, useState } from "react";
import { getAdminAuditReport } from "../../services/adminAuditService";
import useAuth from "../../hooks/useAuth";
import { ADMIN_PERMISSIONS } from "./adminUserUtils";

const TOPICS = [
  ["activity", "User activity", ADMIN_PERMISSIONS.ACTIVITY_VIEW, "audit/activity"],
  ["clinical", "Clinical access", "admin:clinical-audit:view", "audit/clinical"],
  ["appointments", "Appointments", "admin:appointment-reports:view", "reports/appointments"],
  ["staff", "Staff activity", "admin:staff-activity:view", "audit/staff"],
  ["configuration", "Configuration history", "admin:configuration-history:view", "audit/configuration"],
];
const today = new Date().toISOString().slice(0, 10);
const monthAgo = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);

export default function AdminAuditReportsPage() {
  const { user } = useAuth();
  const permissions = user?.adminPermissions || [];
  const allowed = TOPICS.filter((topic) => permissions.includes(topic[2]));
  const [topic, setTopic] = useState(allowed[0]?.[0] || "");
  const [from, setFrom] = useState(monthAgo);
  const [to, setTo] = useState(today);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [status, setStatus] = useState("loading");
  const selected = allowed.find((item) => item[0] === topic);

  useEffect(() => {
    if (!selected) return;
    let active = true;
    getAdminAuditReport(selected[3], selected[0] === "appointments"
      ? { from, to }
      : { from, to, q: q || undefined, page, limit: 20 })
      .then((result) => { if (active) { setData(result); setStatus("ready"); } })
      .catch(() => { if (active) setStatus("error"); });
    return () => { active = false; };
  }, [selected, from, to, q, page]);

  if (!allowed.length) return <section className="admin-users-page"><h2>Audit and reports</h2><p>Your administrator account has no audit or report viewing permissions.</p></section>;
  return <section className="admin-users-page">
    <header className="admin-users-page__header"><div><p className="admin-users-eyebrow">ADMINISTRATION</p><h2>Audit and reports</h2><p>Read only records and aggregates for the selected period.</p></div></header>
    <div className="admin-audit-controls">
      <label>Report topic<select value={topic} onChange={(e) => { setTopic(e.target.value); setPage(1); }} aria-label="Report topic">{allowed.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <label>From<input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
      <label>To<input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
      <label>Search<input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Action or reference" /></label>
    </div>
    {status === "loading" && <p role="status">Loading report…</p>}
    {status === "error" && <div role="alert"><p>Report could not be loaded.</p><button onClick={() => setPage((x) => x)}>Retry</button></div>}
    {status === "ready" && (data?.activities ? <>
      {data.historicalCoverage && <p>{data.historicalCoverage}</p>}
      <p>{data.pagination.total} recorded events {data.range?.timezone ? `· ${data.range.timezone}` : ""}</p>
      <div className="admin-audit-table-wrap"><table className="admin-audit-table"><thead><tr><th>Actor</th><th>Role / designation</th><th>Category</th><th>Action / changed settings</th><th>Outcome</th><th>Reference</th><th>Timestamp</th></tr></thead><tbody>{data.activities.map((event) => <tr key={event.id}><td>{event.actor?.fullName || "Unavailable"}</td><td>{[event.actor?.role, event.actor?.designation].filter(Boolean).join(" · ") || "—"}</td><td>{event.category}</td><td title={event.description}>{event.action}{event.changes?.map((change) => <small key={change.field} style={{ display: "block" }}>{change.field}: {change.previousValue} → {change.newValue}</small>)}</td><td>{event.outcome || "—"}</td><td>{event.reference ? `${event.reference.type} · ${event.reference.id}` : "—"}</td><td>{event.createdAt ? new Date(event.createdAt).toLocaleString() : "—"}</td></tr>)}</tbody></table></div>
      {!data.activities.length && <p>No recorded events in this range.</p>}
      <nav aria-label="Audit pages"><button disabled={page <= 1} onClick={() => setPage((x) => x - 1)}>Previous</button> Page {data.pagination.page} of {Math.max(1, data.pagination.pages)} <button disabled={page >= data.pagination.pages} onClick={() => setPage((x) => x + 1)}>Next</button></nav>
    </> : <>
      <p>{data.total} appointments scheduled in this range · {data.range?.timezone}</p>
      <h3>Status breakdown</h3><ul>{data.statusBreakdown.map((x) => <li key={x.status}>{x.status.replaceAll("_", " ")}: {x.count}</li>)}</ul>
      <h3>Daily trend</h3><div className="admin-audit-trend">{data.daily.map((x) => <span key={x.date}><b>{x.count}</b><small>{x.date}</small></span>)}</div>
      <h3>By doctor</h3><ul>{data.byDoctor.map((x) => <li key={x.doctorId}>{x.doctor}: {x.count}</li>)}</ul>
    </>)}
    <style>{`.admin-audit-controls{display:flex;flex-wrap:wrap;gap:12px;margin:20px 0}.admin-audit-controls label{display:grid;gap:5px;font-size:13px}.admin-audit-controls input,.admin-audit-controls select{padding:9px;border:1px solid #cbd5e1;border-radius:8px}.admin-audit-table-wrap{overflow:auto}.admin-audit-table{width:100%;border-collapse:collapse;background:white}.admin-audit-table th,.admin-audit-table td{text-align:left;padding:11px;border-bottom:1px solid #e2e8f0;font-size:13px}.admin-audit-trend{display:flex;gap:8px;overflow:auto}.admin-audit-trend span{padding:10px;background:#d1fae5;border-radius:8px;display:grid;min-width:80px}.admin-audit-trend small{font-size:10px}`}</style>
  </section>;
}
