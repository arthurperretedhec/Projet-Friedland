import { expect, test } from "@playwright/test";

// Histogramme « Score distribution » sur le cas test F&B (LBO primaire, VE 60, ticket 25, majoritaire) :
// le total des barres doit être le nombre de sociétés de la phrase résumé, et la phrase doit donner
// le même nombre de Tier 1 que le bouton « Tier 1 (n) ». Comptes exacts par tranche : lib/scoreHistogram.test.ts.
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

    // The summary line is the ranking's only key figures (the tiles are gone): its numbers must match the
    // bars and the "Tier 1 (n)" button.
    const summary = (await histogram.getByTestId("histogram-summary").textContent()) ?? "";
    const match = summary.match(/^(\d+) of (\d+) firms? reach(?:es)? Tier 1 · (\d+) ruled out by the filters$/);
    expect(match).not.toBeNull();
    const [tier1, ranked] = [Number(match![1]), Number(match![2])];
    const bandCounts = await histogram
      .getByTestId("histogram-band")
      .evaluateAll((rows) => rows.map((r) => Number(r.lastElementChild?.textContent?.match(/\d+$/)?.[0] ?? "NaN")));
    expect(bandCounts.reduce((a, b) => a + b, 0)).toBe(ranked);
    expect(bandCounts[0] + bandCounts[1]).toBe(tier1);
    await expect(page.getByRole("button", { name: "Show Tier 1 only" })).toContainText(`(${tier1})`);
    await expect(page.getByTestId("results").locator("dl")).toHaveCount(0); // no key-figure tiles any more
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

test("a deal no firm can do says so, with the number ruled out and what to try", async ({ page }) => {
  // Real response with the ranked firms removed: the empty state of the summary.
  await page.route("**/api/score", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, companies: [], counts: { ...body.counts, companies_ranked: 0 } } });
  });
  await page.goto("/");
  await page.getByLabel("Company name").fill("Nobody fits");
  await page.getByLabel("Sector").selectOption("food_beverage");
  await page.getByLabel("Enterprise value (€m)").fill("60");
  await page.getByLabel("Equity ticket sought (€m)").fill("25");
  await page.getByRole("button", { name: "Find buyers" }).click();
  await expect(page.getByTestId("results-summary")).toContainText(/No firm can do this deal · \d+ ruled out by the filters/);
  await expect(page.getByTestId("score-histogram")).toHaveCount(0);
});
