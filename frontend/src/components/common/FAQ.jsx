
import { useState } from "react";
import { Plus, Minus, MessageCircle } from "lucide-react";

import "./FAQ.css";

const faqs = [
  {
    question: "What is ClinicFlow AI?",
    answer:
      "ClinicFlow AI is an AI-powered clinic management platform designed to connect patients, doctors, clinic staff and administrators through organized digital healthcare workflows.",
  },
  {
    question: "How can I book an appointment?",
    answer:
      "You will be able to explore doctors, check available appointment slots and submit a booking request through the patient portal. Booking confirmation depends on actual availability.",
  },
  {
    question: "Can I find doctors by medical specialty?",
    answer:
      "Yes. The platform is designed to let patients explore doctors using specialties such as Cardiology, Dermatology, Pediatrics, Neurology and other departments offered by the clinic.",
  },
  {
    question: "Can I access my medical records?",
    answer:
      "Registered patients will be able to access medical information and reports made available to them, subject to appropriate permissions and clinic policies.",
  },
  {
    question: "Is my healthcare information secure?",
    answer:
      "ClinicFlow AI is being designed with protected authentication, role-based access, permission checks and audit logging. Production security will depend on the completed implementation and operational safeguards.",
  },
  {
    question: "What does the AI assistant do?",
    answer:
      "The AI assistant is intended to help with clinic information and selected administrative or documentation tasks. It does not replace doctors, independently diagnose conditions or make treatment decisions.",
  },
];

function FAQ() {
  const [openIndex, setOpenIndex] = useState(0);

  const toggleFAQ = (index) => {
    setOpenIndex((currentIndex) =>
      currentIndex === index ? null : index
    );
  };

  return (
    <section className="faq-section" id="faq">
      <div className="container">

        {/* Heading */}
        <div className="faq-heading" data-reveal="up">
          <span className="faq-eyebrow">
            FREQUENTLY ASKED QUESTIONS
          </span>

          <h2>
            Got questions?
            <span> We've got answers.</span>
          </h2>

          <p>
            Find helpful information about ClinicFlow AI
            and its planned healthcare management features.
          </p>
        </div>

        {/* FAQ layout */}
        <div className="faq-layout">

          {/* Questions */}
          <div className="faq-list">
            {faqs.map((faq, index) => {
              const isOpen = openIndex === index;

              return (
                <article
                  className={`faq-item ${isOpen ? "is-open" : ""}`}
                  key={faq.question}
                >
                  <button
                    type="button"
                    className="faq-question"
                    onClick={() => toggleFAQ(index)}
                    aria-expanded={isOpen}
                    aria-controls={`faq-answer-${index}`}
                    id={`faq-question-${index}`}
                  >
                    <span>{faq.question}</span>

                    <span className="faq-toggle-icon">
                      {isOpen ? (
                        <Minus size={18} aria-hidden="true" />
                      ) : (
                        <Plus size={18} aria-hidden="true" />
                      )}
                    </span>
                  </button>

                  <div
                    className="faq-answer"
                    id={`faq-answer-${index}`}
                    role="region"
                    aria-labelledby={`faq-question-${index}`}
                    aria-hidden={!isOpen}
                  >
                    <div className="faq-answer-content">
                      <p>{faq.answer}</p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Contact panel */}
          <aside className="faq-contact-card" data-reveal="right">
            <div className="faq-contact-icon" aria-hidden="true">
              <MessageCircle size={25} />
            </div>

            <span className="faq-contact-label">
              NEED MORE HELP?
            </span>

            <h3>
              Still have questions?
            </h3>

            <p>
              Get in touch with our team to learn more
              about the ClinicFlow AI platform.
            </p>

            <a href="#contact" className="faq-contact-button">
              Contact Us
              <MessageCircle size={17} aria-hidden="true" />
            </a>

            <div className="faq-contact-decoration" aria-hidden="true"></div>
          </aside>

        </div>
      </div>
    </section>
  );
}

export default FAQ;
