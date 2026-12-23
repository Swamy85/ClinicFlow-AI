
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import {
  HeartPulse,
  ScanFace,
  Brain,
  Baby,
  Bone,
  Smile,
  Eye,
  Stethoscope,
  Search,
  ArrowRight,
  Users,
} from "lucide-react";

import "./SpecialtiesPage.css";
import SEO from "../../components/common/SEO";

const specialties = [
  {
    id: "cardiology",
    name: "Cardiology",
    description:
      "Heart and cardiovascular health consultations.",
    icon: <HeartPulse />,
    category: "Medical",
  },
  {
    id: "dermatology",
    name: "Dermatology",
    description:
      "Skin, hair and nail health consultations.",
    icon: <ScanFace />,
    category: "Medical",
  },
  {
    id: "neurology",
    name: "Neurology",
    description:
      "Brain, spine and nervous system care.",
    icon: <Brain />,
    category: "Medical",
  },
  {
    id: "pediatrics",
    name: "Pediatrics",
    description:
      "Healthcare services for infants and children.",
    icon: <Baby />,
    category: "Medical",
  },
  {
    id: "orthopedics",
    name: "Orthopedics",
    description:
      "Bone, joint and musculoskeletal consultations.",
    icon: <Bone />,
    category: "Medical",
  },
  {
    id: "dentistry",
    name: "Dentistry",
    description:
      "Dental care and oral health consultations.",
    icon: <Smile />,
    category: "Surgical",
  },
  {
    id: "ophthalmology",
    name: "Ophthalmology",
    description:
      "Eye health and vision-related consultations.",
    icon: <Eye />,
    category: "Medical",
  },
  {
    id: "general-medicine",
    name: "General Medicine",
    description:
      "General health assessments and consultations.",
    icon: <Stethoscope />,
    category: "Medical",
  },
];

function SpecialtiesPage() {
  const [searchTerm, setSearchTerm] = useState("");

  const filteredSpecialties = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();

    if (!normalizedSearch) {
      return specialties;
    }

    return specialties.filter((specialty) => {
      return (
        specialty.name.toLowerCase().includes(normalizedSearch) ||
        specialty.description.toLowerCase().includes(normalizedSearch)
      );
    });
  }, [searchTerm]);

  return (
    <div className="specialties-page">
      <SEO
        title="Medical Specialties | ClinicFlow AI"
        description="Explore specialties represented in the ClinicFlow AI demonstration directory and browse sample doctor profiles."
      />

      {/* Hero */}
      <section className="specialties-hero">
        <div className="specialties-container">

          <span className="specialties-eyebrow">
            MEDICAL SPECIALTIES
          </span>

          <h1>
            Find the right care
            <span> for your health needs.</span>
          </h1>

          <p>
            Explore medical specialties and discover
            the types of healthcare consultations available
            through the ClinicFlow AI platform.
          </p>

          <a href="#specialty-list" className="specialties-hero-btn">
            Explore specialties
            <ArrowRight size={18} />
          </a>

        </div>
      </section>

      {/* Specialty Catalogue */}
      <section className="specialty-catalog" id="specialty-list">
        <div className="specialties-container">

          <div className="specialties-heading">
            <span className="specialties-eyebrow">
              EXPLORE DEPARTMENTS
            </span>

            <h2>Browse medical specialties</h2>

            <p>
              Find a specialty that matches the type
              of consultation you are looking for.
            </p>
          </div>

          {/* Search */}
          <div className="specialty-search">
            <Search size={21} />

            <input
              type="search"
              placeholder="Search medical specialties..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              aria-label="Search medical specialties"
            />
          </div>

          {/* Cards */}
          <div className="specialties-grid">

            {filteredSpecialties.map((specialty) => (
              <article
                className="specialty-card"
                key={specialty.id}
              >

                <div className="specialty-card-top">
                  <div className="specialty-icon">
                    {specialty.icon}
                  </div>

                  <span className="specialty-number">
                    {specialty.id === "cardiology"
                      ? "01"
                      : specialty.id === "dermatology"
                      ? "02"
                      : specialty.id === "neurology"
                      ? "03"
                      : specialty.id === "pediatrics"
                      ? "04"
                      : specialty.id === "orthopedics"
                      ? "05"
                      : specialty.id === "dentistry"
                      ? "06"
                      : specialty.id === "ophthalmology"
                      ? "07"
                      : "08"}
                  </span>
                </div>

                <h3>{specialty.name}</h3>

                <p>{specialty.description}</p>

                <Link
                  to={`/doctors?specialty=${specialty.id}`}
                  className="specialty-link"
                >
                  Explore doctors
                  <ArrowRight size={17} />
                </Link>

              </article>
            ))}

          </div>

          {filteredSpecialties.length === 0 && (
            <div className="specialty-empty">
              <Search size={32} />

              <h3>No specialties found</h3>

              <p>
                Try searching with another specialty name.
              </p>

              <button onClick={() => setSearchTerm("")}>
                Clear search
              </button>
            </div>
          )}

          <p className="specialty-demo-note">
            These are sample specialty categories.
            Actual availability depends on the clinic's configured services.
          </p>

        </div>
      </section>

      {/* Information */}
      <section className="specialty-information">
        <div className="specialties-container specialty-info-grid">

          <div>
            <span className="specialties-eyebrow">
              YOUR HEALTHCARE JOURNEY
            </span>

            <h2>
              Explore specialties and find a suitable doctor.
            </h2>

            <p>
              Browse the available specialties, review doctor
              profiles and explore appointment options.
              Clinical guidance and treatment decisions should
              always come from qualified healthcare professionals.
            </p>

            <Link to="/doctors">
              Browse doctors
              <ArrowRight size={18} />
            </Link>
          </div>

          <div className="specialty-info-visual">
            <Users size={65} strokeWidth={1.4} />

            <h3>Connected healthcare</h3>

            <p>
              Bringing patients and healthcare teams
              together through digital workflows.
            </p>
          </div>

        </div>
      </section>

    </div>
  );
}

export default SpecialtiesPage;
