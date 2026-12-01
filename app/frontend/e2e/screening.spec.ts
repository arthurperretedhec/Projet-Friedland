import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

// Parcours principal sur la vraie base : décrire la cible, lancer le classement, choisir les fonds
// pour le PowerPoint, ouvrir l'aperçu du bandeau. Abenex Capital (SC5 d'acceptance.md, 90 calculé à
// la main) doit apparaître ; son bandeau montre Tethys (2026), lu sur le site d'Abenex.
const sizes = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
];

for (const size of sizes) {
  test(`screening: form, selection and banner preview (${size.width}x${size.height})`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto("/");

    // Formulaire vide : les erreurs s'affichent sous les champs, rien n'est envoyé.
    await page.getByRole("button", { name: "Find buyers" }).click();
    await expect(page.getByText("Required").first()).toBeVisible();

    await page.getByLabel("Company name").fill("Industrial SME (example)");
    await page.getByLabel("Website").fill("www.example.com");
    await page.getByLabel("Sector").selectOption("industrials");
    await page.getByLabel("Enterprise value (€m)").fill("40");
    await page.getByLabel("Equity ticket sought (€m)").fill("15");
    await expect(page.getByText("i.e. 38% of EV")).toBeVisible();
    await page.getByRole("button", { name: "Find buyers" }).click();

    const results = page.getByTestId("results");
    await expect(results).toBeVisible({ timeout: 15_000 });
    await expect(results.getByRole("heading", { level: 2 })).toContainText("Industrial SME (example)");
    const count = page.getByTestId("selection-bar").locator("span.text-lg");
    const before = Number((await count.textContent()) ?? "0");
    expect(before).toBeGreaterThan(0);

    await page.getByLabel("Funds shown per tier").selectOption("all");
    await page.getByLabel("Search a management company").fill("Abenex");
    const abenex = page.getByTestId("ranking-row").filter({ hasText: "Abenex Capital SAS" });
    await expect(abenex).toContainText("90");

    // Décocher Abenex (Tier 1, coché par défaut) retire un fonds de la sélection.
    await page.getByLabel("Include Abenex Capital SAS in the PowerPoint").uncheck();
    await expect(count).toHaveText(String(before - 1));
    // Étoile « intérêt exprimé » : le fonds revient dans la sélection.
    await page.getByLabel("Interest expressed by Abenex Capital SAS").click();
    await expect(count).toHaveText(String(before));

    // Aperçu du bandeau dans le panneau latéral.
    await abenex.getByRole("button", { name: /^Abenex Capital SAS/ }).click();
    const drawer = page.getByTestId("fund-drawer");
    await expect(drawer).toBeVisible();
    const banner = drawer.getByRole("figure", { name: "PowerPoint banner preview" });
    await expect(banner).toContainText("€[5-20]m");
    await expect(banner).toContainText("Tethys");
    await expect(banner).toContainText("(2026)");
    await expect(drawer.getByText("Why this score")).toBeVisible();
    // Abenex Industries 9.0 uses the published 5–20 M€ ticket from strategies.csv.
    await expect(drawer.getByTestId("drawer-ticket")).toContainText("€[5-20]m");
    await expect(drawer.getByTestId("drawer-ticket")).toContainText("Friedland database");
    await expect(drawer.getByText(/Screening uses 75% of the selected minimum/)).toBeVisible();
    await page.screenshot({
      path: `test-results/screening-${size.name}-${size.width}x${size.height}.png`,
      animations: "disabled",
    });
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
  });
}

test("food deal: DEMEA banner shows its food holdings with descriptions", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByLabel("Company name").fill("Fabulous French Brasseurs");
  await page.getByLabel("Sector").selectOption("food_beverage");
  await page.getByLabel("Enterprise value (€m)").fill("65");
  await page.getByLabel("Equity ticket sought (€m)").fill("30");
  await page.getByRole("button", { name: "Find buyers" }).click();
  await page.getByTestId("ranking-row").filter({ hasText: "DEMEA Agro SAS" }).getByRole("button", { name: /^DEMEA Agro SAS/ }).click();
  const banner = page.getByTestId("fund-drawer").getByRole("figure", { name: "PowerPoint banner preview" });
  await expect(banner).toContainText("Investments in F&B");
  // Site DEMEA (participations 2026) et sites des sociétés (descriptions), résumés par l'IA.
  await expect(banner.getByTestId("banner-sector")).toContainText("Polaris (2026) - Producer of omega-3 oils");
  await expect(banner.getByTestId("banner-sector")).toContainText("L2PI (2026)");
  // Measure once the panel has finished sliding in (two reads during the slide would not line up).
  await page.getByTestId("fund-drawer").evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  // Each banner column sits under its header box (shared grid), and the logo stays inside its column.
  const headBoxes = await banner.getByTestId("banner-grid").locator(":scope > div").evaluateAll((els) =>
    els.slice(0, 6).map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right]; }),
  );
  const cellBoxes = await banner.getByTestId("banner-grid").locator(":scope > div:nth-child(n+7) > div").evaluateAll((els) =>
    els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right]; }),
  );
  expect(cellBoxes).toHaveLength(6);
  cellBoxes.forEach(([l, r], i) => {
    expect(Math.abs(l - headBoxes[i][0])).toBeLessThan(1.5);
    expect(Math.abs(r - headBoxes[i][1])).toBeLessThan(1.5);
  });
  const logo = banner.getByTestId("banner-logo");
  await expect(logo).toBeVisible();
  const logoBox = (await logo.boundingBox())!;
  expect(logoBox.x).toBeGreaterThanOrEqual(headBoxes[0][0] - 0.5);
  expect(logoBox.x + logoBox.width).toBeLessThanOrEqual(headBoxes[0][1] + 0.5);
  // Barre de décomposition du score : 5 critères notés, 40 + 25 + 7,5 + 10 + 10 = 92,5 (calcul à la main).
  const breakdown = page.getByTestId("fund-drawer").getByTestId("score-breakdown");
  await expect(breakdown.getByTestId("score-segment")).toHaveCount(5);
  await expect(breakdown.getByRole("img")).toHaveAttribute("aria-label", /Lead capacity 7\.5 of 15/);
  await expect(breakdown).toContainText(/Sector\s*40 \/ 40/);
  // Comme la capture du parcours principal : animations coupées, sinon l'image est prise pendant le
  // fondu d'ouverture du panneau (250 ms) et montre la liste à travers lui.
  await page.screenshot({ path: "test-results/screening-food-demea-1440x900.png", animations: "disabled" });
});

test("tier buttons filter visible rows without selecting or greying them", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Company name").fill("Target");
  await page.getByLabel("Sector").selectOption("food_beverage");
  await page.getByLabel("Enterprise value (€m)").fill("65");
  await page.getByLabel("Equity ticket sought (€m)").fill("30");
  await page.getByRole("button", { name: "Find buyers" }).click();
  const count = page.getByTestId("selection-bar").locator("span.text-lg");
  const initialShortlist = await count.textContent();

  await page.getByRole("button", { name: "Show Tier 2 only" }).click();
  const tier2Rows = page.getByTestId("ranking-row");
  const tier2Count = await tier2Rows.count();
  expect(tier2Count).toBeGreaterThan(0);
  expect(tier2Count).toBeLessThanOrEqual(10);
  await expect(count).toHaveText(initialShortlist ?? ""); // visibility does NOT change selection
  for (const row of await tier2Rows.all()) {
    await expect(row.locator("td").nth(3)).toContainText("T2");
    await expect(row).not.toHaveClass(/opacity-55/);
  }
  await page.getByRole("button", { name: "Use visible funds only" }).click();
  await expect(count).toHaveText(String(tier2Count));
  await page.getByRole("button", { name: "Show Tier 3 only" }).click();
  await expect(count).toHaveText(String(tier2Count));
  await page.getByRole("button", { name: "Clear shortlist" }).click();
  await expect(count).toHaveText("0");
  await page.getByRole("button", { name: "Show all tiers" }).click();
});

test("screening preserves decimal ticket bounds across display and CSV", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Company name").fill("Industrial SME (example)");
  await page.getByLabel("Sector").selectOption("industrials");
  await page.getByLabel("Enterprise value (€m)").fill("40");
  await page.getByLabel("Equity ticket sought (€m)").fill("0.1125");
  await page.getByRole("button", { name: "Find buyers" }).click();
  await expect(page.getByTestId("results")).toBeVisible();
  await page.getByLabel("Funds shown per tier").selectOption("all");
  await page.getByLabel("Search a management company").fill("Capital Grand Est");

  const row = page.getByTestId("ranking-row").filter({ hasText: "Capital Grand Est SAS" });
  await expect(row).toContainText("€[0.15-4]m");
  await row.getByRole("checkbox", { name: /Include Capital Grand Est/ }).check();
  await row.getByRole("button", { name: /^Capital Grand Est SAS/ }).click();
  const drawer = page.getByTestId("fund-drawer");
  await expect(drawer.getByText("Screening ticket", { exact: true })).toBeVisible();
  await expect(drawer.getByTestId("drawer-ticket")).toContainText("€[0.15-4]m");
  await expect(drawer.getByRole("figure", { name: "PowerPoint banner preview" })).toContainText("€[0.15-4]m");
  await expect(drawer.getByText(/€0.15m × 0.75 = €0.1125m/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();

  const pendingDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const download = await pendingDownload;
  const csv = await readFile(await download.path(), "utf8");
  expect(csv).toContain("Screening ticket;Ticket source");
  expect(csv.split("\r\n").find((line) => line.startsWith("Capital Grand Est SAS;")))
    .toContain(";€[0.15-4]m;Friedland database;");
});


test("Top 10 per tier limits visible rows while shortlist stays independent", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Company name").fill("Target");
  await page.getByLabel("Sector").selectOption("food_beverage");
  await page.getByLabel("Enterprise value (€m)").fill("65");
  await page.getByLabel("Equity ticket sought (€m)").fill("30");
  await page.getByRole("button", { name: "Find buyers" }).click();
  const count = page.getByTestId("selection-bar").locator("span.text-lg");
  const initiallySelected = await count.textContent();
  await page.getByRole("button", { name: "Show Tier 2 only" }).click();
  await page.getByLabel("Funds shown per tier").selectOption("10");
  const ten = await page.getByTestId("ranking-row").count();
  expect(ten).toBeGreaterThan(0);
  expect(ten).toBeLessThanOrEqual(10);
  await expect(count).toHaveText(initiallySelected ?? "");
  await page.getByLabel("Funds shown per tier").selectOption("all");
  const all = await page.getByTestId("ranking-row").count();
  expect(all).toBeGreaterThanOrEqual(ten);
  await page.getByLabel("Funds shown per tier").selectOption("10");
  await page.getByRole("button", { name: "Use visible funds only" }).click();
  await expect(count).toHaveText(String(ten));
  await page.getByRole("button", { name: "Add visible funds" }).click();
  await expect(count).toHaveText(String(ten)); // idempotent action
});

test("the navigation links Screening, Methodology and About", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Sections" });
  await expect(nav.getByRole("link", { name: "Screening" })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "Methodology" }).click();
  await expect(page).toHaveURL(/\/methodology$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("How to read");
  await expect(page.getByRole("heading", { name: "What weighs most" })).toBeVisible();
  await nav.getByRole("link", { name: "About" }).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByRole("heading", { name: "The founding team" })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(6);
  await nav.getByRole("link", { name: "Screening" }).click();
  await expect(page).toHaveURL(/\/$/);
});
