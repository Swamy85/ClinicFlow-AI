
import {
  CalendarDays,
  ClipboardList,
  Stethoscope,
  FlaskConical,
  CreditCard,
  BrainCircuit,
  ArrowUpRight,
  Sparkles,
} from "lucide-react";
import { Link } from "react-router-dom";

import "./Services.css";

const services = [
  {
    icon: CalendarDays,
    title: "Appointment Management",
    description:
      "Discover doctors, check availability and manage appointment bookings through one convenient platform.",
    number: "01",
  },
  {
    icon: ClipboardList,
    title: "Patient Records",
    description:
      "Keep patient profiles, medical history and authorized healthcare records organized.",
    number: "02",
  },
  {
    icon: Stethoscope,
    title: "Doctor Consultations",
    description:
      "Help doctors manage schedules, consultations, clinical notes and patient workflows.",
    number: "03",
  },
  {
    icon: FlaskConical,
    title: "Laboratory Management",
    description:
      "Coordinate laboratory orders, sample collection, report uploads and result tracking.",
    number: "04",
  },
  {
    icon: CreditCard,
    title: "Billing Management",
    description:
      "Manage invoices, payment records, receipts and billing activities in one place.",
    number: "05",
  },
  {
    icon: BrainCircuit,
    title: "AI Healthcare Assistant",
    description:
      "Explore AI-assisted clinic information and administrative support with appropriate human oversight.",
    number: "06",
  },
];

function Services() {
  return (
    <section className="services-section" id="services">
      <div className="container">

        {/* Section heading */}
        <div className="services-heading" data-reveal="up">

          <span className="services-eyebrow">
            <Sparkles size={15} />
            WHAT WE OFFER
          </span>

          <h2>
            Everything your clinic needs,
            <span> intelligently connected.</span>
          </h2>

          <p>
            Connect essential healthcare workflows with an
            integrated clinic management experience designed
            to simplify everyday operations.
          </p>

        </div>

        {/* Services grid */}
        <div className="services-grid">

          {services.map((service, index) => {
            const Icon = service.icon;

            return (
              <article
                className="service-card"
                key={service.number}
                data-reveal="up"
                data-reveal-delay={String((index % 3) + 1)}
              >

                <div className="service-card-top">

                  <div className="service-icon">
                    <Icon size={25} strokeWidth={1.8} />
                  </div>

                  <span className="service-number">
                    {service.number}
                  </span>

                </div>

                <h3>{service.title}</h3>

                <p>{service.description}</p>

                <Link
                  to="/services"
                  className="service-link"
                  aria-label={`Learn more about ${service.title}`}
                >
                  <span>Learn more</span>
                  <ArrowUpRight size={17} />
                </Link>

                <div className="service-card-accent" />

              </article>
            );
          })}

        </div>

        {/* Bottom CTA */}
        <div className="services-bottom" data-reveal="up">

          <div className="services-bottom-content">
            <div className="services-bottom-icon">
              <Sparkles size={21} />
            </div>

            <div>
              <h3>One platform. Connected healthcare.</h3>
              <p>
                Bring your clinic's everyday workflows together
                with ClinicFlow AI.
              </p>
            </div>
          </div>

          <a href="#contact" className="services-bottom-link">
            Explore ClinicFlow AI
            <ArrowUpRight size={18} />
          </a>

        </div>

      </div>
    </section>
  );
}

export default Services;
