import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { config } from "dotenv";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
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
const service = createAuthService(pool, env.auth);
const prefix = `e2e-${randomUUID()}`;
const password = "Synthetic testing password 123";
const parentEmail = `${prefix}.parent@mindora.invalid`,
  specialistEmail = `${prefix}.specialist@mindora.invalid`;
let server: ReturnType<ReturnType<typeof createApp>["listen"]> | undefined;
let vite: Awaited<ReturnType<typeof createServer>> | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  await service.register({
    email: parentEmail,
    password,
    displayName: "Synthetic Parent",
    role: "PARENT",
  });
  const recipient = await service.register({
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
  process.env.VITE_API_BASE_URL = `http://localhost:${address.port}/api/v1`;
  vite = await createServer({
    configFile: resolve("frontend/vite.config.ts"),
    root: resolve("frontend"),
    server: { port: 5185, strictPort: true, host: "localhost" },
  });
  await vite.listen();
  browser = await chromium.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  });
  const parent = await browser.newPage(),
    specialist = await browser.newPage();
  const login = async (page: typeof parent, email: string) => {
    await page.goto("http://localhost:5185/login");
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="password"]').fill(password);
    await page.getByRole("button", { name: /log in/i }).click();
    if (email === parentEmail) {
      await page.getByRole("link", { name: "My Children" }).click();
    }
    await page
      .getByRole("heading", { name: /child profiles|specialist overview/i })
      .waitFor();
  };
  await login(parent, parentEmail);
  for (const name of ["Synthetic Alpha", "Synthetic Beta"]) {
    await parent.locator("#child-name").fill(name);
    await parent.locator('input[type="checkbox"]').check();
    await parent.getByRole("button", { name: "Create profile" }).click();
    await parent
      .locator("#child-selection option")
      .filter({ hasText: name })
      .waitFor({ state: "attached" });
  }
  for (const name of ["Synthetic Alpha", "Synthetic Beta"]) {
    await parent
      .locator("#child-selection")
      .selectOption({ label: `${name} (ACTIVE)` });
    await parent.locator("#specialist-id").fill(recipient.id);
    await parent.getByRole("button", { name: "Invite", exact: true }).click();
    await parent.getByText("PENDING", { exact: false }).first().waitFor();
  }
  if (process.env.CAPTURE_STEP06_SCREENSHOTS === "1")
    await parent.screenshot({
      path: "tests/step06-parent.png",
      fullPage: true,
    });
  await login(specialist, specialistEmail);
  await specialist
    .getByRole("link", { name: "Invitations", exact: true })
    .click();
  for (const name of ["Synthetic Alpha", "Synthetic Beta"]) {
    const invitation = specialist.locator("li").filter({ hasText: name });
    await invitation
      .getByRole("button", { name: "Accept", exact: true })
      .click();
    await invitation.getByText("guardian approval", { exact: false }).waitFor();
  }
  await parent.reload();
  for (const name of ["Synthetic Alpha", "Synthetic Beta"]) {
    await parent
      .locator("#child-selection option")
      .filter({ hasText: name })
      .waitFor({ state: "attached" });
    await parent
      .locator("#child-selection")
      .selectOption({ label: `${name} (ACTIVE)` });
    const approve = parent.getByRole("button", { name: "Approve" });
    await approve.waitFor();
    await approve.click();
    await parent
      .locator("li")
      .filter({ hasText: "Synthetic Specialist: ACTIVE" })
      .waitFor();
  }
  await specialist
    .getByRole("link", { name: "Patient Hub", exact: true })
    .click();
  await specialist.getByLabel("Search by name or ID").fill("Synthetic Alpha");
  await specialist.getByRole("link", { name: /Synthetic Alpha/ }).waitFor();
  if (await specialist.getByRole("link", { name: /Synthetic Beta/ }).count())
    throw new Error("Search did not filter the patient list");
  await specialist.getByRole("link", { name: /Synthetic Alpha/ }).click();
  await specialist.getByRole("link", { name: "Learning Goals" }).click();
  await specialist.getByRole("button", { name: "New goal" }).click();
  await specialist
    .getByLabel("Title", { exact: true })
    .fill("Identify familiar shapes");
  await specialist.getByLabel("Category").fill("Shapes");
  await specialist.getByLabel("Review date").fill("2028-02-29");
  await specialist.getByRole("button", { name: "Save goal" }).click();
  await specialist
    .getByRole("heading", { name: "Identify familiar shapes" })
    .waitFor();
  await specialist.getByRole("button", { name: "View goal" }).click();
  await specialist
    .getByRole("article", { name: "Learning goal detail" })
    .waitFor();
  await specialist.getByRole("button", { name: "Close goal" }).click();
  await specialist.getByRole("button", { name: "Edit goal" }).click();
  await specialist
    .getByLabel("Title", { exact: true })
    .fill("Identify circles");
  await specialist.getByRole("button", { name: "Save goal" }).click();
  await specialist.getByRole("heading", { name: "Identify circles" }).waitFor();
  await specialist.getByRole("button", { name: "Archive goal" }).click();
  await specialist.getByRole("button", { name: "Confirm archive" }).click();
  await specialist
    .getByLabel("Goal status", { exact: true })
    .selectOption("ARCHIVED");
  await specialist.getByRole("heading", { name: "Identify circles" }).waitFor();
  await specialist.getByRole("link", { name: "Notes", exact: true }).click();
  await specialist.getByRole("button", { name: "New note" }).click();
  await specialist
    .getByLabel("Note", { exact: true })
    .fill("Practised circle matching");
  await specialist.getByRole("button", { name: "Save note" }).click();
  await specialist
    .getByText("Practised circle matching", { exact: true })
    .waitFor();
  await specialist.getByRole("button", { name: "Edit note" }).click();
  await specialist
    .getByLabel("Note", { exact: true })
    .fill("Matched red circles");
  await specialist.getByRole("button", { name: "Save note" }).click();
  await specialist.getByText("Matched red circles", { exact: true }).waitFor();
  await parent
    .getByLabel("Select a child")
    .selectOption({ label: "Synthetic Alpha (ACTIVE)" });
  await parent.getByRole("link", { name: "Educational Notes" }).click();
  await parent.getByText("Matched red circles", { exact: true }).waitFor();
  await parent.getByRole("button", { name: "New note" }).click();
  await parent
    .getByLabel("Note", { exact: true })
    .fill("Tried another card at home");
  await parent.getByRole("button", { name: "Save note" }).click();
  await parent
    .getByText("Tried another card at home", { exact: true })
    .waitFor();
  await parent.getByRole("button", { name: "Edit note" }).click();
  await parent
    .getByLabel("Note", { exact: true })
    .fill("Matched another card at home");
  await parent.getByRole("button", { name: "Save note" }).click();
  await parent
    .getByText("Matched another card at home", { exact: true })
    .waitFor();
  await specialist.reload();
  const parentNote = specialist.getByRole("listitem").filter({
    hasText: "Matched another card at home",
  });
  await parentNote.waitFor();
  if (await parentNote.getByRole("button", { name: "Edit note" }).count())
    throw new Error("Specialist can edit a parent-authored note");
  await parent
    .getByLabel("Select a child")
    .selectOption({ label: "Synthetic Beta (ACTIVE)" });
  await parent
    .getByText("No educational notes yet.", { exact: true })
    .waitFor();
  if (
    await parent
      .getByText("Matched another card at home", { exact: true })
      .count()
  )
    throw new Error(
      "The previous child's parent note survived a profile switch",
    );
  await parent.getByRole("link", { name: "My Children" }).click();
  await specialist.getByRole("link", { name: "Activity", exact: true }).click();
  await specialist
    .getByText("Learning goal archived", { exact: true })
    .waitFor();
  await specialist
    .getByText("Educational note created", { exact: true })
    .nth(1)
    .waitFor();
  await specialist.getByLabel("Search by name or ID").fill("");
  await specialist.getByRole("link", { name: /Synthetic Beta/ }).click();
  await specialist.getByRole("link", { name: "Notes", exact: true }).click();
  await specialist.getByText("No educational notes yet.").waitFor();
  if (
    await specialist.getByText("Matched red circles", { exact: true }).count()
  )
    throw new Error("The previous child's note survived a patient switch");
  await specialist.setViewportSize({ width: 390, height: 844 });
  await specialist.getByRole("link", { name: "Back to patient list" }).click();
  await specialist.getByRole("link", { name: /Synthetic Alpha/ }).waitFor();
  if (
    await specialist.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    )
  )
    throw new Error("The mobile Patient Hub has horizontal overflow");
  await specialist.setViewportSize({ width: 1280, height: 720 });
  await specialist.goto("http://localhost:5185/specialist/children");
  for (const name of ["Synthetic Alpha", "Synthetic Beta"]) {
    await specialist
      .locator("#child-selection option")
      .filter({ hasText: name })
      .waitFor({ state: "attached" });
    await specialist
      .locator("#child-selection")
      .selectOption({ label: `${name} (ACTIVE)` });
    await specialist.getByRole("heading", { name, exact: true }).waitFor();
  }
  if (process.env.CAPTURE_STEP06_SCREENSHOTS === "1")
    await specialist.screenshot({
      path: "tests/step06-specialist.png",
      fullPage: true,
    });
  await parent
    .locator("#child-selection")
    .selectOption({ label: "Synthetic Alpha (ACTIVE)" });
  const revokedId = await parent.locator("#child-selection").inputValue();
  parent.once("dialog", (dialog) => dialog.accept());
  await parent.getByRole("button", { name: "Revoke access" }).click();
  await parent.getByText("REVOKED", { exact: false }).waitFor();
  await specialist.goto(
    `http://localhost:5185/specialist/patients/${revokedId}/notes`,
  );
  await specialist
    .getByRole("alert")
    .filter({ hasText: "This child profile is unavailable." })
    .waitFor();
  if (
    await specialist.getByText("Matched red circles", { exact: true }).count()
  )
    throw new Error("Revoked child notes remained visible");
  await specialist.goto("http://localhost:5185/specialist/children");
  if (
    (
      await specialist.request.get(
        `${process.env.VITE_API_BASE_URL}/children/${revokedId}`,
      )
    ).status() !== 404
  )
    throw new Error("Revoked profile API access was not denied");
  if (
    await specialist
      .locator("#child-selection option")
      .filter({ hasText: "Synthetic Alpha" })
      .count()
  )
    throw new Error("Revoked child still listed");
  await specialist
    .locator("#child-selection")
    .selectOption({ label: "Synthetic Beta (ACTIVE)" });
  await specialist
    .getByRole("heading", { name: "Synthetic Beta", exact: true })
    .waitFor();
  await specialist
    .locator("li")
    .filter({ hasText: /Relationship .*: REVOKED/ })
    .waitFor();
  await parent.locator("#specialist-id").fill(recipient.id);
  await parent.getByRole("button", { name: "Invite", exact: true }).click();
  await parent
    .locator("li")
    .filter({ hasText: "Synthetic Specialist: PENDING" })
    .waitFor();
  await specialist.reload();
  await specialist
    .locator("li")
    .filter({ hasText: "Synthetic Alpha" })
    .getByRole("button", { name: "Decline" })
    .click();
  await specialist
    .locator("li")
    .filter({ hasText: /Relationship .*: DECLINED/ })
    .waitFor();
  await parent.reload();
  await parent
    .locator("#child-selection")
    .selectOption({ label: "Synthetic Alpha (ACTIVE)" });
  await parent
    .locator("li")
    .filter({ hasText: "Synthetic Specialist: DECLINED" })
    .waitFor();
  await parent.locator("#specialist-id").fill(recipient.id);
  await parent.getByRole("button", { name: "Invite", exact: true }).click();
  await parent.getByRole("button", { name: "Cancel invitation" }).click();
  await parent
    .locator("li")
    .filter({ hasText: "Synthetic Specialist: CANCELLED" })
    .waitFor();
  await specialist.reload();
  await specialist
    .locator("li")
    .filter({ hasText: /Relationship .*: CANCELLED/ })
    .waitFor();
  await specialist.getByRole("button", { name: "Log out" }).click();
  await specialist.getByRole("heading", { name: "Log in" }).waitFor();
  if (
    (
      await specialist.request.get(`${process.env.VITE_API_BASE_URL}/children`)
    ).status() !== 401
  )
    throw new Error("Logout did not revoke the session");
  console.log("Browser workflow passed with synthetic data");
} finally {
  await browser?.close();
  await vite?.close();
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
    for (const table of ["notes", "learning_goals"]) {
      await c.execute(
        `DELETE r FROM ${table} r JOIN child_profiles p ON p.id=r.child_id
        JOIN users u ON u.id=p.created_by WHERE u.email_normalized LIKE ?`,
        [pattern],
      );
    }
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
