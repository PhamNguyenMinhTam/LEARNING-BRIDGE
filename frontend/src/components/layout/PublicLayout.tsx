import { WorkspaceShell } from "./WorkspaceShell";

export function PublicLayout() {
  return (
    <WorkspaceShell
      navigation={[
        { to: "/", label: "Home" },
        { to: "/login", label: "Log in" },
        { to: "/register", label: "Register" },
      ]}
    />
  );
}
