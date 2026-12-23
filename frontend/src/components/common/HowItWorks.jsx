
import {
  Search,
  CalendarCheck,
  Stethoscope,
  FolderHeart,
  ArrowRight,
} from "lucide-react";
import { Link } from "react-router-dom";

import "./HowItWorks.css";

const steps = [
  {
    number: "01",
    icon: Search,
    title: "Discover a Doctor",
    description:
      "Explore medical specialties and find a healthcare professional who matches your needs.",
  },
  {
    number: "02",
    icon: CalendarCheck,
    title: "Book an Appointment",
    description:
      "Choose your preferred doctor, select an available time and submit your appointment request.",
  },
  {
    number: "03",
    icon: Stethoscope,
    title: "Visit the Clinic",
    description:
      "Attend your scheduled consultation and connect with your healthcare professional.",
  },
  {
    number: "04",
    icon: FolderHeart,
    title: "Manage Your Healthcare",
    description:
      "Keep track of appointments and access your available medical records and reports.",
  },
];

function HowItWorks() {
  return (
    <section className="how-section" id="how-it-works">
      <div className="container">

        {/* Heading */}
        <div className="how-heading" data-reveal="up">
          <span className="how-eyebrow">
            HOW IT WORKS
          </span>

          <h2>
            Your healthcare journey,
            <span> made easy.</span>
          </h2>

          <p>
            Getting started with ClinicFlow AI is simple.
            Follow four steps to experience a more connected
            healthcare journey.
          </p>
        </div>

        {/* Steps */}
        <ol className="how-steps" aria-label="ClinicFlow AI user journey">
          {steps.map((step, index) => {
            const Icon = step.icon;

            return (
              <li
                className="how-step"
                key={step.number}
                data-reveal="up"
                data-reveal-delay={String((index % 4) + 1)}
              >

                <div className="how-step-visual">

                  <span className="how-step-number" aria-hidden="true">
                    {step.number}
                  </span>

                  <div className="how-step-icon">
                    <Icon size={27} strokeWidth={1.8} aria-hidden="true" />
                  </div>

                </div>

                <h3>{step.title}</h3>

                <p>{step.description}</p>

                {index !== steps.length - 1 && (
                  <div className="how-step-connector" aria-hidden="true">
                    <ArrowRight size={16} />
                  </div>
                )}

              </li>
            );
          })}
        </ol>

        {/* Bottom CTA */}
        <div className="how-cta">
          <div>
            <h3>Ready to get started?</h3>
            <p>
              Explore doctors and take the next step in
              your healthcare journey.
            </p>
          </div>

          <Link to="/doctors">
            Find a Doctor
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>

      </div>
    </section>
  );
}

export default HowItWorks;
