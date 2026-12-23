
import { useState } from "react";

import {
  Mail,
  Phone,
  MapPin,
  Clock,
  Send,
  CheckCircle2,
  MessageCircle,
} from "lucide-react";

import "./ContactPage.css";
import SEO from "../../components/common/SEO";

const contactDetails = [
  {
    icon: <Mail />,
    title: "Email",
    value: "Clinic email to be configured",
    description: "For general enquiries",
  },
  {
    icon: <Phone />,
    title: "Phone",
    value: "Clinic phone to be configured",
    description: "For appointment-related enquiries",
  },
  {
    icon: <MapPin />,
    title: "Location",
    value: "Clinic address to be configured",
    description: "Actual clinic location will appear here",
  },
];

function ContactPage() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    subject: "",
    message: "",
  });

  const [isSubmitted, setIsSubmitted] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));

    if (isSubmitted) {
      setIsSubmitted(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();

    // Frontend demonstration only.
    // No message is sent or stored.

    setIsSubmitted(true);

    setFormData({
      name: "",
      email: "",
      subject: "",
      message: "",
    });
  }

  return (
    <div className="contact-page">
      <SEO
        title="Contact Us | ClinicFlow AI"
        description="View ClinicFlow AI contact information and the development-stage enquiry options."
      />

      {/* Hero */}
      <section className="contact-page-hero">
        <div className="contact-page-container">

          <span className="contact-page-eyebrow">
            GET IN TOUCH
          </span>

          <h1>
            We're here to
            <span> help you connect.</span>
          </h1>

          <p>
            Have questions about ClinicFlow AI?
            Send us an enquiry and explore how our
            platform is designed to support clinic operations.
          </p>

        </div>
      </section>

      {/* Contact Information */}
      <section className="contact-information">
        <div className="contact-page-container">

          <div className="contact-section-heading">
            <span className="contact-page-eyebrow">
              CONTACT INFORMATION
            </span>

            <h2>Let's start a conversation</h2>

            <p>
              Contact information displayed below is
              placeholder content for this demonstration.
            </p>
          </div>

          <div className="contact-information-grid">

            {contactDetails.map((item) => (
              <article
                className="contact-information-card"
                key={item.title}
              >

                <div className="contact-information-icon">
                  {item.icon}
                </div>

                <h3>{item.title}</h3>

                <p className="contact-information-value">
                  {item.value}
                </p>

                <span>{item.description}</span>

              </article>
            ))}

          </div>

        </div>
      </section>

      {/* Contact Form */}
      <section className="contact-form-section">
        <div className="contact-page-container contact-form-grid">

          <div className="contact-form-intro">

            <span className="contact-page-eyebrow">
              SEND AN ENQUIRY
            </span>

            <h2>
              We'd love to hear from you.
            </h2>

            <p>
              Use the enquiry form to share general
              questions about the ClinicFlow AI platform.
            </p>

            <div className="contact-form-note">
              <MessageCircle size={24} />

              <div>
                <strong>Have a question?</strong>

                <p>
                  Our enquiry workflow will be connected
                  to a backend service in a later phase.
                </p>
              </div>
            </div>

            <div className="contact-hours-card">
              <Clock size={23} />

              <div>
                <strong>Clinic operating hours</strong>

                <p>
                  Operating hours will be configured
                  by the clinic administrator.
                </p>
              </div>
            </div>

          </div>

          <div className="contact-form-card">

            {isSubmitted ? (
              <div
                className="contact-success"
                role="status"
                aria-live="polite"
              >
                <CheckCircle2 size={55} />

                <h3>Form validation successful!</h3>

                <p>
                  Your enquiry passed frontend validation.
                  No message has been sent or stored.
                  Backend submission will be implemented later.
                </p>

                <button
                  type="button"
                  onClick={() => setIsSubmitted(false)}
                >
                  Submit another enquiry
                </button>
              </div>
            ) : (
              <>
                <h3>Send us a message</h3>

                <p className="contact-form-subtitle">
                  Fill in the details below.
                </p>

                <form onSubmit={handleSubmit}>

                  <div className="contact-form-field">
                    <label htmlFor="contact-name">
                      Full name
                    </label>

                    <input
                      id="contact-name"
                      type="text"
                      name="name"
                      placeholder="Enter your full name"
                      value={formData.name}
                      onChange={handleChange}
                      minLength={2}
                      maxLength={80}
                      autoComplete="name"
                      required
                    />
                  </div>

                  <div className="contact-form-field">
                    <label htmlFor="contact-email">
                      Email address
                    </label>

                    <input
                      id="contact-email"
                      type="email"
                      name="email"
                      placeholder="Enter your email"
                      value={formData.email}
                      onChange={handleChange}
                      maxLength={254}
                      autoComplete="email"
                      required
                    />
                  </div>

                  <div className="contact-form-field">
                    <label htmlFor="contact-subject">
                      Subject
                    </label>

                    <input
                      id="contact-subject"
                      type="text"
                      name="subject"
                      placeholder="What is your enquiry about?"
                      value={formData.subject}
                      onChange={handleChange}
                      minLength={3}
                      maxLength={120}
                      required
                    />
                  </div>

                  <div className="contact-form-field">
                    <label htmlFor="contact-message">
                      Message
                    </label>

                    <textarea
                      id="contact-message"
                      name="message"
                      placeholder="Write your general enquiry..."
                      rows="5"
                      value={formData.message}
                      onChange={handleChange}
                      minLength={10}
                      maxLength={1500}
                      required
                    />
                  </div>

                  <p className="contact-privacy-note">
                    Do not enter medical records, symptoms,
                    passwords or other sensitive personal information.
                  </p>

                  <button
                    type="submit"
                    className="contact-submit-button"
                  >
                    Submit enquiry
                    <Send size={17} />
                  </button>

                </form>
              </>
            )}

          </div>

        </div>
      </section>

    </div>
  );
}

export default ContactPage;
