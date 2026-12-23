import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import SEO from "../../components/common/SEO";
import "./NotFoundPage.css";

function NotFoundPage() {
  return (
    <section className="not-found-page" aria-labelledby="not-found-title">
      <SEO
        title="Page Not Found | ClinicFlow AI"
        description="The requested ClinicFlow AI page could not be found."
        robots="noindex,follow"
      />
      <div className="not-found-page__content">
        <p className="not-found-page__code">404</p>
        <h1 id="not-found-title">Page not found</h1>
        <p>We couldn’t find the page you requested.</p>
        <Link to="/">
          <ArrowLeft size={18} aria-hidden="true" />
          Return to ClinicFlow AI
        </Link>
      </div>
    </section>
  );
}

export default NotFoundPage;
