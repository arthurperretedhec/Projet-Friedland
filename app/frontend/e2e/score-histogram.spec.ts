import { expect, test } from "@playwright/test";

// Histogramme « Score distribution » sur le cas test F&B (LBO primaire, VE 60, ticket 25, majoritaire) :
// le total des barres doit être le nombre de « Compatible companies » affiché, et la phrase doit donner
// le même nombre de Tier 1 que le compteur. Comptes exacts par tranche : lib/scoreHistogram.test.ts.
const sizes = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
];

for (const size of sizes) {
  test(`score distribution matches the ranking (${size.width}x${size.height})`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto("/");
    await page.getByLabel("Company name").fill("Maison Durand Traiteur");
    await page.getByLabel("Sector").selectOption("food_beverage");
    await page.getByLabel("Enterprise value (€m)").fill("60");
    await page.getByLabel("Equity ticket sought (€m)").fill("25");
    await page.getByRole("button", { name: "Find buyers" }).click();

    const histogram = page.getByTestId("score-histogram");
    await expect(histogram).toBeVisible({ timeout: 15_000 });
    await expect(histogram.getByTestId("histogram-band")).toHaveCount(5);

    const counter = async (label: string) =>
      Number(await page.getByTestId("results").locator("dl > div").filter({ hasText: label }).locator("dd").textContent());
    const ranked = await counter("Compatible companies");
    const tier1 = await counter("Tier 1");
    const bandCounts = await histogram
      .getByTestId("histogram-band")
      .evaluateAll((rows) => rows.map((r) => Number(r.lastElementChild?.textContent?.match(/\d+$/)?.[0] ?? "NaN")));
    expect(bandCounts.reduce((a, b) => a + b, 0)).toBe(ranked);
    expect(bandCounts[0] + bandCounts[1]).toBe(tier1);
    await expect(histogram.getByTestId("histogram-summary")).toHaveText(`${tier1} of ${ranked} firms reach Tier 1`);
    await expect(histogram).toContainText("Tier 1 ≥ 80");
    await expect(histogram).toContainText("Tier 2 ≥ 60");
    await expect(histogram.getByRole("img")).toHaveAttribute("aria-label", /^Score distribution: 90–100: \d+ firms?;/);

    // Pas de défilement horizontal de la page, même en 390 px.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    await histogram.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/score-histogram-${size.name}-${size.width}x${size.height}.png`, animations: "disabled" });
  });
}
