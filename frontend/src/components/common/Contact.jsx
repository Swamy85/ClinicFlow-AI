
import { useState } from "react";
import {
  Mail,
  Phone,
  MapPin,
  Clock,
  Send,
  CheckCircle2,
} from "lucide-react";

import "./Contact.css";

function Contact() {
  const [isSubmitted, setIsSubmitted] = useState(false);

  const handleSubmit = (event) => {
    event.preventDefault();

    // Frontend demonstration only.
    // Backend email/message submission will be implemented later.
    setIsSubmitted(true);
    event.currentTarget.reset();
  };

  return (
    <section className="contact-section" id="contact">
      <div className="container">

        {/* Heading */}
        <div className="contact-heading" data-reveal="up">
          <span className="contact-eyebrow">
            GET IN TOUCH
          </span>

          <h2>
            Let's start a
            <span> conversation.</span>
          </h2>

          <p>
            Have questions about ClinicFlow AI?
            Send us a message and explore how our platform
            can support connected clinic workflows.
          </p>
        </div>

        {/* Contact layout */}
        <div className="contact-layout">

          {/* Contact information */}
          <div className="contact-info" data-reveal="left">

            <span className="contact-info-label">
              CONTACT INFORMATION
            </span>

            <h3>
              We're here to help you.
            </h3>

            <p className="contact-info-description">
              Reach out for platform enquiries, clinic
              information or general assistance.
            </p>

            <div className="contact-info-list">

              <div className="contact-info-item">
                <div className="contact-info-icon" aria-hidden="true">
                  <Mail size={20} />
                </div>

                <div>
                  <h4>Email</h4>
                  <p>Clinic email to be configured</p>
                </div>
              </div>

              <div className="contact-info-item">
                <div className="contact-info-icon" aria-hidden="true">
                  <Phone size={20} />
                </div>

                <div>
                  <h4>Phone</h4>
                  <p>Clinic phone number to be configured</p>
                </div>
              </div>

              <div className="contact-info-item">
                <div className="contact-info-icon" aria-hidden="true">
                  <MapPin size={20} />
                </div>

                <div>
                  <h4>Location</h4>
                  <p>Clinic address to be configured</p>
                </div>
              </div>

              <div className="contact-info-item">
                <div className="contact-info-icon" aria-hidden="true">
                  <Clock size={20} />
                </div>

                <div>
                  <h4>Working Hours</h4>
                  <p>Clinic operating hours to be configured</p>
                </div>
              </div>

            </div>

            <div className="contact-info-footer">
              <span>CLINICFLOW AI</span>
              <p>Connected healthcare. Simplified workflows.</p>
            </div>

          </div>

          {/* Contact form */}
          <div className="contact-form-wrapper" data-reveal="right">

            <div className="contact-form-heading">
              <h3>Send us a message</h3>
              <p>Fill in the details below to get started.</p>
            </div>

            {isSubmitted ? (
              <div className="contact-success" role="status">
                <CheckCircle2 size={45} aria-hidden="true" />

                <h3>Thank you!</h3>

                <p>
                  Your form passed the frontend demonstration
                  successfully. No message has been sent or stored.
                </p>

                <button
                  type="button"
                  onClick={() => setIsSubmitted(false)}
                >
                  Send another message
                </button>
              </div>
            ) : (
              <form
                className="contact-form"
                onSubmit={handleSubmit}
              >

                <div className="contact-form-row">

                  <div className="contact-field">
                    <label htmlFor="contact-name">
                      Full Name <span aria-hidden="true">*</span>
                    </label>

                    <input
                      type="text"
                      id="contact-name"
                      name="name"
                      placeholder="Enter your name"
                      autoComplete="name"
                      minLength={2}
                      maxLength={80}
                      required
                    />
                  </div>

                  <div className="contact-field">
                    <label htmlFor="contact-email">
                      Email Address <span aria-hidden="true">*</span>
                    </label>

                    <input
                      type="email"
                      id="contact-email"
                      name="email"
                      placeholder="Enter your email"
                      autoComplete="email"
                      maxLength={254}
                      required
                    />
                  </div>

                </div>

                <div className="contact-field">
                  <label htmlFor="contact-subject">
                    Subject <span aria-hidden="true">*</span>
                  </label>

                  <input
                    type="text"
                    id="contact-subject"
                    name="subject"
                    placeholder="What is your enquiry about?"
                    maxLength={120}
                    required
                  />
                </div>

                <div className="contact-field">
                  <label htmlFor="contact-message">
                    Message <span aria-hidden="true">*</span>
                  </label>

                  <textarea
                    id="contact-message"
                    name="message"
                    placeholder="Write your message here..."
                    rows="5"
                    minLength={10}
                    maxLength={2000}
                    required
                  ></textarea>
                </div>

                <button
                  type="submit"
                  className="contact-submit-button"
                >
                  Send Message
                  <Send size={18} aria-hidden="true" />
                </button>

                <p className="contact-form-note">
                  This is a frontend demo. Message delivery
                  will be implemented through the backend later.
                  Please do not enter private medical information.
                </p>

              </form>
            )}

          </div>

        </div>
      </div>
    </section>
  );
}

export default Contact;
