import { expect, test } from "@playwright/test";

import { EXAMPLE_DEAL, EXAMPLE_FUND } from "../lib/methodology";

// The Methodology page shows a real example: re-run it through the API so the page cannot drift from
// the engine. Screenshots at a laptop and a phone size go to test-results/ for a person to look at.

test("the worked example matches what the API returns today", async ({ request }) => {
  const res = await request.post("/api/score", { data: { ...EXAMPLE_DEAL.request, company_name: "Methodology example" } });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();

  expect(body.counts.strategies_total).toBe(EXAMPLE_DEAL.screened);
  expect(body.counts.strategies_excluded).toBe(EXAMPLE_DEAL.ruledOut);
  expect(body.counts.strategies_ranked).toBe(EXAMPLE_DEAL.passed);
  expect(body.companies).toHaveLength(EXAMPLE_DEAL.firms);

  const scores: number[] = body.companies.map((c: { score: number }) => c.score);
  expect(scores.filter((s) => s >= 80)).toHaveLength(EXAMPLE_DEAL.tiers[1]);
  expect(scores.filter((s) => s >= 60 && s < 80)).toHaveLength(EXAMPLE_DEAL.tiers[2]);
  expect(scores.filter((s) => s === EXAMPLE_DEAL.tie.score)).toHaveLength(EXAMPLE_DEAL.tie.firms);

  const fund = body.companies.find((c: { management_company: string }) => c.management_company === EXAMPLE_FUND.firm);
  expect(fund.best_strategy_name).toBe(EXAMPLE_FUND.strategy);
  expect(fund.score).toBe(EXAMPLE_FUND.score);
  expect(fund.confidence.criteria_known).toBe(EXAMPLE_FUND.known);
  expect(fund.warnings).toHaveLength(EXAMPLE_FUND.toCheck);
  const graded = fund.criteria.filter((c: { kind: string }) => c.kind === "graded");
  expect(graded.map((c: { id: string; points: number }) => [c.id, c.points])).toEqual(
    EXAMPLE_FUND.criteria.map((c) => [c.id, c.points]),
  );
});

for (const size of [
  { name: "desktop", width: 1366, height: 900 },
  { name: "mobile", width: 390, height: 844 },
]) {
  test(`methodology page reads in order, without sideways scroll (${size.width}x${size.height})`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto("/methodology");

    await expect(page.getByRole("heading", { level: 1 })).toContainText("How to read");
    for (const title of ["Who is ruled out", "What weighs most", "Score, tier, points to check", "What the tool cannot know", "Detailed rules"]) {
      await expect(page.getByRole("heading", { level: 2, name: title })).toBeVisible();
    }
    await expect(page.getByTestId("example-fund")).toContainText(EXAMPLE_FUND.firm);
    await expect(page.getByTestId("score-breakdown")).toBeVisible();

    // Detailed rules are folded, and open on click.
    const detail = page.locator("details", { hasText: "Equal scores" });
    await expect(detail).not.toHaveAttribute("open", "");
    await detail.locator("summary").click();
    await expect(detail.getByText("Fewest missing data")).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    await page.screenshot({ path: `test-results/methodology-${size.name}-${size.width}x${size.height}.png`, fullPage: true });
  });
}
