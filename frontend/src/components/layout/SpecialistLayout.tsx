import { WorkspaceShell } from "./WorkspaceShell";

export function SpecialistLayout() {
  return (
    <WorkspaceShell
      navigation={[
        { to: "/", label: "Home" },
        { to: "/specialist", label: "Specialist" },
      ]}
    />
  );
}
