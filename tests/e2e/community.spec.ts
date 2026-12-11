import { expect, test, type Page } from "@playwright/test";

const adminEmail = process.env.PLAYWRIGHT_TEST_ADMIN_EMAIL;
const adminPassword = process.env.PLAYWRIGHT_TEST_ADMIN_PASSWORD;
const testOrigin = process.env.PLAYWRIGHT_BASE_URL ?? "";
const allowedOrigin = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/?$/.test(testOrigin)
  || (testOrigin && testOrigin === process.env.PLAYWRIGHT_ISOLATED_ORIGIN);

test.skip(process.env.PLAYWRIGHT_TEST_SIGNUPS !== "1" || !adminEmail || !adminPassword || !allowedOrigin
  || /^https:\/\/campusrelaykl\.vercel\.app(?:\/|$)/i.test(testOrigin), "Requires a confirmed admin and an isolated Supabase deployment.");

async function register(page: Page, username: string, guide: boolean) {
  await page.goto("/auth?mode=register" + (guide ? "&guide=1" : ""));
  await page.getByLabel("Email address", { exact: true }).fill(username + "@example.com");
  await page.getByLabel("Password", { exact: true }).fill("CampusRelay-test_" + username + "-2026");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Make yourself at home" })).toBeVisible();
  await page.getByLabel("Display name").fill(guide ? "Browser Guide" : "Browser Student");
  await page.getByLabel("Username").fill(username);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("University (optional)").selectOption({ label: "INTI International University" });
  if (guide) {
    await page.getByText("Topics and notifications (optional)", { exact: true }).click();
    await page.getByRole("group", { name: "Topics you can help with" }).getByLabel("Housing").check();
  }
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page).toHaveURL(/dashboard/);
}

async function approve(page: Page, item: "question" | "answer", text: string) {
  await page.goto("/admin?kind=" + item);
  const submission = page.locator("article").filter({ hasText: text }).first();
  await submission.getByText("Review submission", { exact: true }).click();
  await submission.getByLabel("Decision").selectOption("approved");
  await submission.getByLabel("Audit reason").fill("Verified launch journey in isolated staging.");
  await submission.getByRole("button", { name: "Save decision" }).click();
  await expect(submission).toBeHidden();
}

for (const width of [1440, 375]) {
  test("moderated guide journey at " + width + "px", async ({ browser }) => {
    test.setTimeout(105000);
    const suffix = width.toString(36) + Date.now().toString(36);
    const settings = { baseURL: testOrigin, viewport: { width, height: 900 } };
    const [guideContext, authorContext, adminContext, viewerContext] = await Promise.all([
      browser.newContext(settings), browser.newContext(settings), browser.newContext(settings), browser.newContext(settings),
    ]);
    for (const context of [guideContext, authorContext, adminContext, viewerContext]) {
      context.setDefaultTimeout(10000);
      context.setDefaultNavigationTimeout(15000);
    }
    try {
      await viewerContext.addInitScript(() => {
        if (location.origin !== "null") localStorage.setItem("campusrelay-tour-v1", "1");
      });
      const [guide, author, admin, viewer] = await Promise.all([guideContext.newPage(), authorContext.newPage(), adminContext.newPage(), viewerContext.newPage()]);
      const guideName = "guide_" + suffix;
      await register(guide, guideName, true);
      await register(author, "author_" + suffix, false);
      await admin.goto("/auth?next=%2Fadmin");
      await admin.getByLabel("Email address", { exact: true }).fill(adminEmail!);
      await admin.getByLabel("Password", { exact: true }).fill(adminPassword!);
      await admin.getByRole("button", { name: "Log in", exact: true }).click();
      await expect(admin).toHaveURL(/\/admin/);
      await admin.goto("/admin?tab=users&q=" + guideName);
      const guideCard = admin.locator("article").filter({ hasText: "@" + guideName });
      await guideCard.getByText("Manage account", { exact: true }).click();
      await guideCard.getByRole("combobox", { name: /^Role/ }).selectOption("guide");
      await guideCard.getByLabel("Audit reason").first().fill("Guide role for staging test.");
      await guideCard.getByRole("button", { name: "Save role" }).click();
      await expect(guideCard.getByRole("status")).toContainText("Account updated");

      await viewer.goto("/board?tab=open");
      await expect(viewer.getByRole("status").filter({ hasText: "Live updates" })).toBeVisible({ timeout: 20000 });
      await viewer.evaluate(() => { document.body.dataset.launchFixture = "present"; });
      await author.goto("/ask");
      const title = "How can I find student housing near campus " + suffix + "?";
      await author.getByLabel("Title", { exact: true }).fill(title);
      await author.getByLabel("Description").fill("I am coming to Malaysia and would like suggestions from students who have lived near campus.");
      await author.getByRole("combobox", { name: /^Topic/ }).selectOption("housing");
      await author.getByLabel("University (optional)").selectOption({ label: "INTI International University" });
      await author.getByRole("button", { name: "Post question" }).click();
      await expect(author.getByText(/pending review/)).toBeVisible();
      await expect(viewer.getByRole("heading", { name: title })).toHaveCount(0);
      await approve(admin, "question", title);
      const row = viewer.locator(".board-row").filter({ has: viewer.getByRole("heading", { name: title }) });
      await expect(row).toBeVisible({ timeout: 20000 });
      expect(await viewer.evaluate(() => document.body.dataset.launchFixture)).toBe("present");

      await guide.goto("/notifications");
      await guide.getByRole("link", { name: title }).click();
      await expect(guide).toHaveURL(/\/q\//);
      const thread = guide.url();
      const answer = "The student services office can help you learn about campus housing and rental options.";
      await guide.getByText("Write an answer", { exact: true }).click();
      await guide.getByLabel("Your answer").fill(answer);
      await guide.getByRole("button", { name: "Post answer" }).click();
      await expect(guide.getByText("Answer submitted for moderation.")).toBeVisible();
      await author.goto(thread);
      await expect(author.getByRole("heading", { name: title })).toBeVisible();
      await expect(author.getByText(answer, { exact: true })).toHaveCount(0);
      await approve(admin, "answer", answer);
      await author.reload();
      await expect(author.getByRole("heading", { name: "1 answer" })).toBeVisible();
      await author.getByRole("button", { name: "Helpful · 0" }).click();
      await expect(author.getByRole("button", { name: "Helpful · 1" })).toHaveAttribute("aria-pressed", "true");
      await author.getByRole("button", { name: "Save", exact: true }).click();
      await expect(author.getByRole("button", { name: "Saved", exact: true })).toHaveAttribute("aria-pressed", "true");
      await author.goto("/saved");
      await expect(author.getByRole("link", { name: title })).toBeVisible();
      await guide.goto("/admin");
      await expect(guide).toHaveURL(/\/$/);
    } finally {
      await Promise.allSettled([guideContext.close(), authorContext.close(), adminContext.close(), viewerContext.close()]);
    }
  });
}

test("publishes the editorial starters from Admin and browses the Kanban board", async ({ page }) => {
  await page.addInitScript(() => {
    if (location.origin !== "null") localStorage.setItem("campusrelay-tour-v1", "1");
  });
  await page.goto("/auth?next=%2Fadmin%3Ftab%3Doverview");
  await page.getByLabel("Email address", { exact: true }).fill(adminEmail!);
  await page.getByLabel("Password", { exact: true }).fill(adminPassword!);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Founder welcome" })).toBeVisible();
  await page.getByRole("button", { name: "Publish missing starters" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Published 28 starter discussions" })).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/board");
  for (const lane of ["Awaiting answers", "In discussion", "Resolved"]) {
    await expect(page.getByRole("region", { name: lane, exact: true })).toBeVisible();
  }
  await page.setViewportSize({ width: 375, height: 900 });
  await page.getByRole("navigation", { name: "Discussion columns" }).getByRole("link", { name: "Resolved" }).click();
  const resolved = page.getByRole("region", { name: "Resolved", exact: true });
  await expect(resolved).toBeVisible();
  await resolved.getByRole("link").filter({ has: page.getByRole("heading", { name: "What should I check during my first rental viewing?" }) }).click();
  await expect(page.getByText("CampusRelay editorial", { exact: true })).toHaveCount(2);
  await expect(page.getByText("Accepted answer", { exact: true })).toBeVisible();
});
