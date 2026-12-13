import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { config } from "dotenv";
import newman from "newman";
import { createApp } from "../backend/src/app.js";
import { readEnv } from "../backend/src/config/env.js";
import { databaseOptions } from "../backend/src/config/database.js";
import { createDatabasePool } from "../backend/src/database/pool.js";
import { inTransaction } from "../backend/src/database/transaction.js";
import { verifyTarget } from "../backend/src/database/admin.js";
import { createAuthService } from "../backend/src/modules/auth/auth.service.js";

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
  throw new Error("Dedicated local mindora_test required");
const pool = createDatabasePool(options);
await inTransaction(pool, (c) => verifyTarget(c, "mindora_test", "test"));
const env = readEnv({
  NODE_ENV: "test",
  FRONTEND_URL: "http://localhost:5185",
});
const auth = createAuthService(pool, env.auth);
const prefix = `postman-${randomUUID()}`,
  password = "Synthetic testing password 123";
const parentEmail = `${prefix}.parent@mindora.invalid`,
  specialistEmail = `${prefix}.specialist@mindora.invalid`;
let server: ReturnType<ReturnType<typeof createApp>["listen"]> | undefined;
try {
  await auth.register({
    email: parentEmail,
    password,
    displayName: "Synthetic Parent",
    role: "PARENT",
  });
  const specialist = await auth.register({
    email: specialistEmail,
    password,
    displayName: "Synthetic Specialist",
    role: "SPECIALIST",
  });
  server = createApp(env, undefined, pool).listen(0, "localhost");
  await new Promise<void>((resolve) => server!.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Missing API port");
  const collection = JSON.parse(
    await readFile(
      "docs/api/postman/mindora-step06.postman_collection.json",
      "utf8",
    ),
  );
  const item = (name: string) => {
    const found = collection.item.find(
      (entry: { name: string }) => entry.name === name,
    );
    if (!found) throw new Error(`Missing collection item: ${name}`);
    return structuredClone(found);
  };
  const login = (email: string) => {
    const result = item("Login");
    result.event.push({
      listen: "prerequest",
      script: {
        type: "text/javascript",
        exec: [`pm.environment.set('email', ${JSON.stringify(email)});`],
      },
    });
    return result;
  };
  const revokedCheck = item("Get child");
  revokedCheck.name = "Revoked child is hidden";
  revokedCheck.event = [
    {
      listen: "test",
      script: {
        type: "text/javascript",
        exec: [
          "pm.test('Revoked child is hidden', () => pm.response.to.have.status(404));",
        ],
      },
    },
  ];
  collection.item = [
    item("CSRF initialization"),
    login(parentEmail),
    item("Current account"),
    item("Create child"),
    item("List authorized children"),
    item("Get child"),
    item("Update child"),
    item("Invite specialist"),
    item("Access relationships and history"),
    login(specialistEmail),
    item("Incoming invitations"),
    item("Accept invitation"),
    login(parentEmail),
    item("Approve accepted invitation"),
    item("Revoke specialist access"),
    login(specialistEmail),
    revokedCheck,
    item("Unknown child is hidden"),
    login(parentEmail),
    item("Invite specialist"),
    login(specialistEmail),
    item("Decline invitation"),
    login(parentEmail),
    item("Invite specialist"),
    item("Cancel invitation"),
    item("Access relationships and history"),
    item("Archive child"),
    item("Logout"),
  ];
  const values = Object.entries({
    baseUrl: `http://localhost:${address.port}/api/v1`,
    frontendOrigin: env.frontendOrigin,
    email: "",
    password,
    specialistId: specialist.id,
    childId: "",
    invitationId: "",
    accessLinkId: "",
    csrfToken: "",
  }).map(([key, value]) => ({ key, value, enabled: true }));
  await new Promise<void>((resolve, reject) =>
    newman.run(
      {
        collection,
        environment: { name: "isolated test", values },
        reporters: "cli",
        color: "off",
      },
      (error, summary) => {
        if (error) reject(error);
        else if (summary.run.failures.length)
          reject(
            new Error(
              `${summary.run.failures.length} collection checks failed`,
            ),
          );
        else resolve();
      },
    ),
  );
} finally {
  if (server)
    await new Promise<void>((resolve, reject) =>
      server!.close((error) => (error ? reject(error) : resolve())),
    );
  await inTransaction(pool, async (c) => {
    const pattern = `${prefix}.%@mindora.invalid`;
    await c.execute(
      "DELETE e FROM activity_events e JOIN users u ON e.actor_id=u.id WHERE u.email_normalized LIKE ?",
      [pattern],
    );
    await c.execute(
      "DELETE s FROM sensory_profiles s JOIN child_profiles p ON p.id=s.child_id JOIN users u ON u.id=p.created_by WHERE u.email_normalized LIKE ?",
      [pattern],
    );
    await c.execute(
      "DELETE l FROM child_access_links l JOIN child_profiles p ON p.id=l.child_id JOIN users u ON u.id=p.created_by WHERE u.email_normalized LIKE ?",
      [pattern],
    );
    await c.execute(
      "DELETE p FROM child_profiles p JOIN users u ON u.id=p.created_by WHERE u.email_normalized LIKE ?",
      [pattern],
    );
    await c.execute(
      "DELETE s FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE u.email_normalized LIKE ?",
      [pattern],
    );
    await c.execute("DELETE FROM users WHERE email_normalized LIKE ?", [
      pattern,
    ]);
  });
  await pool.end();
}
