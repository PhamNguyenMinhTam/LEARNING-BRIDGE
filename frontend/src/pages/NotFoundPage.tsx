import { Link } from "react-router";

export function NotFoundPage() {
  return (
    <section className="workspace-card">
      <h1>Page not found</h1>
      <p>The requested address could not be found.</p>
      <Link className="button-link" to="/">
        Return to home
      </Link>
    </section>
  );
}
