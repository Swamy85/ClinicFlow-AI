import Hero from "./components/common/Hero";
import About from "./components/common/About";
import Services from "./components/common/Services";
import Specialties from "./components/common/Specialties";
import FeaturedDoctors from "./components/common/FeaturedDoctors";
import HowItWorks from "./components/common/HowItWorks";
import Features from "./components/common/Features";
import Testimonials from "./components/common/Testimonials";
import FAQ from "./components/common/FAQ";
import Contact from "./components/common/Contact";
import SEO from "./components/common/SEO";
import useScrollReveal from "./hooks/useScrollReveal";

function App() {
  useScrollReveal();

  return (
    <>
      <SEO
        title="ClinicFlow AI | Smarter Clinic Management"
        description="Discover ClinicFlow AI, a modern clinic management platform designed to simplify appointments, patient management and healthcare operations."
      />
      <Hero />
      <About />
      <Services />
      <Specialties />
      <FeaturedDoctors />
      <HowItWorks />
      <Features />
      <Testimonials />
      <FAQ />
      <Contact />
    </>
  );
}

export default App;
