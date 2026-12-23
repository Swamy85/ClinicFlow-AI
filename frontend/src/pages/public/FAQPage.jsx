
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import {
  Search,
  ChevronDown,
  MessageCircle,
  ShieldCheck,
  CalendarDays,
  UserRound,
} from "lucide-react";

import "./FAQPage.css";
import SEO from "../../components/common/SEO";

const categories = [
  {
    id: "all",
    label: "All questions",
    icon: <MessageCircle />,
  },
  {
    id: "general",
    label: "General",
    icon: <UserRound />,
  },
  {
    id: "appointments",
    label: "Appointments",
    icon: <CalendarDays />,
  },
  {
    id: "patients",
    label: "Patients",
    icon: <UserRound />,
  },
  {
    id: "security",
    label: "Security",
    icon: <ShieldCheck />,
  },
];

const questions = [
  {
    id: 1,
    category: "general",
    question: "What is ClinicFlow AI?",
    answer:
      "ClinicFlow AI is a proposed clinic management platform designed to connect patients, doctors and clinic teams through digital healthcare workflows.",
  },
  {
    id: 2,
    category: "general",
    question: "Who can use ClinicFlow AI?",
    answer:
      "The platform is designed for patients, doctors, clinic staff and administrators. Each user will have access to features according to their assigned role and permissions.",
  },
  {
    id: 3,
    category: "general",
    question: "What services does the platform support?",
    answer:
      "Planned capabilities include patient management, doctor management, appointments, consultations, laboratory workflows, billing, pharmacy operations and AI-assisted features.",
  },
  {
    id: 4,
    category: "appointments",
    question: "How can I book an appointment?",
    answer:
      "The planned patient workflow allows users to explore doctors, view their profiles and request an appointment. Actual appointment booking will become available after the booking functionality is implemented.",
  },
  {
    id: 5,
    category: "appointments",
    question: "Can I cancel or reschedule an appointment?",
    answer:
      "Appointment cancellation and rescheduling are planned features. Their availability and applicable rules will depend on the clinic's configuration.",
  },
  {
    id: 6,
    category: "appointments",
    question: "Can I see a doctor's availability?",
    answer:
      "Doctor schedules and availability are planned platform features. The current demonstration profiles do not contain live availability information.",
  },
  {
    id: 7,
    category: "patients",
    question: "Can patients access their medical records?",
    answer:
      "The platform is designed to support authorized access to patient medical records. Access will depend on authentication, permissions and applicable patient-consent requirements.",
  },
  {
    id: 8,
    category: "patients",
    question: "Can I view my laboratory reports?",
    answer:
      "Laboratory report access is a planned patient portal capability. Reports will only be available when uploaded and authorized through the clinic workflow.",
  },
  {
    id: 9,
    category: "security",
    question: "How will ClinicFlow AI protect patient information?",
    answer:
      "The platform is being designed with authentication, role-based permissions, controlled access and security safeguards. Actual protection depends on the completed implementation, deployment and operational controls.",
  },
  {
    id: 10,
    category: "security",
    question: "Does the AI assistant diagnose medical conditions?",
    answer:
      "No. The planned AI assistant is intended to support clinic information and administrative workflows. It is not a substitute for professional medical diagnosis or treatment.",
  },
];

function FAQPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [openQuestion, setOpenQuestion] = useState(null);

  const filteredQuestions = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();

    return questions.filter((item) => {
      const matchesCategory =
        activeCategory === "all" ||
        item.category === activeCategory;

      const matchesSearch =
        item.question.toLowerCase().includes(normalizedSearch) ||
        item.answer.toLowerCase().includes(normalizedSearch);

      return matchesCategory && matchesSearch;
    });
  }, [searchTerm, activeCategory]);

  function handleCategoryChange(category) {
    setActiveCategory(category);
    setOpenQuestion(null);
  }

  function handleSearchChange(event) {
    setSearchTerm(event.target.value);
    setOpenQuestion(null);
  }

  return (
    <div className="faq-page">
      <SEO
        title="Frequently Asked Questions | ClinicFlow AI"
        description="Find answers to frequently asked questions about ClinicFlow AI and its clinic management features."
      />

      {/* Hero */}
      <section className="faq-page-hero">
        <div className="faq-page-container">

          <span className="faq-page-eyebrow">
            HELP & SUPPORT
          </span>

          <h1>
            Frequently asked
            <span> questions.</span>
          </h1>

          <p>
            Find answers to common questions about ClinicFlow AI,
            its planned features and healthcare workflows.
          </p>

          <div className="faq-search">
            <Search size={21} />

            <input
              type="search"
              placeholder="Search for a question..."
              value={searchTerm}
              onChange={handleSearchChange}
              aria-label="Search frequently asked questions"
            />
          </div>

        </div>
      </section>

      {/* FAQ Content */}
      <section className="faq-page-content">
        <div className="faq-page-container">

          <div className="faq-page-heading">
            <span className="faq-page-eyebrow">
              FIND YOUR ANSWERS
            </span>

            <h2>How can we help you?</h2>
          </div>

          {/* Categories */}
          <div
            className="faq-categories"
            role="group"
            aria-label="FAQ categories"
          >
            {categories.map((category) => (
              <button
                type="button"
                key={category.id}
                className={
                  activeCategory === category.id
                    ? "faq-category active"
                    : "faq-category"
                }
                onClick={() => handleCategoryChange(category.id)}
                aria-pressed={activeCategory === category.id}
              >
                {category.icon}
                <span>{category.label}</span>
              </button>
            ))}
          </div>

          {/* Questions */}
          <div className="faq-questions">

            {filteredQuestions.length > 0 ? (
              filteredQuestions.map((item) => {
                const isOpen = openQuestion === item.id;

                return (
                  <article
                    className={`faq-question-card ${
                      isOpen ? "open" : ""
                    }`}
                    key={item.id}
                  >

                    <h3>
                      <button
                        type="button"
                        className="faq-question-button"
                        onClick={() =>
                          setOpenQuestion(
                            isOpen ? null : item.id
                          )
                        }
                        aria-expanded={isOpen}
                        aria-controls={`faq-answer-${item.id}`}
                      >
                        <span>{item.question}</span>

                        <ChevronDown
                          size={21}
                          className="faq-chevron"
                        />
                      </button>
                    </h3>

                    <div
                      className="faq-page-answer"
                      id={`faq-answer-${item.id}`}
                      hidden={!isOpen}
                    >
                        <p>{item.answer}</p>
                    </div>

                  </article>
                );
              })
            ) : (
              <div className="faq-no-results">
                <Search size={38} />

                <h3>No matching questions</h3>

                <p>
                  Try another search term or choose a different category.
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm("");
                    setActiveCategory("all");
                    setOpenQuestion(null);
                  }}
                >
                  Clear filters
                </button>
              </div>
            )}

          </div>

        </div>
      </section>

      {/* Support CTA */}
      <section className="faq-support">
        <div className="faq-page-container">

          <div className="faq-support-card">

            <div className="faq-support-icon">
              <MessageCircle size={36} />
            </div>

            <h2>Still have questions?</h2>

            <p>
              Visit our contact page to explore the enquiry options
              available for ClinicFlow AI.
            </p>

            <Link to="/contact">
              Contact us
            </Link>

          </div>

        </div>
      </section>

    </div>
  );
}

export default FAQPage;
