
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  GraduationCap,
} from "lucide-react";
import { Link } from "react-router-dom";

import "./FeaturedDoctors.css";

const doctors = [
  {
    id: 1,
    name: "Dr. Aanya Mehta",
    specialty: "Cardiologist",
    qualification: "MBBS, MD Cardiology",
    experience: "12 years experience",
    availability: "Appointment booking not connected",
    image:
      "https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=600&q=85",
  },
  {
    id: 2,
    name: "Dr. Rahul Sharma",
    specialty: "Dermatologist",
    qualification: "MBBS, MD Dermatology",
    experience: "9 years experience",
    availability: "Appointment booking not connected",
    image:
      "https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=600&q=85",
  },
  {
    id: 3,
    name: "Dr. Priya Nair",
    specialty: "Pediatrician",
    qualification: "MBBS, MD Pediatrics",
    experience: "10 years experience",
    availability: "Appointment booking not connected",
    image:
      "https://images.unsplash.com/photo-1594824476967-48c8b964273f?auto=format&fit=crop&w=600&q=85",
  },
];

function FeaturedDoctors() {
  return (
    <section className="featured-doctors-section" id="doctors">
      <div className="container">

        {/* Section heading */}
        <div className="featured-doctors-heading" data-reveal="up">
          <div>
            <span className="doctors-eyebrow">
              MEET OUR DOCTORS
            </span>

            <h2>
              Meet the people
              <span> behind your care.</span>
            </h2>

            <p>
              Explore our sample doctor profiles and discover
              how ClinicFlow AI helps patients connect with
              healthcare professionals.
            </p>
          </div>

          <Link to="/doctors" className="doctors-view-all">
            View all doctors
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        </div>

        {/* Doctor cards */}
        <div className="featured-doctors-grid">
          {doctors.map((doctor) => (
            <article
              className="doctor-card"
              key={doctor.id}
              data-reveal="up"
              data-reveal-delay={String((doctor.id - 1) % 4 + 1)}
            >

              {/* Doctor image */}
              <div className="doctor-image-wrapper">
                <img
                  src={doctor.image}
                  alt={`Demonstration profile of ${doctor.name}`}
                  className="doctor-image"
                  loading="lazy"
                />

                <span className="doctor-availability" aria-label="Demonstration profile">
                  Demo profile
                </span>
              </div>

              {/* Doctor details */}
              <div className="doctor-card-content">

                <span className="doctor-specialty">
                  {doctor.specialty}
                </span>

                <h3>{doctor.name}</h3>

                <div className="doctor-detail">
                  <GraduationCap size={17} aria-hidden="true" />
                  <span>{doctor.qualification}</span>
                </div>

                <div className="doctor-detail">
                  <CalendarDays size={17} aria-hidden="true" />
                  <span>{doctor.experience}</span>
                </div>

                <div className="doctor-card-divider"></div>

                <p className="doctor-availability-text">
                  {doctor.availability}
                </p>

                <div className="doctor-card-actions">
                  <Link
                    to="/doctors"
                    className="doctor-profile-link"
                  >
                    Explore doctors
                  </Link>

                  <Link
                    to="/contact"
                    className="doctor-book-button"
                    aria-label="Contact us about ClinicFlow AI"
                  >
                    <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                </div>

              </div>
            </article>
          ))}
        </div>

        <p className="doctors-demo-note">
          Demonstration profiles only. Doctor details and availability
          will be loaded from the clinic database in a future step.
        </p>

      </div>
    </section>
  );
}

export default FeaturedDoctors;
