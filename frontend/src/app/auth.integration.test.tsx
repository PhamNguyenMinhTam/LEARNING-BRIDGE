// @vitest-environment jsdom
// @vitest-environment-options {"url":"http://localhost:5185"}
import { once } from "node:events";
import { transferableAbortController } from "node:util";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { config } from "dotenv";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { expect, it, vi } from "vitest";
import { createApp } from "../../../backend/src/app";
import { databaseOptions } from "../../../backend/src/config/database";
import { readEnv } from "../../../backend/src/config/env";
import { verifyTarget } from "../../../backend/src/database/admin";
import { createDatabasePool } from "../../../backend/src/database/pool";
import { inTransaction } from "../../../backend/src/database/transaction";

it.skipIf(process.env.RUN_AUTH_DB_TESTS !== "1")(
  "registers, logs in, reloads a role workspace and logs out through real Axios, Express and MySQL",
  async () => {
    vi.stubGlobal(
      "AbortController",
      class {
        constructor() {
          return transferableAbortController();
        }
      },
    );
    const source: NodeJS.ProcessEnv = {};
    config({
      path: resolve("backend/.env.test"),
      processEnv: source as Record<string, string>,
      quiet: true,
    });
    const options = databaseOptions(source);
    if (
      source.NODE_ENV !== "test" ||
      options.database !== "mindora_test" ||
      !["localhost", "127.0.0.1", "::1"].includes(options.host ?? "")
    )
      throw new Error("Configure the dedicated local mindora_test database.");
    const pool = createDatabasePool(options);
    const email = "browser-test-" + randomUUID() + "@mindora.invalid";
    const password = "Synthetic integration passphrase";
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    let server: ReturnType<ReturnType<typeof createApp>["listen"]> | undefined;
    let verified = false;
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    try {
      await inTransaction(pool, (connection) =>
        verifyTarget(connection, "mindora_test", "test"),
      );
      verified = true;
      server = createApp(
        readEnv({ NODE_ENV: "test", FRONTEND_URL: location.origin }),
        undefined,
        pool,
      ).listen(0, "localhost");
      await once(server, "listening");
      const address = server.address();
      if (!address || typeof address === "string")
        throw new Error("Expected a loopback listener.");
      vi.stubEnv(
        "VITE_API_BASE_URL",
        "http://localhost:" + address.port + "/api/v1",
      );
      const { AuthProvider } = await import("../modules/auth/AuthProvider");
      const { routes } = await import("./router");
      const { apiClient } = await import("../services/api-client");
      const router = createMemoryRouter(routes, {
        initialEntries: ["/register"],
      });
      await act(async () =>
        root.render(
          <AuthProvider key="initial">
            <RouterProvider router={router} />
          </AuthProvider>,
        ),
      );
      async function heading(text: string) {
        for (let attempt = 0; attempt < 100; attempt += 1) {
          await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 20));
          });
          if (container.querySelector("h1")?.textContent === text) return;
        }
        expect(container.querySelector("h1")?.textContent).toBe(text);
      }
      const field = (name: string) =>
        container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
      const submit = () =>
        act(async () => {
          container
            .querySelector("form")!
            .dispatchEvent(
              new Event("submit", { bubbles: true, cancelable: true }),
            );
        });

      await heading("Create account");
      field("displayName").value = "Synthetic Browser User";
      field("email").value = email;
      field("password").value = password;
      field("confirmation").value = password;
      container.querySelector<HTMLInputElement>('[value="PARENT"]')!.checked =
        true;
      await submit();
      await heading("Log in");
      expect(container.textContent).toContain("Account created");
      field("email").value = email;
      field("password").value = password;
      await submit();
      await heading("Parent overview");
      expect(container.textContent).toContain("Synthetic Browser User");

      await act(async () =>
        root.render(
          <AuthProvider key="reload">
            <RouterProvider router={router} />
          </AuthProvider>,
        ),
      );
      await heading("Parent overview");
      await act(async () => {
        await router.navigate("/admin");
      });
      await heading("Parent overview");
      expect(router.state.location.pathname).toBe("/parent");

      await act(async () => container.querySelector("button")!.click());
      await heading("Log in");
      await act(async () => {
        await expect(apiClient.get("/auth/me")).rejects.toMatchObject({
          response: { status: 401 },
        });
      });
    } finally {
      await act(async () => root.unmount());
      container.remove();
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
      try {
        if (server)
          await new Promise<void>((resolve, reject) =>
            server!.close((error) => (error ? reject(error) : resolve())),
          );
        if (verified)
          await inTransaction(pool, async (connection) => {
            await connection.execute(
              "DELETE a FROM activity_events a JOIN users u ON u.id = a.actor_id WHERE u.email_normalized = ?",
              [email],
            );
            await connection.execute(
              "DELETE s FROM auth_sessions s JOIN users u ON u.id = s.user_id WHERE u.email_normalized = ?",
              [email],
            );
            await connection.execute(
              "DELETE FROM users WHERE email_normalized = ?",
              [email],
            );
          });
      } finally {
        await pool.end();
      }
    }
  },
  15000,
);
