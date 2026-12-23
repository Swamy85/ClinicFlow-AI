
import { ShieldCheck, LockKeyhole, FileText } from "lucide-react";
import { Link } from "react-router-dom";

import "./PrivacyPolicyPage.css";
import SEO from "../../components/common/SEO";

const policySections = [
  {
    id: "information",
    title: "1. Information We May Collect",
    content: [
      "Depending on the features used and the clinic's configuration, ClinicFlow AI may process personal information such as names, contact details, account information and appointment information.",
      "Healthcare-related information may include medical history, consultation notes, laboratory reports, prescriptions and other records entered or uploaded by authorized users.",
      "Technical information may include device details, browser information, security logs and application usage data where necessary for platform operation and security.",
    ],
  },
  {
    id: "usage",
    title: "2. How Information May Be Used",
    content: [
      "Information may be used to create and manage accounts, coordinate appointments, support clinic operations and provide authorized access to relevant healthcare records.",
      "Information may also be used for security monitoring, troubleshooting, service improvement and responding to enquiries.",
      "The actual purposes and legal grounds for processing will depend on the implemented features, the clinic's role and applicable law.",
    ],
  },
  {
    id: "healthcare",
    title: "3. Healthcare Information",
    content: [
      "Healthcare information requires particular care. Access should be restricted to authorized users according to their assigned roles, responsibilities and permissions.",
      "Patients should be able to understand how their information is used and how applicable consent and other legal requirements are handled.",
      "The platform is intended to support clinic workflows and does not independently establish a medical diagnosis or replace professional medical judgment.",
    ],
  },
  {
    id: "ai",
    title: "4. AI-Powered Features",
    content: [
      "Planned AI features may help answer clinic-related questions, summarize documentation and organize information for authorized users.",
      "Depending on the selected AI provider and implementation, submitted information may be processed by an external service provider. Such processing must be assessed and configured before the feature is enabled in production.",
      "AI-generated clinical summaries and explanations are intended as drafts for review by authorized healthcare professionals. They must not independently determine diagnoses or prescribe treatment.",
      "Real patient information must not be sent to an AI provider until appropriate privacy, security, contractual, consent and legal requirements have been reviewed and satisfied.",
    ],
  },
  {
    id: "sharing",
    title: "5. Information Sharing",
    content: [
      "Information may be made available to authorized clinic personnel when necessary for their assigned responsibilities.",
      "Service providers may process information on behalf of the platform or clinic where properly authorized and subject to appropriate safeguards.",
      "Information may also be disclosed where required or permitted by applicable law. The actual sharing arrangements must be documented before production use.",
    ],
  },
  {
    id: "security",
    title: "6. Data Security",
    content: [
      "ClinicFlow AI is being designed with security measures such as authentication, role-based access controls, protected application interfaces and audit logging.",
      "Security measures must be implemented, tested and maintained across the frontend, backend, database, file storage and third-party integrations.",
      "No internet-connected system can guarantee absolute security. Any production security statements must reflect safeguards that have actually been implemented.",
    ],
  },
  {
    id: "retention",
    title: "7. Data Retention",
    content: [
      "Personal and healthcare information should be retained only for appropriate purposes and in accordance with applicable legal, clinical and operational requirements.",
      "Retention and deletion periods must be established by the responsible clinic or organization and reflected in the production system.",
      "Backup copies and information held by authorized service providers must also be considered in retention and deletion procedures.",
    ],
  },
  {
    id: "rights",
    title: "8. Your Privacy Rights",
    content: [
      "Depending on applicable law and the circumstances of processing, individuals may have rights relating to access, correction, erasure, consent and grievance redressal.",
      "Requests should be directed through the contact and grievance channels designated by the responsible clinic or organization.",
      "The actual process, applicable exceptions and response timelines must be finalized before this policy is published.",
    ],
  },
  {
    id: "cookies",
    title: "9. Cookies and Technical Storage",
    content: [
      "The application may use cookies or similar technologies for authentication, security and essential application functionality.",
      "Any analytics, advertising or optional tracking technologies must be disclosed and configured appropriately before use.",
      "Cookie behavior and user controls will depend on the technologies actually deployed.",
    ],
  },
  {
    id: "updates",
    title: "10. Changes to This Policy",
    content: [
      "This policy may be updated when the platform's features, data processing arrangements or applicable legal requirements change.",
      "Material changes should be communicated through appropriate channels. The effective date of the published policy should be displayed clearly.",
    ],
  },
  {
    id: "india-framework",
    title: "11. India Privacy Framework",
    content: [
      "The Digital Personal Data Protection Act, 2023 and the Digital Personal Data Protection Rules, 2025 may be relevant to personal-data processing in India. Their application, phased commencement and requirements must be assessed for the actual service and processing activities before production use.",
      "This reference is informational and does not state or certify that ClinicFlow AI, a clinic, or any service provider complies with those laws. The responsible organization, applicable notices and consent or other lawful processing arrangements must be established with qualified Indian legal counsel.",
      "No ABDM integration, registration, certification or participation is represented by this draft. Any future ABDM connection would require separate technical, operational and legal review, including applicable consent and data-handling requirements.",
    ],
  },
];

function PrivacyPolicyPage() {
  return (
    <div className="privacy-page">
      <SEO
        title="Privacy Policy | ClinicFlow AI"
        description="Read the ClinicFlow AI privacy policy development draft and review the data-handling details that need confirmation before production."
      />

      {/* Hero */}
      <section className="privacy-hero">
        <div className="privacy-container">

          <div className="privacy-hero-icon">
            <ShieldCheck size={38} />
          </div>

          <span className="privacy-eyebrow">
            PRIVACY & DATA PROTECTION
          </span>

          <h1>
            Your privacy
            <span> matters to us.</span>
          </h1>

          <p>
            Learn how ClinicFlow AI is being designed to
            handle personal information and support
            responsible healthcare data management.
          </p>

          <div className="privacy-draft-label">
            Development draft · Not yet approved for production
          </div>

        </div>
      </section>

      {/* Policy content */}
      <section className="privacy-content">
        <div className="privacy-container privacy-layout">

          {/* Table of contents */}
          <aside className="privacy-sidebar">

            <h3>On this page</h3>

            <nav aria-label="Privacy policy sections">
              {policySections.map((section) => (
                <a key={section.id} href={`#${section.id}`}>
                  {section.title}
                </a>
              ))}
            </nav>

          </aside>

          {/* Main content */}
          <div className="privacy-document">

            <div className="privacy-document-intro">
              <FileText size={24} />

              <div>
                <h2>Privacy Policy</h2>

                <p>
                  Effective date: To be determined before publication.
                </p>
              </div>
            </div>

            <p className="privacy-introduction">
              This development draft describes intended practices, not a
              verified account of every live system. Public pages currently
              present product information and demonstration content; this
              draft does not establish that patient records, accounts, or
              enquiries are collected by this website. Confirm actual
              frontend, backend, hosting, logs, and vendor processing before
              publication. Do not submit real patient information through a
              development or demonstration experience.
            </p>

            {policySections.map((section) => (
              <article
                className="privacy-section"
                id={section.id}
                key={section.id}
              >

                <h2>{section.title}</h2>

                {section.content.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}

              </article>
            ))}

            <article className="privacy-section" id="india-sources">
              <h2>Official reference material</h2>
              <p>
                Consult the official text of the{" "}
                <a
                  href="https://www.indiacode.nic.in/indiacode/handle/123456789/22037?view_type=browse"
                  target="_blank"
                  rel="noreferrer"
                >
                  Digital Personal Data Protection Act, 2023
                </a>{" "}
                and the{" "}
                <a
                  href="https://www.meity.gov.in/documents/act-and-policies/digital-personal-data-protection-rules-2025-gDOxUjMtQWa?pageTitle=Digital-Personal-Data-Protection-Rules-2025"
                  target="_blank"
                  rel="noreferrer"
                >
                  Digital Personal Data Protection Rules, 2025
                </a>
                . These links are references only, not legal advice or a
                compliance statement.
              </p>
            </article>

            <article className="privacy-contact-section">
              <h2>12. Privacy Questions and Grievances</h2>

              <p>
                The responsible clinic or organization must
                provide a verified privacy contact and an
                appropriate grievance-redressal process.
              </p>

              <p>
                Before publication, the project owner must add the
                responsible organization, verified privacy and grievance
                contact details, and the applicable request process. No
                privacy contact has been configured for this development
                version.
              </p>

              <Link to="/contact">
                Visit contact page
              </Link>
            </article>

          </div>

        </div>
      </section>

      {/* Privacy note */}
      <section className="privacy-note">
        <div className="privacy-container">
          <LockKeyhole size={25} />

          <div>
            <h3>Privacy is part of the design.</h3>

            <p>
              Before production use, the responsible organization must
              verify the actual access controls, data-handling procedures,
              service providers, retention rules, and security safeguards.
            </p>
          </div>
        </div>
      </section>

    </div>
  );
}

export default PrivacyPolicyPage;
