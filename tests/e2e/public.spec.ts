import { expect, test } from "@playwright/test";

test.describe("public navigation", () => {
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("campusrelay-tour-v1", "1"));
});

test("home search opens the public board", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Studying abroad/ })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search questions", exact: true }).fill("campus housing");
  await page.getByRole("button", { name: "Search questions" }).click();
  await expect(page).toHaveURL(/board\?q=campus/);
  await expect(page.getByRole("heading", { name: "Question board", exact: true })).toBeVisible();
});

test("the public directory and official resources are browsable", async ({ page }) => {
  await page.goto("/universities");
  await page.getByRole("link", { name: /INTI International University/ }).click();
  await expect(page.getByRole("heading", { name: "INTI International University" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Official website/ })).toHaveAttribute("href", /newinti\.edu\.my/);
  await expect(page.getByRole("heading", { name: "Estimated tuition fees" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Ask a question about INTI/ })).toHaveAttribute("href", "/ask?university=inti");
  await page.goto("/resources");
  await expect(page.getByRole("link", { name: /Student visa portal/ })).toHaveAttribute("href", /visa\.educationmalaysia\.gov\.my/);
  const filters = page.getByRole("navigation", { name: "Resource categories" });
  await filters.getByRole("link", { name: "Housing & Rentals" }).click();
  await expect(page.getByRole("link", { name: /PropertyGuru Malaysia/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Visas & Immigration" })).toHaveCount(0);
  await filters.getByRole("link", { name: "Car Rentals & Transport" }).click();
  await expect(page.getByRole("link", { name: /Klook Car Rentals/ })).toBeVisible();
  const socar = page.getByRole("link", { name: /SOCAR Malaysia/ });
  await expect(socar.getByText("Service ended", { exact: true })).toBeVisible();
});

test("visitors can ask anonymously and still reach sign-in", async ({ page }) => {
  await page.goto("/ask");
  await expect(page.getByRole("button", { name: "Post anonymous question" })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "log in", exact: true }).click();
  await expect(page).toHaveURL(/auth\?next=%2Fask/);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});

test("the admin route sends anonymous visitors home", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: /Studying abroad/ })).toBeVisible();
});

for (const width of [375, 768, 1024, 1440]) {
  test(`home and board fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 920 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Studying abroad/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width <= 780) {
      const nav = page.getByRole("navigation", { name: "Mobile navigation" });
      await expect(nav).toBeVisible();
      await nav.getByRole("link", { name: "Question board" }).click();
    } else {
      await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Question board" }).click();
    }
    await expect(page.getByRole("heading", { name: "Question board", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
});

test("first-visit tour is skippable, persists, and can be replayed", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 690 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const tour = page.getByRole("dialog");
  await expect(tour.getByRole("heading", { name: "Find answers from students" })).toBeVisible();
  await tour.getByRole("button", { name: "Next" }).click();
  await expect(tour.getByRole("heading", { name: "Ask the people who’ve been there" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tour).toBeHidden();
  await page.reload();
  await expect(tour).toBeHidden();
  await page.getByRole("button", { name: "Take a tour" }).click();
  await expect(tour.getByRole("heading", { name: "Find answers from students" })).toBeVisible();
  await tour.getByRole("button", { name: "Settle in" }).click();
  await tour.getByRole("button", { name: "Start exploring" }).click();
  await expect(tour).toBeHidden();
});

test("the board keeps a visitor’s theme after navigation", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("campusrelay-tour-v1", "1"));
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/board");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Switch between light and dark mode" }).filter({ visible: true }).first().click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.goto("/universities");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("confirmation recovery preserves the original destination", async ({ page }) => {
  await page.goto("/auth/confirm?code=already-used-code&next=%2Fask&guide=1");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "try logging in" })).toBeVisible();
  await page.getByRole("link", { name: "Send a new link" }).click();
  await expect(page).toHaveURL(/auth\/resend\?next=%2Fask&guide=1/);
  await expect(page.getByRole("heading", { name: "Send a new confirmation link" })).toBeVisible();
});

test("unopened verification links wait for the user's confirmation", async ({ page }) => {
  await page.goto("/auth/confirm?token_hash=test-token-hash&type=email");
  await expect(page.getByRole("button", { name: "Confirm and continue" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Confirm your email" })).toBeVisible();
});

test("university comparison persists, caps selection, and opens a shareable matrix", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("campusrelay-tour-v1", "1"));
  await page.goto("/universities");
  const controls = page.getByRole("button", { name: /^Compare / });
  await expect(controls.first()).toBeEnabled();
  await controls.first().press("Enter");
  await expect(controls.first()).toHaveAttribute("aria-pressed", "true");
  const dock = page.getByRole("complementary", { name: /Compare campuses/ });
  await expect(dock.getByRole("button", { name: "Compare now (1)" })).toBeDisabled();
  await controls.nth(1).click();
  await controls.nth(2).click();
  await controls.nth(3).click();
  await expect(controls.nth(3)).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText("Three campuses selected. Remove one to add another.")).toBeAttached();
  await page.reload();
  await expect(dock.getByRole("link", { name: "Compare now (3)" })).toBeVisible();
  await dock.getByRole("button", { name: /^Remove/ }).first().click();
  await dock.getByRole("link", { name: "Compare now (2)" }).click();
  await expect(page).toHaveURL(/\/universities\/compare\?campuses=/);
  await expect(page.getByRole("table").locator("thead").getByRole("columnheader")).toHaveCount(3);
  await expect(page.getByRole("rowheader", { name: "Undergraduate" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const matrix = page.getByRole("region", { name: /University comparison matrix/ });
  await matrix.focus();
  await expect(matrix).toBeFocused();
  expect(await matrix.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
