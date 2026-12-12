import { useEffect, useState } from "react";
import { checkHealth } from "../../services/health";

const backendMessages = {
  checking: "Backend connection checking.",
  connected: "Backend connected.",
  unavailable: "Backend unavailable.",
};

export function DevelopmentStatus() {
  const [status, setStatus] =
    useState<keyof typeof backendMessages>("checking");

  useEffect(() => {
    const controller = new AbortController();
    void checkHealth(controller.signal).then(
      () => {
        if (!controller.signal.aborted) setStatus("connected");
      },
      () => {
        if (!controller.signal.aborted) setStatus("unavailable");
      },
    );
    return () => controller.abort();
  }, []);

  return (
    <section className="diagnostics" aria-labelledby="development-status">
      <h2 id="development-status">Development status</h2>
      <p>Frontend running.</p>
      <p role="status">{backendMessages[status]}</p>
    </section>
  );
}
