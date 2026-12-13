import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import type { Pool, RowDataPacket } from "mysql2/promise";
import sharp from "sharp";

export async function authorLessonInBrowser(
  page: Page,
  pool: Pool,
  childId: string,
) {
  const title = "Browser-authored Matching lesson";
  const countSessions = async () => {
    const [rows] = await pool.execute<RowDataPacket[]>(
      "SELECT COUNT(*) AS count FROM learning_sessions WHERE child_id=?",
      [childId],
    );
    return Number(rows[0]?.count);
  };
  const before = await countSessions();
  await page.getByRole("link", { name: "Patient Hub", exact: true }).click();
  await page
    .locator('a[href="/specialist/patients/' + childId + '"]')
    .first()
    .click();
  await page.getByRole("link", { name: "Media Studio" }).click();
  const buffer = await sharp({
    create: { width: 16, height: 16, channels: 3, background: "orange" },
  })
    .png()
    .toBuffer();
  const audio = await readFile(
    new URL("../../frontend/public/matching/shapes.wav", import.meta.url),
  );
  await page
    .getByLabel("File", { exact: true })
    .setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer });
  await page.getByLabel("Asset name").fill("Browser orange square");
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(page.getByText("Upload complete.")).toBeVisible();
  await page.getByLabel("Upload type").selectOption("AUDIO");
  await page.getByLabel("File", { exact: true }).setInputFiles({
    name: "synthetic.wav",
    mimeType: "audio/wav",
    buffer: audio,
  });
  await page.getByLabel("Asset name").fill("Browser instruction");
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(
    page.getByText("Browser instruction", { exact: true }),
  ).toBeVisible();

  await page.goBack();
  await page.getByRole("link", { name: "Lesson Studio" }).click();
  await page.getByRole("button", { name: "New Matching lesson" }).click();
  await page.getByLabel("Lesson title").fill(title);
  await page
    .getByLabel("Learning goal")
    .selectOption({ label: "Matching test goal" });

  for (const number of [1, 2]) {
    await page.getByRole("button", { name: "Add trial" }).click();
    await page
      .getByLabel("Instructions", { exact: true })
      .fill("Match the orange square. Trial " + number);
    const sample = page.getByRole("group", { name: "Sample", exact: true });
    await sample.getByLabel("Stimulus type").selectOption("IMAGE");
    await page
      .getByRole("button", { name: "Select Browser orange square" })
      .click();
    const correct = page.getByRole("group", { name: "Choice 1", exact: true });
    await correct.getByLabel("Stimulus type").selectOption("IMAGE");
    await page
      .getByRole("button", { name: "Select Browser orange square" })
      .click();
    await correct.getByLabel("Correct answer").check();
    const distractor = page.getByRole("group", {
      name: "Choice 2",
      exact: true,
    });
    await distractor.getByLabel("Stimulus type").selectOption("COLOR");
    await page
      .getByRole("button", { name: "Choose instruction audio" })
      .click();
    await page
      .getByRole("button", { name: "Select Browser instruction" })
      .click();
  }
  await page.getByText("Learning support and feedback").click();
  await page.getByLabel("Attempts per trial").selectOption("3");
  await page.getByRole("button", { name: "Live preview", exact: true }).click();
  await page.getByRole("button", { name: "Start activity" }).click();
  const answers = page.getByRole("group", { name: "Answer options" });
  await answers.getByRole("button", { name: "Browser orange square" }).click();
  await expect(page.getByText("You found it!")).toBeVisible();
  await page.getByRole("button", { name: "Next trial" }).click();
  await answers.getByRole("button", { name: "Browser orange square" }).click();
  await page.getByRole("button", { name: "Finish activity" }).click();
  expect(await countSessions()).toBe(before);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await page.getByRole("button", { name: "Back to lessons" }).click();
  const lesson = page.getByRole("heading", { name: title }).locator("..");
  await lesson.getByRole("button", { name: "Open draft" }).click();
  await expect(page.getByLabel("Lesson title")).toHaveValue(title);
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Version published.")).toBeVisible();
  await page.getByRole("button", { name: "Assign this version" }).click();
  await expect(page.getByText("Version assigned.")).toBeVisible();
  return title;
}

export async function practiceBrowserLesson(
  page: Page,
  pool: Pool,
  childId: string,
  title: string,
) {
  await page.goto(new URL(`/parent/children/${childId}`, page.url()).href);
  const status = page.waitForResponse((response) =>
    response.url().endsWith("/child-mode/me"),
  );
  await page.getByRole("button", { name: "Launch Child Mode" }).click();
  const access = await status;
  expect(access.status(), await access.text()).toBe(200);
  const learning = (await access.json()).data;
  expect(learning).toMatchObject({
    id: childId,
    settings: { theme: "botanical", mascotVisible: true },
  });
  expect(Date.parse(learning.expiresAt), learning.expiresAt).toBeGreaterThan(
    Date.now(),
  );
  await expect(
    page.locator(".mimo"),
    await page.locator("body").innerText(),
  ).toHaveAttribute("data-state", "WELCOME");
  await expect(page.locator(".child-learning")).toHaveAttribute(
    "data-theme",
    "botanical",
  );
  await page.getByRole("link", { name: new RegExp(title) }).click();
  const mimo = page.locator(".mimo");
  await expect(mimo).toHaveAttribute("data-state", "IDLE");
  await page.getByRole("button", { name: "Start activity" }).click();
  await expect(mimo).toHaveAttribute("data-state", "GUIDING");
  const audio = page.locator("audio");
  await expect(audio).toHaveJSProperty("paused", true);
  await page.getByRole("button", { name: "Replay instruction" }).click();
  await expect(audio).toHaveJSProperty("volume", 0.4);
  await page.getByRole("button", { name: "Show hint" }).click();
  await expect(mimo).toHaveAttribute("data-state", "HELPING");
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(mimo).toHaveAttribute("data-state", "RESTING");
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await expect(mimo).toHaveAttribute("data-state", "GUIDING");
  const answers = page.getByRole("group", { name: "Answer options" });
  await answers.getByRole("button", { name: "Browser orange square" }).click();
  await page.getByRole("button", { name: "Next trial" }).click();
  await answers.getByRole("button", { name: "Browser orange square" }).click();
  await page.getByRole("button", { name: "Finish activity" }).click();
  await expect(
    page.getByRole("heading", { name: "Activity completed" }),
  ).toBeVisible();
  const [records] = await pool.execute<RowDataPacket[]>(
    `SELECT v.version_number, s.status, r.final_correct,
      JSON_UNQUOTE(JSON_EXTRACT(s.sensory_snapshot, '$.settings.theme')) AS theme
    FROM lessons l JOIN lesson_versions v ON v.lesson_id=l.id
    JOIN assignments a ON a.lesson_version_id=v.id JOIN learning_sessions s ON s.assignment_id=a.id
    JOIN trial_results r ON r.session_id=s.id WHERE l.child_id=? AND l.title=? ORDER BY r.sequence_no`,
    [childId, title],
  );
  expect(records).toEqual(
    Array.from({ length: 2 }, () => ({
      version_number: 1,
      status: "COMPLETED",
      final_correct: 1,
      theme: "botanical",
    })),
  );
  await expect(mimo).toHaveAttribute("data-state", "FEEDBACK");
  await expect(mimo).toContainText("You finished the activity!");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Parent sign-in" }).click();
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
}

export async function reviseBrowserLesson(
  page: Page,
  pool: Pool,
  childId: string,
  title: string,
) {
  const lesson = page.getByRole("heading", { name: title }).locator("..");
  await lesson.getByRole("button", { name: "Create new version" }).click();
  await page
    .getByLabel("Description (optional)")
    .fill("Version two uses the same trials.");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Version published.")).toBeVisible();
  const [versions] = await pool.execute<RowDataPacket[]>(
    `SELECT v.version_number, v.status, COUNT(DISTINCT a.id) AS assignments,
    COUNT(r.id) AS results FROM lessons l JOIN lesson_versions v ON v.lesson_id=l.id
    LEFT JOIN assignments a ON a.lesson_version_id=v.id LEFT JOIN learning_sessions s ON s.assignment_id=a.id
    LEFT JOIN trial_results r ON r.session_id=s.id WHERE l.child_id=? AND l.title=?
    GROUP BY v.id, v.version_number, v.status ORDER BY v.version_number`,
    [childId, title],
  );
  expect(
    versions.map((version) => [
      version.version_number,
      version.status,
      Number(version.assignments),
      Number(version.results),
    ]),
  ).toEqual([
    [1, "PUBLISHED", 1, 2],
    [2, "PUBLISHED", 0, 0],
  ]);
}
