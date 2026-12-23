
import {
  Users,
  CalendarDays,
  Stethoscope,
  ClipboardList,
  FlaskConical,
  Receipt,
  Pill,
  BrainCircuit,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { Link } from "react-router-dom";

import "./ServicesPage.css";
import SEO from "../../components/common/SEO";

const services = [
  {
    icon: <Users />,
    number: "01",
    title: "Patient Management",
    description:
      "Maintain organized patient profiles and authorized medical information in one connected system.",
    features: [
      "Patient registration and profiles",
      "Medical history management",
      "Medical record access controls",
      "Patient information updates",
    ],
  },
  {
    icon: <CalendarDays />,
    number: "02",
    title: "Appointment Management",
    description:
      "Help patients and clinic teams manage appointment schedules and daily patient flow.",
    features: [
      "Online appointment requests",
      "Doctor availability management",
      "Appointment rescheduling",
      "Cancellation and appointment history",
    ],
  },
  {
    icon: <Stethoscope />,
    number: "03",
    title: "Doctor Management",
    description:
      "Organize doctor information, specialties, schedules and assigned patient workflows.",
    features: [
      "Doctor profiles",
      "Specialty management",
      "Availability scheduling",
      "Doctor appointment dashboards",
    ],
  },
  {
    icon: <ClipboardList />,
    number: "04",
    title: "Consultation Management",
    description:
      "Support structured consultation workflows and clinical documentation.",
    features: [
      "Consultation notes",
      "Patient observations",
      "Treatment documentation",
      "Consultation history",
    ],
  },
  {
    icon: <FlaskConical />,
    number: "05",
    title: "Laboratory Management",
    description:
      "Coordinate laboratory requests, sample collection and result management.",
    features: [
      "Lab test requests",
      "Sample collection tracking",
      "Result uploads",
      "Result status management",
    ],
  },
  {
    icon: <Receipt />,
    number: "06",
    title: "Billing Management",
    description:
      "Organize clinic billing workflows and maintain payment records.",
    features: [
      "Invoice generation",
      "Payment tracking",
      "Receipt management",
      "Billing history",
    ],
  },
  {
    icon: <Pill />,
    number: "07",
    title: "Pharmacy Management",
    description:
      "Support authorized prescription processing and medicine inventory workflows.",
    features: [
      "Prescription management",
      "Medicine inventory",
      "Stock tracking",
      "Dispensing records",
    ],
  },
  {
    icon: <BrainCircuit />,
    number: "08",
    title: "AI Healthcare Assistant",
    description:
      "Use carefully designed AI workflows to assist with clinic information and administrative tasks.",
    features: [
      "Clinic information assistant",
      "Clinical note summarization drafts",
      "Authorized record summarization",
      "Clinician-reviewed AI assistance",
    ],
  },
];

function ServicesPage() {
  return (
    <div className="services-page">
      <SEO
        title="Planned Clinic Management Capabilities | ClinicFlow AI"
        description="Explore planned ClinicFlow AI capabilities for appointments, patient management, consultations, laboratory workflows and clinic operations."
      />

      {/* Hero */}
      <section className="services-hero">
        <div className="services-container">

          <span className="services-eyebrow">
            OUR SERVICES
          </span>

          <h1>
            Everything your clinic needs,
            <span> connected in one place.</span>
          </h1>

          <p>
            Explore an integrated set of clinic management
            capabilities designed to support patients,
            doctors and healthcare teams.
          </p>

          <a href="#service-catalog" className="services-hero-btn">
            Explore our services
            <ArrowRight size={18} />
          </a>

        </div>
      </section>

      {/* Introduction */}
      <section className="services-intro">
        <div className="services-container services-intro-grid">

          <div>
            <span className="services-eyebrow">
              CONNECTED CLINIC OPERATIONS
            </span>

            <h2>
              Simplify everyday healthcare workflows.
            </h2>
          </div>

          <p>
            From patient registration to appointment management,
            consultations, laboratory workflows and billing,
            ClinicFlow AI brings essential clinic operations
            together through a unified digital experience.
          </p>

        </div>
      </section>

      {/* Service Catalogue */}
      <section className="service-catalog" id="service-catalog">
        <div className="services-container">

          <div className="services-section-heading">
            <span className="services-eyebrow">
              WHAT WE OFFER
            </span>

            <h2>Explore our capabilities</h2>

            <p>
              A connected platform for different parts
              of the clinic management journey.
            </p>
          </div>

          <div className="services-grid">

            {services.map((service) => (
              <article className="service-detail-card" key={service.number}>

                <div className="service-card-top">
                  <div className="service-detail-icon">
                    {service.icon}
                  </div>

                  <span>{service.number}</span>
                </div>

                <h3>{service.title}</h3>

                <p className="service-description">
                  {service.description}
                </p>

                <ul>
                  {service.features.map((feature) => (
                    <li key={feature}>
                      <CheckCircle2 size={17} />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

              </article>
            ))}

          </div>
        </div>
      </section>

      {/* AI Section */}
      <section className="services-ai">
        <div className="services-container services-ai-grid">

          <div className="services-ai-icon">
            <BrainCircuit size={76} strokeWidth={1.3} />
          </div>

          <div>
            <span className="services-eyebrow">
              RESPONSIBLE AI
            </span>

            <h2>
              Technology that supports healthcare professionals.
            </h2>

            <p>
              AI-powered capabilities can help organize information,
              summarize documentation and answer clinic-related
              questions. Clinical decisions remain with qualified
              healthcare professionals.
            </p>

            <Link to="/faq">
              Learn more about the platform
              <ArrowRight size={17} />
            </Link>
          </div>

        </div>
      </section>

    </div>
  );
}

export default ServicesPage;
