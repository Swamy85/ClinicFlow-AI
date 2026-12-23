
import {
  Activity,
  HeartPulse,
  Users,
  ArrowUpRight,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import "./About.css";

const features = [
  {
    icon: Activity,
    title: "Smarter Operations",
    description:
      "Organize appointments, schedules and clinic workflows in one connected platform.",
  },
  {
    icon: HeartPulse,
    title: "Patient-Centered Care",
    description:
      "Make it easier for patients to access appointments, records and healthcare services.",
  },
  {
    icon: Users,
    title: "Connected Teams",
    description:
      "Bring doctors, receptionists, nurses and clinic administrators together.",
  },
];

function About() {
  return (
    <section className="about-section" id="about">
      <div className="container">

        <div className="about-main">

          {/* Left content */}
          <div className="about-content" data-reveal="left">

            <div className="about-eyebrow">
              <span className="about-eyebrow-icon">
                <Sparkles size={14} />
              </span>
              ABOUT CLINICFLOW AI
            </div>

            <h2>
              Bringing better
              <span> flow to healthcare.</span>
            </h2>

            <p className="about-description">
              ClinicFlow AI is an intelligent clinic management
              platform designed to simplify healthcare operations
              and create a more connected experience for everyone.
            </p>

            <p className="about-description">
              From appointment management to clinical workflows,
              our platform brings essential clinic activities
              together while using AI-assisted tools to support
              smarter everyday operations.
            </p>

            <div className="about-trust-point">
              <ShieldCheck size={20} />
              <span>Designed for connected, patient-focused workflows</span>
            </div>

            <a href="#services" className="about-link">
              Discover our platform
              <span className="about-link-icon">
                <ArrowUpRight size={18} />
              </span>
            </a>

          </div>

          {/* Right visual */}
          <div className="about-visual" data-reveal="right">

            <div className="about-image-frame">
              <img
                src="https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=1200&q=85"
                alt="Healthcare professionals collaborating in a clinical environment"
                className="about-image"
                loading="lazy"
              />
            </div>

            <div className="about-image-caption">
              <div className="about-caption-icon">
                <HeartPulse size={22} />
              </div>

              <div>
                <span>CONNECTED HEALTHCARE</span>
                <p>Designed around people and better workflows.</p>
              </div>
            </div>

            <div className="about-visual-decoration" aria-hidden="true">
              <Activity size={35} />
            </div>

          </div>
        </div>

        {/* Feature cards */}
        <div className="about-features">
          {features.map((feature, index) => {
            const Icon = feature.icon;

            return (
              <article
                className="about-feature-card"
                key={feature.title}
                data-reveal="up"
                data-reveal-delay={String(index + 1)}
              >
                <div className="about-feature-top">
                  <div className="about-feature-icon">
                    <Icon size={24} strokeWidth={1.8} />
                  </div>

                  <span className="about-feature-number">
                    0{index + 1}
                  </span>
                </div>

                <h3>{feature.title}</h3>

                <p>{feature.description}</p>

                <div className="about-feature-line" />
              </article>
            );
          })}
        </div>

      </div>
    </section>
  );
}

export default About;
