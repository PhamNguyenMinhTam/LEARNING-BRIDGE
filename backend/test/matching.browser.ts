import {
  authorLessonInBrowser,
  practiceBrowserLesson,
  reviseBrowserLesson,
} from "./lesson-studio.browser.js";
import { once } from "node:events";
import { resolve } from "node:path";
import { chromium, expect, type Page } from "@playwright/test";
import { createServer } from "vite";
import type { Pool, RowDataPacket } from "mysql2/promise";
import type { createApp } from "../src/app.js";

export async function verifyMatchingInBrowser(
  app: ReturnType<typeof createApp>,
  pool: Pool,
  fixture: {
    origin: string;
    specialistEmail: string;
    guardianEmail: string;
    otherGuardianEmail: string;
    otherChild: string;
    password: string;
    childId: string;
  },
) {
  const server = app.listen(0, "localhost");
  const originalApi = process.env.VITE_API_BASE_URL;
  let vite: Awaited<ReturnType<typeof createServer>> | undefined;
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    await once(server, "listening");
    const api = server.address();
    if (!api || typeof api === "string")
      throw new Error("Expected a loopback API port.");
    process.env.VITE_API_BASE_URL = "http://localhost:" + api.port + "/api/v1";
    const origin = new URL(fixture.origin);
    vite = await createServer({
      configFile: resolve("frontend/vite.config.ts"),
      configLoader: "runner",
      root: resolve("frontend"),
      server: {
        port: Number(origin.port),
        strictPort: true,
        host: "localhost",
      },
    });
    await vite.listen();
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.MATCH_BROWSER_EXECUTABLE,
    });
    const login = async (page: Page, email: string, route: string) => {
      await page.goto(fixture.origin + "/login");
      await page.locator('input[name="email"]').fill(email);
      await page.locator('input[name="password"]').fill(fixture.password);
      await page.getByRole("button", { name: "Log in" }).click();
      await page.waitForURL(fixture.origin + route);
    };
    const countSessions = async () => {
      const [data] = await pool.execute<RowDataPacket[]>(
        "SELECT COUNT(*) AS count FROM learning_sessions WHERE child_id = ?",
        [fixture.childId],
      );
      return Number(data[0]?.count);
    };
    const before = await countSessions();
    const specialist = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    await login(specialist, fixture.specialistEmail, "/specialist");
    await specialist.getByRole("link", { name: "Match Studio" }).click();
    for (const [topic, option] of [
      ["Recognize Animals", "cat"],
      ["Identify Shapes", "circle"],
      ["Distinguish Colors", "red"],
    ] as const) {
      await specialist
        .getByLabel("Preview lesson")
        .selectOption({ label: topic });
      await specialist.getByRole("button", { name: "Start activity" }).tap();
      const audio = specialist.locator("audio");
      await expect(audio).toHaveJSProperty("paused", true);
      await specialist
        .getByRole("button", { name: "Replay instruction" })
        .tap();
      await expect(audio).toHaveJSProperty("paused", false);
      const choice = specialist
        .getByRole("group", { name: "Answer options" })
        .getByRole("button", { name: option });
      await choice.focus();
      await choice.press("Enter");
      await expect(specialist.getByRole("status")).toHaveText("You found it!");
      await specialist.getByRole("button", { name: "End activity" }).tap();
    }
    expect(await countSessions()).toBe(before);

    const studioPage = await browser.newPage({
      viewport: { width: 980, height: 1024 },
    });
    await login(studioPage, fixture.specialistEmail, "/specialist");
    const authored = await authorLessonInBrowser(
      studioPage,
      pool,
      fixture.childId,
    );
    await studioPage.goto(
      `${fixture.origin}/specialist/patients/${fixture.childId}/sensory`,
    );
    const preview = studioPage.locator(".match-studio");
    for (const theme of ["botanical", "ocean", "cloud", "lavender"]) {
      await studioPage.getByRole("radio", { name: theme }).check();
      await expect(preview).toHaveAttribute("data-theme", theme);
    }
    await studioPage.getByRole("radio", { name: "botanical" }).check();
    await studioPage.getByLabel("Image size").selectOption("large");
    await expect(preview.locator(".match-stimulus").first()).toHaveCSS(
      "width",
      "108px",
    );
    await studioPage.getByLabel("Enable audio").check();
    await studioPage.getByRole("slider").fill("40");
    await studioPage
      .getByLabel("Motion", { exact: true })
      .selectOption("normal");
    await studioPage.getByLabel("Show MIMO").check();
    await expect(preview.locator(".mimo")).toBeVisible();
    await expect(preview).toHaveAttribute("data-motion", "normal");
    await expect(preview).toHaveAttribute("data-decoration", "low");
    const [unsaved] = await pool.execute<RowDataPacket[]>(
      "SELECT settings FROM sensory_profiles WHERE child_id=?",
      [fixture.childId],
    );
    expect(unsaved[0]?.settings.theme).toBe("ocean");
    await studioPage
      .getByRole("link", { name: "Patient Hub", exact: true })
      .click();
    await expect(
      studioPage.getByText("Leave without saving your changes?"),
    ).toBeVisible();
    await studioPage.getByRole("button", { name: "Stay", exact: true }).click();
    await studioPage.emulateMedia({ reducedMotion: "reduce" });
    await expect(preview.locator(".mimo-body")).toHaveCSS(
      "animation-name",
      "none",
    );
    await studioPage.emulateMedia({ reducedMotion: "no-preference" });
    expect(await countSessions()).toBe(before);
    await studioPage.getByRole("button", { name: "Save settings" }).click();
    await expect(studioPage.getByText("Sensory settings saved.")).toBeVisible();
    await studioPage.reload();
    await expect(
      studioPage.getByRole("radio", { name: "botanical" }),
    ).toBeChecked();
    await expect(studioPage.getByRole("slider")).toHaveValue("40");
    const authoredGuardian = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    await login(authoredGuardian, fixture.guardianEmail, "/parent");
    const childRoute = `${fixture.origin}/parent/children/${fixture.childId}`;
    await authoredGuardian.goto(childRoute + "/assignments");
    const assignedCard = authoredGuardian.getByRole("listitem").filter({
      has: authoredGuardian.getByRole("heading", {
        name: authored,
        exact: true,
      }),
    });
    await expect(
      assignedCard.getByRole("button", { name: "Start Learning" }),
    ).toBeVisible();
    await practiceBrowserLesson(
      authoredGuardian,
      pool,
      fixture.childId,
      authored,
    );
    await login(authoredGuardian, fixture.guardianEmail, "/parent");
    await authoredGuardian.goto(childRoute + "/learning-journey");
    await studioPage.goto(
      `${fixture.origin}/specialist/patients/${fixture.childId}/learning-journey`,
    );
    for (const adult of [authoredGuardian, studioPage]) {
      const row = adult
        .getByRole("listitem")
        .filter({ hasText: authored + " · version 1" });
      await expect(row).toContainText(
        "100% first-attempt accuracy · 1 assisted trials",
      );
      await row.getByRole("button", { name: "View session details" }).click();
      await expect(row).toContainText("2 of 2 trials completed.");
    }
    await expect(studioPage.getByText("Trial 1 · completed")).toBeVisible();
    await studioPage.goto(
      `${fixture.origin}/specialist/patients/${fixture.childId}/sensory`,
    );
    await studioPage.getByRole("radio", { name: "ocean" }).check();
    await studioPage.getByLabel("Enable audio").uncheck();
    await studioPage
      .getByLabel("Motion", { exact: true })
      .selectOption("disabled");
    await studioPage.getByLabel("Show MIMO").uncheck();
    await studioPage.getByLabel("Show background decoration").uncheck();
    await studioPage.getByRole("button", { name: "Save settings" }).click();
    await expect(studioPage.getByText("Sensory settings saved.")).toBeVisible();
    await authoredGuardian.goto(childRoute + "/assignments");
    await assignedCard.getByRole("button", { name: "Start Learning" }).click();
    await expect(authoredGuardian.locator(".child-learning")).toHaveAttribute(
      "data-theme",
      "ocean",
    );
    await authoredGuardian
      .getByRole("button", { name: "Start activity" })
      .click();
    const changed = authoredGuardian.locator(".match-studio");
    await expect(changed).toHaveAttribute("data-motion", "disabled");
    await expect(changed).toHaveAttribute("data-decoration", "off");
    await expect(changed.locator("audio, .mimo")).toHaveCount(0);
    await expect(
      changed.getByRole("heading", { name: /Match the orange square/ }),
    ).toBeVisible();
    await changed.getByRole("button", { name: "End activity" }).click();
    await authoredGuardian
      .getByRole("button", { name: "Parent sign-in" })
      .click();
    await expect(
      authoredGuardian.getByRole("heading", { name: "Log in" }),
    ).toBeVisible();
    const other = await browser.newPage({ reducedMotion: "reduce" });
    await login(other, fixture.otherGuardianEmail, "/parent");
    await other.goto(
      `${fixture.origin}/parent/children/${fixture.otherChild}/sensory`,
    );
    await other.getByRole("radio", { name: "lavender" }).check();
    await other.getByLabel("Motion", { exact: true }).selectOption("disabled");
    await other.getByRole("button", { name: "Save settings" }).click();
    await expect(other.getByText("Sensory settings saved.")).toBeVisible();
    await other.goto(`${fixture.origin}/parent/children/${fixture.otherChild}`);
    await other.getByRole("button", { name: "Launch Child Mode" }).click();
    await expect(other.locator(".child-learning")).toHaveAttribute(
      "data-theme",
      "lavender",
    );
    await expect(other.locator(".mimo")).toHaveCount(0);
    await studioPage.goto(
      `${fixture.origin}/specialist/patients/${fixture.childId}/lessons`,
    );
    await reviseBrowserLesson(studioPage, pool, fixture.childId, authored);
    const [snapshots] = await pool.execute<RowDataPacket[]>(
      `SELECT s.status, JSON_UNQUOTE(JSON_EXTRACT(sensory_snapshot, '$.settings.theme')) AS theme
       FROM learning_sessions s JOIN assignments a ON a.id=s.assignment_id
       JOIN lesson_versions v ON v.id=a.lesson_version_id JOIN lessons l ON l.id=v.lesson_id
       WHERE s.child_id=? AND l.title=? ORDER BY s.id`,
      [fixture.childId, authored],
    );
    expect(snapshots).toEqual([
      { status: "COMPLETED", theme: "botanical" },
      { status: "TERMINATED", theme: "ocean" },
    ]);
    const guardian = await browser.newPage();
    await login(guardian, fixture.guardianEmail, "/parent");
    await guardian
      .getByRole("link", { name: "Assigned practice test" })
      .click();
    await guardian
      .getByRole("combobox", { name: "Child", exact: true })
      .selectOption(fixture.childId);
    await guardian.getByRole("button", { name: "Recognize Animals" }).click();
    await guardian.getByRole("button", { name: "Start activity" }).click();
    const group = guardian.getByRole("group", { name: "Answer options" });
    await expect(group).toBeVisible();
    await guardian.route(
      "**/matching-sessions/*/trials",
      async (route) => {
        const response = await route.fetch();
        expect(response.ok()).toBe(true);
        await route.abort("failed");
      },
      { times: 1 },
    );
    await group.getByRole("button", { name: "cat" }).click();
    await expect(guardian.getByRole("alert")).toContainText("Could not reach");
    await expect(guardian.getByText("Trial 1 of 3")).toBeVisible();
    await guardian.getByRole("button", { name: "Retry last action" }).click();
    await expect(guardian.getByRole("status")).toHaveText("You found it!");
    await guardian.getByRole("button", { name: "Next trial" }).click();
    await group.getByRole("button", { name: "dog" }).click();
    await guardian.getByRole("button", { name: "Next trial" }).click();
    await group.getByRole("button", { name: "bird" }).click();
    await guardian.getByRole("button", { name: "Finish activity" }).click();
    await expect(
      guardian.getByRole("heading", { name: "Activity completed" }),
    ).toBeVisible();
    const [saved] = await pool.execute<RowDataPacket[]>(
      `SELECT s.status, r.attempt_count
      FROM learning_sessions s JOIN trial_results r ON r.session_id = s.id
      WHERE s.id = (SELECT MAX(id) FROM learning_sessions WHERE child_id = ?) ORDER BY r.sequence_no`,
      [fixture.childId],
    );
    expect(saved).toEqual(
      Array.from({ length: 3 }, () => ({
        status: "COMPLETED",
        attempt_count: 1,
      })),
    );
  } finally {
    await browser?.close();
    await vite?.close();
    await new Promise<void>((done) => server.close(() => done()));
    if (originalApi === undefined) delete process.env.VITE_API_BASE_URL;
    else process.env.VITE_API_BASE_URL = originalApi;
  }
}
