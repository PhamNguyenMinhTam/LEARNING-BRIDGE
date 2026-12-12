import type { PropsWithChildren } from "react";

export function PlaceholderPage({
  title,
  children,
}: PropsWithChildren<{ title: string }>) {
  return (
    <section className="workspace-card">
      <h1>{title}</h1>
      <p className="text-secondary">In development</p>
      {children}
    </section>
  );
}
