import { expect, test } from "@playwright/test";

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
  await page.goto("/resources");
  await expect(page.getByRole("link", { name: /Student visa portal/ })).toHaveAttribute("href", /visa\.educationmalaysia\.gov\.my/);
});

test("visitors are sent to sign-in when they try to post", async ({ page }) => {
  await page.goto("/ask");
  await expect(page).toHaveURL(/auth\?next=%2Fask/);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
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
