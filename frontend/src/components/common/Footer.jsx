import { ArrowUpRight, HeartPulse } from "lucide-react";
import { Link } from "react-router-dom";

import Logo from "./Logo";
import "./Footer.css";

const quickLinks = [
  { label: "Home", to: "/" },
  { label: "About Us", to: "/about" },
  { label: "Services", to: "/services" },
  { label: "Specialties", to: "/specialties" },
  { label: "Doctors", to: "/doctors" },
  { label: "Contact", to: "/contact" },
];

const platformLinks = [
  { label: "Platform Features", to: "/#features" },
  { label: "How It Works", to: "/#how-it-works" },
  { label: "Medical Specialties", to: "/specialties" },
  { label: "Frequently Asked Questions", to: "/faq" },
];

const legalLinks = [
  { label: "Privacy Policy", to: "/privacy-policy" },
  { label: "Terms & Conditions", to: "/terms" },
];

const currentYear = new Date().getFullYear();

function FooterLinkList({ title, label, links }) {
  return (
    <nav className="footer-column" aria-label={label}>
      <h2>{title}</h2>
      <ul>
        {links.map((link) => (
          <li key={link.label}>
            <Link to={link.to}>{link.label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-main">
          <div className="footer-brand-column">
            <Logo size="medium" variant="light" showTagline />

            <p className="footer-description">
              Connecting patients, doctors and clinic teams
              through intelligent healthcare management
              and organized digital workflows.
            </p>
          </div>

          <FooterLinkList
            title="Explore"
            label="Explore the website"
            links={quickLinks}
          />

          <FooterLinkList
            title="Platform"
            label="Platform information"
            links={platformLinks}
          />

          <FooterLinkList
            title="Legal"
            label="Legal information"
            links={legalLinks}
          />
        </div>

        <div className="footer-cta">
          <div className="footer-cta-message">
            <HeartPulse size={24} aria-hidden="true" />
            <div>
              <h2>Healthcare, connected and simplified.</h2>
              <p>Explore the ClinicFlow AI experience.</p>
            </div>
          </div>

          <Link to="/contact">
            Get in Touch
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        </div>

        <div className="footer-bottom">
          <p>© {currentYear} ClinicFlow AI. All rights reserved.</p>
          <p className="footer-bottom-tagline">Healthcare, connected.</p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
