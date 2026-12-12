import { NavLink, Outlet } from "react-router";

type NavigationItem = { to: string; label: string };

export function WorkspaceShell({
  navigation = [],
}: {
  navigation?: NavigationItem[];
}) {
  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className="site-header">
        <div className="site-header-inner">
          <span className="wordmark">MINDORA</span>
          {navigation.length > 0 && (
            <nav aria-label="Main navigation">
              {navigation.map(({ to, label }) => (
                <NavLink end key={to} to={to}>
                  {label}
                </NavLink>
              ))}
            </nav>
          )}
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
    </>
  );
}
