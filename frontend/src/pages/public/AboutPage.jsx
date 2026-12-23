
import {
  HeartPulse,
  Target,
  Eye,
  ShieldCheck,
  Users,
  Lightbulb,
  HeartHandshake,
  Workflow,
} from "lucide-react";

import "./AboutPage.css";
import SEO from "../../components/common/SEO";
//import { Link } from "react-router-dom";

const values = [
  {
    icon: <HeartHandshake />,
    title: "Patient First",
    description:
      "We believe healthcare experiences should be designed around patient needs, comfort and accessibility.",
  },
  {
    icon: <ShieldCheck />,
    title: "Privacy and Trust",
    description:
      "We prioritize responsible handling of healthcare information and secure access to clinic workflows.",
  },
  {
    icon: <Lightbulb />,
    title: "Meaningful Innovation",
    description:
      "We use technology and AI to support better workflows without replacing professional medical judgment.",
  },
  {
    icon: <Users />,
    title: "Connected Care",
    description:
      "We bring patients, doctors and clinic teams together through a connected digital experience.",
  },
];

function AboutPage() {
  return (
    <div className="about-page">
      <SEO
        title="About Us | ClinicFlow AI"
        description="Learn about ClinicFlow AI, our mission and our vision for simpler, more connected clinic management."
      />

      {/* Hero */}
      <section className="about-hero">
        <div className="about-container">
          <span className="about-eyebrow">
            ABOUT CLINICFLOW AI
          </span>

          <h1>
            Making healthcare
            <span> simpler and smarter.</span>
          </h1>

          <p>
            ClinicFlow AI is an intelligent clinic management
            platform designed to connect patients, doctors
            and healthcare teams through better digital workflows.
          </p>

          <a href="#our-purpose" className="about-hero-link">
            Discover our purpose
            <span aria-hidden="true"> →</span>
          </a>
        </div>
      </section>

      {/* Purpose */}
      <section className="about-purpose" id="our-purpose">
        <div className="about-container purpose-grid">

          <div className="purpose-content">
            <span className="about-eyebrow">
              WHY CLINICFLOW AI
            </span>

            <h2>
              Bringing every part of clinic management together.
            </h2>

            <p>
              Managing a clinic involves appointments, patient
              information, consultations, laboratory workflows,
              billing and communication.
            </p>

            <p>
              When these activities operate separately, clinic
              teams can face unnecessary administrative work
              and fragmented information.
            </p>

            <p>
              ClinicFlow AI aims to bring these workflows into
              one connected platform, helping healthcare teams
              manage their operations more efficiently.
            </p>
          </div>

          <div className="purpose-visual">
            <div className="purpose-image">
              <HeartPulse size={68} strokeWidth={1.4} />
              <span>Connected Healthcare</span>
              <p>One platform. Connected workflows.</p>
            </div>

            <div className="purpose-floating-card">
              <Workflow size={25} />
              <div>
                <strong>Connected workflows</strong>
                <span>Designed for clinic teams</span>
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* Mission and Vision */}
      <section className="about-direction">
        <div className="about-container">
          <div className="direction-heading">
            <span className="about-eyebrow">
              OUR DIRECTION
            </span>

            <h2>Technology with a healthcare purpose.</h2>

            <p>
              Our mission and vision guide how we approach
              healthcare technology.
            </p>
          </div>

          <div className="direction-grid">

            <article className="direction-card mission-card">
              <div className="direction-icon">
                <Target size={30} />
              </div>

              <h3>Our Mission</h3>

              <p>
                To simplify clinic operations through accessible
                digital tools that help patients and healthcare
                professionals stay connected.
              </p>
            </article>

            <article className="direction-card vision-card">
              <div className="direction-icon">
                <Eye size={30} />
              </div>

              <h3>Our Vision</h3>

              <p>
                To contribute to a future where clinic management
                is more connected, organized and supported by
                responsible healthcare technology.
              </p>
            </article>

          </div>
        </div>
      </section>

      {/* Values */}
      <section className="about-values">
        <div className="about-container">

          <div className="direction-heading">
            <span className="about-eyebrow">
              WHAT GUIDES US
            </span>

            <h2>Our core values</h2>

            <p>
              The principles that shape the ClinicFlow AI experience.
            </p>
          </div>

          <div className="values-grid">
            {values.map((value) => (
              <article className="value-card" key={value.title}>
                <div className="value-icon">
                  {value.icon}
                </div>

                <h3>{value.title}</h3>

                <p>{value.description}</p>
              </article>
            ))}
          </div>

        </div>
      </section>

    </div>
  );
}

export default AboutPage;
