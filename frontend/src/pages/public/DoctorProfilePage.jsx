
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";

import {
  ArrowLeft,
  ArrowRight,
  BriefcaseMedical,
  GraduationCap,
  Languages,
  MapPin,
  IndianRupee,
  CalendarDays,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";

import doctors from "../../features/doctors/doctorData";
import api from "../../services/api";
import SEO from "../../components/common/SEO";
import DoctorAvailability from "./DoctorAvailability";

import "./DoctorProfilePage.css";

function DoctorProfilePage() {
  const { doctorId } = useParams();
  const location = useLocation();
  const directoryPath = location.pathname.startsWith("/patient/") ? "/patient/doctors" : "/doctors";

  const demoDoctor = doctors.find(
    (item) => item.id === doctorId
  );
  const [liveDoctor, setLiveDoctor] = useState(null);
  const [loading, setLoading] = useState(!demoDoctor);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (demoDoctor) return undefined;
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return null;
      setLoading(true);
      setLoadFailed(false);
      return api.get(`/doctors/${doctorId}`, { signal: controller.signal });
    })
      .then((response) => { if (response) setLiveDoctor(response.data?.data?.doctor || null); })
      .catch((error) => {
        if (!controller.signal.aborted) {
          console.error("Unable to load doctor profile", { status: error.response?.status, code: error.code });
          setLoadFailed(true);
        }
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [doctorId, demoDoctor]);

  if (!demoDoctor && loading) {
    return <div className="doctor-not-found" role="status"><SEO title="Loading doctor profile | ClinicFlow AI" /><Stethoscope size={50} /><h1>Loading doctor profile</h1><p>Please wait while the profile is retrieved.</p></div>;
  }

  if (!demoDoctor && liveDoctor) {
    const initials = liveDoctor.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
    const status = liveDoctor.acceptingAppointments === true ? "Accepting appointment requests" : liveDoctor.acceptingAppointments === false ? "Not accepting appointment requests" : "Appointment request status not set";
    return (
      <div className="doctor-profile-page">
        <SEO title={`${liveDoctor.fullName} | ClinicFlow AI`} description={`Verified doctor profile for ${liveDoctor.fullName}.`} type="profile" robots="noindex,follow" />
        <div className="doctor-profile-breadcrumb"><div className="doctor-profile-container"><Link to="/">Home</Link><span>/</span><Link to={directoryPath}>Doctors</Link><span>/</span><span>{liveDoctor.fullName}</span></div></div>
        <section className="doctor-profile-hero"><div className="doctor-profile-container"><div className="doctor-profile-main"><div className="doctor-profile-avatar" aria-hidden="true">{initials}</div><div className="doctor-profile-intro"><span className="doctor-profile-badge">Verified doctor</span><h1>{liveDoctor.fullName}</h1>{liveDoctor.designation && <p>{liveDoctor.designation}</p>}<div className="doctor-profile-highlights"><span><ShieldCheck size={17} />{status}</span></div></div></div></div></section>
        <section className="doctor-profile-content">
          <div className="doctor-profile-container">
            <article className="doctor-detail-section">
              <h2>Profile information</h2>
              <p>This profile shows the information currently available in ClinicFlow. Additional professional details have not been added.</p>
            </article>
            <DoctorAvailability key={liveDoctor.id} doctor={liveDoctor} />
            <Link to={directoryPath} className="back-to-doctors"><ArrowLeft size={18} />Back to all doctors</Link>
          </div>
        </section>
      </div>
    );
  }

  if (!demoDoctor) {
    return (
      <div className="doctor-not-found">
        <SEO
          title="Doctor Profile Not Found | ClinicFlow AI"
          description="The requested doctor profile could not be found in the ClinicFlow AI directory."
          robots="noindex,follow"
        />
        <Stethoscope size={50} />

        <h1>{loadFailed ? "Doctor profile unavailable" : "Doctor profile not found"}</h1>

        <p>
          {loadFailed ? "We could not load this profile. Return to the directory and try again." : "The requested doctor profile could not be found."}
        </p>

        <Link to={directoryPath}>
          <ArrowLeft size={17} />
          Back to doctor directory
        </Link>
      </div>
    );
  }

  const doctor = demoDoctor;

  return (
    <div className="doctor-profile-page">
      <SEO
        title={`${doctor.name} Demo Profile | ClinicFlow AI`}
        description={`Fictional demonstration profile for ${doctor.name}, representing ${doctor.specialty}. ${doctor.description}`}
        type="profile"
        robots="noindex,follow"
      />

      {/* Breadcrumb */}
      <div className="doctor-profile-breadcrumb">
        <div className="doctor-profile-container">
          <Link to="/">Home</Link>
          <span>/</span>
          <Link to={directoryPath}>Doctors</Link>
          <span>/</span>
          <span>{doctor.name}</span>
        </div>
      </div>

      {/* Profile Header */}
      <section className="doctor-profile-hero">
        <div className="doctor-profile-container">

          <div className="doctor-profile-main">

            <div className="doctor-profile-avatar">
              {doctor.initials}
            </div>

            <div className="doctor-profile-intro">

              <span className="doctor-profile-badge">
                {doctor.specialty}
              </span>

              <h1>{doctor.name}</h1>

              <p>{doctor.qualification}</p>

              <div className="doctor-profile-highlights">

                <span>
                  <BriefcaseMedical size={17} />
                  {doctor.experience} years experience
                </span>

                <span>
                  <IndianRupee size={17} />
                  ₹{doctor.consultationFee} sample fee
                </span>

              </div>

              <span className="doctor-profile-demo-label">
                Demonstration profile · Not a verified doctor
              </span>

            </div>

          </div>

        </div>
      </section>

      {/* Profile Details */}
      <section className="doctor-profile-content">
        <div className="doctor-profile-container">

          <div className="doctor-profile-grid">

            {/* Main Details */}
            <div className="doctor-profile-details">

              <article className="doctor-detail-section">

                <h2>About the doctor</h2>

                <p>{doctor.about}</p>

              </article>

              <article className="doctor-detail-section">

                <h2>Education and qualifications</h2>

                <ul className="doctor-detail-list">
                  {doctor.education.map((item) => (
                    <li key={item}>
                      <GraduationCap size={19} />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

              </article>

              <article className="doctor-detail-section">

                <h2>Languages</h2>

                <div className="doctor-language-list">
                  {doctor.languages.map((language) => (
                    <span key={language}>
                      {language}
                    </span>
                  ))}
                </div>

              </article>

              <article className="doctor-detail-section">

                <h2>Consultation information</h2>

                <ul className="doctor-detail-list">

                  {doctor.consultationMode.map((mode) => (
                    <li key={mode}>
                      <MapPin size={19} />
                      <span>{mode}</span>
                    </li>
                  ))}

                  <li>
                    <CalendarDays size={19} />
                    <span>Appointment schedule not connected</span>
                  </li>

                </ul>

              </article>

            </div>

            {/* Booking Card */}
            <aside className="doctor-booking-card">

              <span className="booking-card-label">
                CONSULTATION INFORMATION
              </span>

              <div className="booking-fee">
                <IndianRupee size={24} />
                <strong>{doctor.consultationFee}</strong>
              </div>

              <p>Sample consultation fee</p>

              <div className="booking-divider" />

              <div className="booking-detail">
                <BriefcaseMedical size={18} />
                <span>{doctor.experience} years experience</span>
              </div>

              <div className="booking-detail">
                <Languages size={18} />
                <span>{doctor.languages.join(", ")}</span>
              </div>

              <div className="booking-detail">
                <ShieldCheck size={18} />
                <span>Demonstration data only</span>
              </div>

              <button
                className="doctor-booking-button"
                disabled
                title="Appointment booking will be implemented later"
              >
                Booking coming soon
                <ArrowRight size={17} />
              </button>

              <p className="booking-disclaimer">
                This profile uses fictional information.
                Doctor availability and appointment booking
                are not connected yet.
              </p>

            </aside>

          </div>

          <Link to={directoryPath} className="back-to-doctors">
            <ArrowLeft size={18} />
            Back to all doctors
          </Link>

        </div>
      </section>

    </div>
  );
}

export default DoctorProfilePage;
