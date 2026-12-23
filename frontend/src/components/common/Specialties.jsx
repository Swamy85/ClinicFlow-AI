
import {
  HeartPulse,
  ScanFace,
  Brain,
  Baby,
  Bone,
  Smile,
  Eye,
  Stethoscope,
  ArrowUpRight,
} from "lucide-react";
import { Link } from "react-router-dom";

import "./Specialties.css";

const specialties = [
  {
    icon: HeartPulse,
    name: "Cardiology",
    description: "Heart and cardiovascular healthcare.",
  },
  {
    icon: ScanFace,
    name: "Dermatology",
    description: "Skin, hair and nail healthcare.",
  },
  {
    icon: Brain,
    name: "Neurology",
    description: "Brain and nervous system care.",
  },
  {
    icon: Baby,
    name: "Pediatrics",
    description: "Healthcare for infants and children.",
  },
  {
    icon: Bone,
    name: "Orthopedics",
    description: "Bone, joint and musculoskeletal care.",
  },
  {
    icon: Smile,
    name: "Dentistry",
    description: "Dental and oral healthcare.",
  },
  {
    icon: Eye,
    name: "Ophthalmology",
    description: "Eye health and vision care.",
  },
  {
    icon: Stethoscope,
    name: "General Medicine",
    description: "General medical consultations.",
  },
];

function Specialties() {
  return (
    <section className="specialties-section" id="specialties">
      <div className="container">

        {/* Heading */}
        <div className="specialties-heading" data-reveal="up">
          <span className="specialties-eyebrow">
            MEDICAL SPECIALTIES
          </span>

          <h2>
            Find the right expertise
            <span> for your care.</span>
          </h2>

          <p>
            Explore different medical specialties and find
            the right healthcare professional for your needs.
          </p>
        </div>

        {/* Specialty grid */}
        <div className="specialties-grid">
          {specialties.map((specialty, index) => {
            const Icon = specialty.icon;

            return (
              <Link
                to={`/doctors?specialty=${encodeURIComponent(specialty.name)}`}
                className="specialty-card"
                key={specialty.name}
                aria-label={`Explore ${specialty.name} doctors`}
                data-reveal="up"
                data-reveal-delay={String((index % 4) + 1)}
              >
                <div className="specialty-card-top">
                  <div className="specialty-icon">
                    <Icon size={25} strokeWidth={1.8} aria-hidden="true" />
                  </div>

                  <span className="specialty-index" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                </div>

                <h3>{specialty.name}</h3>

                <p>{specialty.description}</p>

                <span className="specialty-arrow">
                  Explore doctors
                  <ArrowUpRight size={16} aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>

        {/* Bottom action */}
        <div className="specialties-footer">
          <p>Looking for another specialty?</p>

          <Link to="/doctors">
            View all doctors
            <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>

      </div>
    </section>
  );
}

export default Specialties;
