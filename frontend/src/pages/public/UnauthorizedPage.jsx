
import { Link } from "react-router-dom";

function UnauthorizedPage() {
  return (
    <main className="unauthorized-page">
      <div className="unauthorized-page__content">
        <span>403</span>

        <h1>Access Restricted</h1>

        <p>
          You don't have permission to access this page.
          Please contact your clinic administrator if you
          believe this is a mistake.
        </p>

        <Link to="/">
          Return to Homepage
        </Link>
      </div>
    </main>
  );
}

export default UnauthorizedPage;
