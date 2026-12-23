
import {
  LayoutDashboard,
  CalendarClock,
  Database,
  ShieldCheck,
  BrainCircuit,
  BellRing,
  ArrowUpRight,
  CheckCircle2,
} from "lucide-react";

import "./Features.css";

const features = [
  {
    icon: LayoutDashboard,
    title: "Role-Based Portals",
    description:
      "Dedicated workspaces for patients, doctors, clinic staff and administrators.",
  },
  {
    icon: CalendarClock,
    title: "Smart Scheduling",
    description:
      "Organize doctor availability, appointment bookings and daily clinic schedules.",
  },
  {
    icon: Database,
    title: "Centralized Records",
    description:
      "Keep authorized patient information, consultations and reports organized.",
  },
  {
    icon: ShieldCheck,
    title: "Secure Access",
    description:
      "Use role-based permissions and protected access to sensitive clinic information.",
  },
  {
    icon: BrainCircuit,
    title: "AI-Assisted Workflows",
    description:
      "Use AI-assisted tools for clinic information and clinician-reviewed documentation.",
  },
  {
    icon: BellRing,
    title: "Smart Notifications",
    description:
      "Keep users informed about appointments and relevant workflow updates.",
  },
];

const benefits = [
  "Connected patient and clinic workflows",
  "Dedicated dashboards for different roles",
  "Organized appointment management",
  "AI assistance with human oversight",
];

function Features() {
  return (
    <section className="features-section" id="features">
      <div className="container">

        {/* Section heading */}
        <div className="features-heading" data-reveal="up">
          <span className="features-eyebrow">
            PLATFORM CAPABILITIES
          </span>

          <h2>
            Technology that works
            <span> around healthcare.</span>
          </h2>

          <p>
            Bring essential clinic operations together with
            intelligent tools and connected workflows.
          </p>
        </div>

        {/* Main feature layout */}
        <div className="features-layout">

          {/* Left feature cards */}
          <div className="features-grid">
            {features.map((feature, index) => {
              const Icon = feature.icon;

              return (
                <article
                  className="feature-card"
                  key={feature.title}
                  data-reveal="up"
                  data-reveal-delay={String((index % 4) + 1)}
                >
                  <div className="feature-card-top">
                    <div className="feature-icon">
                      <Icon size={24} strokeWidth={1.8} aria-hidden="true" />
                    </div>

                    <span aria-hidden="true">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </div>

                  <h3>{feature.title}</h3>

                  <p>{feature.description}</p>

                </article>
              );
            })}
          </div>

          {/* Right benefits panel */}
          <aside className="features-benefits" data-reveal="right">
            <div className="benefits-copy">
              <span className="benefits-eyebrow">
                WHY CLINICFLOW AI?
              </span>

              <h3>
                A connected approach
                to clinic management.
              </h3>

              <p className="benefits-description">
                Simplify everyday clinic workflows through
                one integrated digital platform.
              </p>
            </div>

            <div className="benefits-list">
              {benefits.map((benefit) => (
                <div className="benefit-item" key={benefit}>
                  <CheckCircle2 size={19} aria-hidden="true" />
                  <span>{benefit}</span>
                </div>
              ))}
            </div>

            <a href="#contact" className="benefits-link">
              Explore the platform
              <ArrowUpRight size={18} aria-hidden="true" />
            </a>

            <div className="benefits-decoration" aria-hidden="true"></div>
          </aside>

        </div>
      </div>
    </section>
  );
}

export default Features;
