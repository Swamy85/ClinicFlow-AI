import { NavLink } from "react-router-dom";
import { ReceiptText, Clock3, CircleDollarSign } from "lucide-react";
import "./MedicalRecordsNavigation.css";

const sections = [
  { label: "Invoices", path: "/patient/billing/invoices", Icon: ReceiptText },
  { label: "Payment History", path: "/patient/billing/payments", Icon: Clock3 },
  { label: "Payment Status", path: "/patient/billing/payment-status", Icon: CircleDollarSign },
];

export default function BillingNavigation() {
  return <nav className="medical-records-navigation billing-navigation" aria-label="Billing sections">
    {sections.map(({ label, path, Icon }) => path ? (
      <NavLink key={label} to={path} className={({ isActive }) => `medical-records-navigation__item${isActive ? " is-active" : ""}`}>
        <Icon size={17} aria-hidden="true" /><span>{label}</span>
      </NavLink>
    ) : (
      <span key={label} className="medical-records-navigation__item is-coming-soon" aria-disabled="true" title={`${label} coming soon`}>
        <Icon size={17} aria-hidden="true" /><span>{label}</span><small>Coming soon</small>
      </span>
    ))}
  </nav>;
}
