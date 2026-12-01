import { expect, type Page, test } from "@playwright/test";

// Loading and motion states. The score API is slowed down on purpose (page.route) so the waiting
// states can be seen; the app itself adds no delay.

async function fillDeal(page: Page, ticket: string) {
  await page.getByLabel("Company name").fill("Industrial SME (example)");
  await page.getByLabel("Sector").selectOption("industrials");
  await page.getByLabel("Enterprise value (€m)").fill("40");
  await page.getByLabel("Equity ticket sought (€m)").fill(ticket);
}

async function slowScore(page: Page, ms: number) {
  await page.route("**/api/score", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    await route.continue();
  });
}

/** Number of animations running on the elements matched by `selector` (Web Animations API). */
async function running(page: Page, selector: string) {
  return page.locator(selector).evaluateAll((els) => els.reduce((n, el) => n + el.getAnimations().length, 0));
}

test("first ranking shows skeletons, a new ranking keeps the previous one on screen", async ({ page }) => {
  await page.goto("/");
  await slowScore(page, 700);
  await fillDeal(page, "15");
  await page.getByRole("button", { name: "Find buyers" }).click();
  await expect(page.getByTestId("results-skeleton")).toBeVisible();
  await expect(page.getByTestId("results")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("results-skeleton")).toHaveCount(0);

  // New ranking: the previous results stay, marked busy, then are replaced (no blank screen).
  await page.getByLabel("Equity ticket sought (€m)").fill("25");
  await page.getByRole("button", { name: "Find buyers" }).click();
  await expect(page.locator('[aria-busy="true"]').getByTestId("results")).toBeVisible();
  await expect(page.getByTestId("results-skeleton")).toHaveCount(0);
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByTestId("results")).toBeVisible();
});

test("score bars fill, rows slide on a tier change, the shortlist count beats, the panel slides in and out", async ({ page }) => {
  await page.goto("/");
  await fillDeal(page, "15");
  await page.getByRole("button", { name: "Find buyers" }).click();
  await expect(page.getByTestId("results")).toBeVisible({ timeout: 15_000 });
  // Bars carry the fill animation (it may already be over: checked through its CSS name).
  const barAnimation = await page.locator(".bar-grow").first().evaluate((el) => getComputedStyle(el).animationName);
  expect(barAnimation).toBe("bar-grow");

  // Tier 2 only: the Tier 2 rows move up from where they were, so some rows are sliding.
  await page.getByRole("button", { name: "Show Tier 2 only" }).click();
  expect(await running(page, "[data-flip-key]")).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Show all tiers" }).click();

  // Untick a fund: the shortlist count gives a short beat.
  await page.getByTestId("ranking-row").first().getByRole("checkbox").first().click();
  expect(await running(page, '[data-testid="pulse-number"]')).toBeGreaterThan(0);

  // The panel slides in, then out on Escape, and is removed once it has left.
  await page.getByTestId("ranking-row").first().getByRole("button").last().click();
  const drawer = page.getByTestId("fund-drawer");
  await expect(drawer).toBeVisible();
  expect(await drawer.evaluate((el) => getComputedStyle(el).animationName)).toBe("drawer-in");
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveClass(/drawer-exit/);
  await expect(drawer).toHaveCount(0);
});

test("with reduced motion, nothing moves: the panel closes at once and focus returns to the fund", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await fillDeal(page, "15");
  await page.getByRole("button", { name: "Find buyers" }).click();
  await page.getByRole("button", { name: "Show Tier 2 only" }).click();
  expect(await running(page, "[data-flip-key]")).toBe(0);
  await page.getByRole("button", { name: "Show all tiers" }).click();

  const abenex = page.getByRole("button", { name: /^Abenex Capital SAS/ });
  await abenex.click();
  const drawer = page.getByTestId("fund-drawer");
  await expect(drawer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0, { timeout: 100 });
  await expect(abenex).toBeFocused();
});
