import { WorkspaceShell } from "./WorkspaceShell";

export function AdminLayout() {
  return (
    <WorkspaceShell
      navigation={[
        { to: "/", label: "Home" },
        { to: "/admin", label: "Administration" },
      ]}
    />
  );
}
