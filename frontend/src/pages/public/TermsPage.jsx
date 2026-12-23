
import { useState } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck, ChevronDown, FileText } from "lucide-react";
import "./TermsPage.css";
import SEO from "../../components/common/SEO";

const sections = [
  {
    title: "1. Acceptance of Terms",
    content: [
      "This is an unapproved development draft and is not ready to govern production use. The project owner must obtain legal review, identify the contracting organization, and set an effective date before presenting final terms for acceptance.",
      "Do not treat this draft, a demonstration page, or a prototype as a finalized agreement."
    ]
  },
  {
    title: "2. About ClinicFlow AI",
    content: [
      "ClinicFlow AI is a clinic-management project in development, intended to support patients, doctors, clinic staff and administrators.",
      "Features described on public pages may be planned, illustrative, incomplete or unavailable. A feature should be treated as available only when the responsible clinic confirms it is implemented and enabled."
    ]
  },
  {
    title: "3. User Accounts",
    content: [
      "Account creation and authentication availability depends on the deployment; this draft does not represent that public account registration is currently enabled.",
      "Where accounts are enabled, users should protect their credentials and promptly notify the responsible clinic or organization of suspected unauthorized access.",
      "Users must not share accounts or impersonate another person."
    ]
  },
  {
    title: "4. Patient Responsibilities",
    content: [
      "Patients should provide accurate and complete information when using the platform.",
      "Patients should attend scheduled appointments or follow the clinic's cancellation and rescheduling procedures.",
      "Patients should not use the platform to submit false, misleading or unauthorized information."
    ]
  },
  {
    title: "5. Doctor and Staff Responsibilities",
    content: [
      "Doctors and clinic staff must use the platform only within their assigned roles and permissions.",
      "Healthcare professionals are responsible for reviewing and approving clinical information before relying on it.",
      "Users must protect patient confidentiality and access only records necessary for their authorized duties."
    ]
  },
  {
    title: "6. Appointments",
    content: [
      "Appointment browsing or request options shown in a demonstration are not confirmation of a live booking service.",
      "Where appointment functionality is enabled, availability and booking requests remain subject to the clinic's confirmation and published procedures.",
      "The responsible clinic must publish its cancellation, rescheduling and missed-appointment policies before offering bookings."
    ]
  },
  {
    title: "7. Medical Disclaimer",
    content: [
      "ClinicFlow AI is a clinic management and information-support platform. It does not replace professional medical consultation, examination or treatment.",
      "The platform does not independently diagnose medical conditions or make treatment decisions.",
      "For urgent or emergency medical situations, contact appropriate emergency medical services or visit the nearest emergency facility."
    ]
  },
  {
    title: "8. AI Features and Limitations",
    content: [
      "Certain platform features may use artificial intelligence to assist with information retrieval, summaries and administrative workflows.",
      "AI-generated information may contain inaccuracies or incomplete information.",
      "AI-generated clinical content must be reviewed and approved by an authorized healthcare professional before clinical use.",
      "Users must not treat AI-generated responses as a medical diagnosis, prescription or substitute for professional advice."
    ]
  },
  {
    title: "9. Prohibited Activities",
    content: [
      "Attempting unauthorized access to accounts, systems or patient records.",
      "Uploading malicious software or interfering with platform operations.",
      "Misusing patient information or violating another person's privacy.",
      "Using the platform for unlawful, fraudulent or deceptive activities."
    ]
  },
  {
    title: "10. Intellectual Property",
    content: [
      "The ClinicFlow AI name, branding, interface, software and original platform content are protected by applicable intellectual property laws.",
      "Users must not copy, distribute, modify or commercially exploit platform materials without appropriate authorization."
    ]
  },
  {
    title: "11. Limitation of Liability",
    content: [
      "The platform is provided as a digital management tool and may experience interruptions, errors or temporary unavailability.",
      "To the extent permitted by applicable law, ClinicFlow AI is not responsible for losses arising from unauthorized use, inaccurate information supplied by users or service interruptions.",
      "Nothing in these terms excludes liability that cannot legally be excluded."
    ]
  },
  {
    title: "12. Changes and Termination",
    content: [
      "These terms may be updated as the platform and its services evolve.",
      "Access may be restricted or suspended when necessary to protect users, platform security or lawful operations.",
      "Updated terms will be published on this page with a revised effective date."
    ]
  },
  {
    title: "13. Contact Information",
    content: [
      "No verified legal entity, support contact or service address has been configured in this development draft. The project owner must provide approved contact details and identify the responsible organization before publication."
    ]
  },
  {
    title: "14. Privacy and Third-Party Services",
    content: [
      "Use of personal or healthcare information must be governed by the final privacy notice and the arrangements of the responsible clinic or organization. These draft terms do not create or claim a particular controller, processor or data-fiduciary relationship.",
      "Hosting, analytics, communications, AI and other vendors must be identified and assessed against the services actually deployed before production use. No specific third-party integration or security certification is represented here."
    ]
  },
  {
    title: "15. Governing Law and Disputes",
    content: [
      "Governing law, courts or dispute-resolution arrangements have not been selected in this draft. The project owner must determine these terms with qualified counsel based on the responsible entity, users and applicable law before publication."
    ]
  }
];

function TermsPage() {
  const [expanded, setExpanded] = useState(
    sections.map((_, index) => index)
  );

  const toggleSection = (index) => {
    setExpanded((current) =>
      current.includes(index)
        ? current.filter((item) => item !== index)
        : [...current, index]
    );
  };

  return (
    <div className="terms-page">
      <SEO
        title="Terms and Conditions | ClinicFlow AI"
        description="Read the ClinicFlow AI draft terms, which are under development and not approved for production use."
      />
      <section className="terms-hero">
        <div className="terms-hero-icon">
          <FileText size={30} />
        </div>

        <span className="terms-eyebrow">
          PLATFORM GUIDELINES
        </span>

        <h1>Terms and Conditions</h1>

        <p>
          Draft terms for a project in development. They are not approved
          for production use or intended to replace a finalized agreement.
        </p>

        <span className="terms-effective">
          Development draft · Effective date to be determined
        </span>
      </section>

      <div className="terms-container">
        <div className="terms-notice">
          <ShieldCheck size={22} />
          <p>
            These terms are a development draft and have
            not yet been approved for production use.
          </p>
        </div>

        <div className="terms-intro">
          <h2>Welcome to ClinicFlow AI</h2>
          <p>
            These sections outline topics for final terms. The responsible
            organization, available features, privacy arrangements, contact
            details and applicable legal terms must be confirmed before
            publication.
          </p>
        </div>

        <div className="terms-sections">
          {sections.map((section, index) => {
            const isExpanded = expanded.includes(index);

            return (
              <article
                className="terms-card"
                key={section.title}
              >
                <button
                  type="button"
                  className="terms-card-header"
                  onClick={() => toggleSection(index)}
                  aria-expanded={isExpanded}
                  aria-controls={`terms-section-${index}`}
                >
                  <span>{section.title}</span>
                  <ChevronDown
                    size={20}
                    className={isExpanded ? "rotated" : ""}
                  />
                </button>

                <div
                  className="terms-card-content"
                  id={`terms-section-${index}`}
                  hidden={!isExpanded}
                >
                  {section.content.map((paragraph, i) => (
                    <p key={i}>{paragraph}</p>
                  ))}
                </div>
              </article>
            );
          })}
        </div>

        <div className="terms-footer-note">
          <h3>Need clarification?</h3>
          <p>
            Contact our team if you have questions about
            these terms or your use of ClinicFlow AI.
          </p>
          <Link to="/contact">Contact Support</Link>
        </div>
      </div>
    </div>
  );
}

export default TermsPage;
