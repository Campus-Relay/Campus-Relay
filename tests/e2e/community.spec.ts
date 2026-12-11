import { expect, test, type Page } from "@playwright/test";

const enabled = process.env.PLAYWRIGHT_TEST_SIGNUPS === "1";
test.skip(!enabled, "Requires an isolated test Supabase backend with email confirmation disabled.");

async function register(page: Page, label: string, suffix: string, guide: boolean) {
  await page.goto("/auth?mode=register" + (guide ? "&guide=1" : ""));
  await page.getByRole("textbox", { name: "Email" }).fill("campusrelay_" + label + "_" + suffix + "@example.com");
  await page.getByLabel("Password", { exact: true }).fill("CampusRelay-test_" + suffix + "-2026");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Make yourself at home" })).toBeVisible();
  await page.getByLabel("Display name").fill(label === "guide" ? "Browser Guide" : "Browser Student");
  await page.getByLabel("Username").fill(label + "_" + suffix);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("University (optional)").selectOption({ label: "INTI International University" });
  if (guide) {
    await page.getByText("Topics and notifications (optional)", { exact: true }).click();
    await page.getByRole("group", { name: "Topics you can help with" }).getByLabel("Housing").check();
  }
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page).toHaveURL(/dashboard/);
}

test("two students register, match, post and accept a helpful answer", async ({ browser }) => {
  const suffix = Date.now().toString(36);
  const guideContext = await browser.newContext();
  const authorContext = await browser.newContext();
  try {
    const guide = await guideContext.newPage();
    const author = await authorContext.newPage();
    await register(guide, "guide", suffix, true);
    await register(author, "author", suffix, false);
    await author.goto("/ask");
    const title = "How can I find student housing near campus " + suffix + "?";
    await author.getByLabel("Title", { exact: true }).fill(title);
    await author.getByLabel("Description").fill("I am coming to Malaysia and would like suggestions from students who have lived near campus.");
    await author.getByLabel("Topic", { exact: true }).selectOption("housing");
    await author.getByLabel("University (optional)").selectOption({ label: "INTI International University" });
    await author.getByRole("button", { name: "Post question" }).click();
    await expect(author.getByRole("heading", { name: title })).toBeVisible();
    await guide.goto("/notifications");
    await guide.getByRole("link", { name: title }).click();
    await guide.getByText("Write an answer", { exact: true }).click();
    await guide.getByLabel("Your answer").fill("The student services office can help you learn about campus housing and rental options.");
    await guide.getByRole("button", { name: "Post answer" }).click();
    await expect(guide.getByRole("heading", { name: "1 answer" })).toBeVisible();
    await author.reload();
    await author.getByRole("button", { name: "Accept answer", exact: true }).click();
    await expect(author.getByText("Accepted answer", { exact: true })).toBeVisible();
    await author.getByRole("button", { name: "Helpful · 0" }).click();
    await expect(author.getByRole("button", { name: "Helpful · 1" })).toHaveAttribute("aria-pressed", "true");
  } finally {
    await Promise.all([guideContext.close(), authorContext.close()]);
  }
});
