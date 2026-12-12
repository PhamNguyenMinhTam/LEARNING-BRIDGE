import { useEffect, useState } from "react";
import { checkHealth, checkReadiness } from "../../services/health";

const backendMessages = {
  checking: "Checking API process.",
  connected: "API process reachable.",
  unavailable: "API process unreachable.",
};

const databaseMessages = {
  checking: "Checking database connectivity.",
  connected: "Database connected.",
  unavailable: "Database readiness unavailable.",
};

export function DevelopmentStatus() {
  const [status, setStatus] =
    useState<keyof typeof backendMessages>("checking");
  const [databaseStatus, setDatabaseStatus] =
    useState<keyof typeof databaseMessages>("checking");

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
    void checkReadiness(controller.signal).then(
      () => {
        if (!controller.signal.aborted) setDatabaseStatus("connected");
      },
      () => {
        if (!controller.signal.aborted) setDatabaseStatus("unavailable");
      },
    );
    return () => controller.abort();
  }, []);

  return (
    <section className="diagnostics" aria-labelledby="development-status">
      <h2 id="development-status">Development status</h2>
      <p>Frontend running.</p>
      <p role="status">{backendMessages[status]}</p>
      <p role="status">{databaseMessages[databaseStatus]}</p>
    </section>
  );
}
