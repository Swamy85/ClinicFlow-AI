
import {
  ArrowRight,
  CalendarDays,
  ShieldCheck,
  Sparkles,
  Activity,
  Clock3,
  ArrowUpRight,
} from "lucide-react";
import "./Hero.css";

const trustItems = [
  {
    icon: ShieldCheck,
    label: "Patient-focused experience",
  },
  {
    icon: Clock3,
    label: "Simplified clinic workflows",
  },
];

const highlights = [
  {
    icon: CalendarDays,
    title: "Appointments",
    description: "A simpler booking experience",
  },
  {
    icon: Activity,
    title: "Connected care",
    description: "Organized healthcare workflows",
  },
  {
    icon: Sparkles,
    title: "AI assistance",
    description: "Intelligent administrative support",
  },
];

function Hero() {
  return (
    <section className="hero-section" id="home">
      <div className="hero-background-glow hero-background-glow--one" />
      <div className="hero-background-glow hero-background-glow--two" />

      <div className="container hero-container">
        {/* LEFT CONTENT */}
        <div className="hero-content">
          <div className="hero-eyebrow">
            <span className="hero-eyebrow-icon">
              <Sparkles size={14} />
            </span>

            <span>THE FUTURE OF CLINIC MANAGEMENT</span>
          </div>

          <h1>
            Healthcare
            <br />
            <span>flows better</span>
            <br />
            with intelligence.
          </h1>

          <p className="hero-description">
            Bring patients, doctors and clinic operations
            together with a smarter healthcare management
            experience. Simplify everyday workflows and
            create more connected care journeys.
          </p>

          {/* CALL TO ACTION */}
          <div className="hero-actions">
            <a href="#contact" className="hero-primary-btn">
              Explore ClinicFlow AI
              <ArrowRight size={18} />
            </a>

            <a href="#services" className="hero-secondary-btn">
              Discover our platform
              <ArrowUpRight size={17} />
            </a>
          </div>

          {/* TRUST INDICATORS */}
          <div className="hero-trust">
            {trustItems.map((item) => {
              const Icon = item.icon;

              return (
                <div className="hero-trust-item" key={item.label}>
                  <span className="hero-trust-icon">
                    <Icon size={16} />
                  </span>
                  <span>{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT VISUAL */}
        <div className="hero-visual">
          <div className="hero-visual-orbit" />

          <div className="hero-image-wrapper">
            <img
              src="/User%20attachment.png"
              alt="Modern healthcare clinic reception and waiting area"
              className="hero-image"
              fetchPriority="high"
            />

            <div className="hero-image-overlay" />

            <div className="hero-image-caption">
              <span className="hero-caption-indicator" />
              <span>CONNECTED HEALTHCARE EXPERIENCE</span>
            </div>
          </div>

          <div className="hero-decoration hero-decoration--top" />
          <div className="hero-decoration hero-decoration--bottom" />
        </div>
      </div>

      {/* BOTTOM HIGHLIGHTS */}
      <div className="container hero-highlights">
        <div className="hero-highlights-intro">
          <span>ONE CONNECTED PLATFORM</span>
          <h2>Designed for modern healthcare.</h2>
        </div>

        <div className="hero-highlights-grid">
          {highlights.map((item) => {
            const Icon = item.icon;

            return (
              <div className="hero-highlight" key={item.title}>
                <div className="hero-highlight-icon">
                  <Icon size={20} />
                </div>

                <div>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default Hero;
