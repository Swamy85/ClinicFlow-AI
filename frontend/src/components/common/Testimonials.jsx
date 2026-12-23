
import {
  Quote,
  Heart,
} from "lucide-react";

import "./Testimonials.css";

const testimonials = [
  {
    id: 1,
    name: "Ananya Rao",
    role: "Demonstration patient",
    image:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80",
    feedback:
      "The appointment booking experience felt simple and organized. I could explore the available doctors and understand the booking process easily.",
  },
  {
    id: 2,
    name: "Arjun Mehta",
    role: "Demonstration patient",
    image:
      "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=150&q=80",
    feedback:
      "Having appointments and healthcare information together in one place makes the overall clinic experience easier to navigate.",
  },
  {
    id: 3,
    name: "Priya Sharma",
    role: "Demonstration patient",
    image:
      "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=150&q=80",
    feedback:
      "The platform concept is easy to understand. I especially like the idea of keeping appointments and medical records organized.",
  },
];

function Testimonials() {
  return (
    <section className="testimonials-section" id="testimonials">
      <div className="container">

        {/* Heading */}
        <div className="testimonials-heading" data-reveal="up">
          <span className="testimonials-eyebrow">
            WHAT PEOPLE SAY
          </span>

          <h2>
            A more connected
            <span> healthcare experience.</span>
          </h2>

          <p>
            Discover how a connected digital healthcare
            experience can make everyday clinic interactions
            easier to navigate.
          </p>
        </div>

        {/* Featured banner */}
        <div className="testimonial-featured" data-reveal="left">
          <div className="testimonial-featured-icon" aria-hidden="true">
            <Heart size={26} />
          </div>

          <div>
            <h3>Healthcare should feel connected.</h3>
            <p>
              Every interaction matters, from discovering
              a doctor to managing healthcare information.
            </p>
          </div>

          <Quote className="testimonial-featured-quote" size={70} aria-hidden="true" />
        </div>

        {/* Testimonial cards */}
        <div className="testimonials-grid">
          {testimonials.map((testimonial, index) => (
            <article
              className="testimonial-card"
              key={testimonial.id}
              data-reveal="up"
              data-reveal-delay={String((index % 4) + 1)}
            >
              <div className="testimonial-card-top">
                <Quote size={23} aria-hidden="true" />
                <span>Sample feedback</span>
              </div>

              <blockquote className="testimonial-feedback">
                {testimonial.feedback}
              </blockquote>

              <div className="testimonial-divider"></div>

              <div className="testimonial-author">
                <img
                  src={testimonial.image}
                  alt={`Illustrative avatar for ${testimonial.name}`}
                  loading="lazy"
                />

                <div>
                  <h4>{testimonial.name}</h4>
                  <span>{testimonial.role}</span>
                </div>
              </div>
            </article>
          ))}
        </div>

        <p className="testimonials-disclaimer">
          All testimonials shown are fictional examples for
          demonstration purposes. They are not actual patient reviews.
        </p>

      </div>
    </section>
  );
}

export default Testimonials;
