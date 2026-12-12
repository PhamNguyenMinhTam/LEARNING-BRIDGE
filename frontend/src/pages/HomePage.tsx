import { Link } from "react-router";
import { DevelopmentStatus } from "../components/diagnostics/DevelopmentStatus";
import { PlaceholderPage } from "./PlaceholderPage";

export function HomePage() {
  return (
    <PlaceholderPage title="MINDORA learning platform">
      <p>Every mind, its own way to learn.</p>
      <nav aria-label="Workspaces" className="workspace-links">
        <Link className="button-link" to="/specialist">
          Specialist Workspace
        </Link>
        <Link className="button-link" to="/parent">
          Parent Workspace
        </Link>
        <Link className="button-link" to="/child">
          Child Learning Space
        </Link>
        <Link className="button-link" to="/admin">
          System Administration
        </Link>
      </nav>
      {import.meta.env.DEV && <DevelopmentStatus />}
    </PlaceholderPage>
  );
}
