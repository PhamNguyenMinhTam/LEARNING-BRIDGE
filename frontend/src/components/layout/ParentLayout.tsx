import { WorkspaceShell } from "./WorkspaceShell";

export function ParentLayout() {
  return (
    <WorkspaceShell
      navigation={[
        { to: "/", label: "Home" },
        { to: "/parent", label: "Parent" },
      ]}
    />
  );
}
