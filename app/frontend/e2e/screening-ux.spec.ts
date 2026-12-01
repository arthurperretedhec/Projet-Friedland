import { expect, type Page, test } from "@playwright/test";

// Ergonomie du formulaire de screening (audit du 2026-12-01, points 1 à 4), à 1440 et 390 px.
const sizes = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
];

async function fillTestCase(page: Page) {
  await page.getByLabel("Company name").fill("Audit Test SAS");
  await page.getByLabel("Sector").selectOption("software_it");
  await page.getByLabel("Enterprise value (€m)").fill("40");
  await page.getByLabel("Equity ticket sought (€m)").fill("15");
}

for (const size of sizes) {
  test.describe(`screening form (${size.width}x${size.height})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto("/");
    });

    test("1 · Find buyers is on screen without scrolling, and Enter submits", async ({ page }) => {
      const button = page.getByRole("button", { name: "Find buyers" });
      // Au chargement, le bouton est entièrement dans la fenêtre, sans défilement.
      const box = await button.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height).toBeLessThanOrEqual(size.height);
      await expect(button).toBeInViewport();

      // Toujours visible en haut du formulaire (champ Company name à l'écran).
      await page.getByLabel("Company name").scrollIntoViewIfNeeded();
      await expect(button).toBeInViewport();

      // Entrée dans un champ lance le classement.
      await fillTestCase(page);
      await page.getByLabel("Equity ticket sought (€m)").press("Enter");
      await expect(page.getByTestId("results")).toBeVisible({ timeout: 15_000 });
    });

    test("2 · after a search the results heading is on screen", async ({ page }) => {
      await fillTestCase(page);
      await page.getByRole("button", { name: "Find buyers" }).click();
      const heading = page.getByTestId("results").getByRole("heading", { level: 2 });
      await expect(heading).toHaveText("Audit Test SAS", { timeout: 15_000 });
      await expect(heading).toBeInViewport();
      // Sous 1024 px, les résultats sont sous le formulaire : le focus y est amené.
      if (size.width < 1024) await expect(heading).toBeFocused();
    });

    test("3 · compact header and intro, folded once results are shown", async ({ page }) => {
      // Mesures du 2026-12-01 avant ce changement : champ Company name à 427 px (1440) et 497 px (390).
      const field = await page.getByLabel("Company name").boundingBox();
      expect(field!.y).toBeLessThanOrEqual(size.width < 1024 ? 420 : 380);

      // L'en-tête reste collé en haut à partir de 1024 px ; sur mobile il défile avec la page.
      await page.mouse.wheel(0, 600);
      const header = page.getByRole("banner");
      if (size.width < 1024) await expect(header).not.toBeInViewport();
      else await expect(header).toBeInViewport();

      const intro = page.getByTestId("hero-intro");
      await expect(intro).toBeVisible();
      await fillTestCase(page);
      await page.getByRole("button", { name: "Find buyers" }).click();
      await expect(page.getByTestId("results")).toBeVisible({ timeout: 15_000 });
      await expect(intro).toBeHidden();
      await expect(page.getByRole("heading", { name: "Find the right financial partners" })).toBeAttached();
    });

    test("4 · amounts are checked while typing; mandatory fields are marked before submit", async ({ page }) => {
      // Les 4 champs à remplir portent un astérisque et aria-required, avant tout envoi.
      for (const label of ["Company name", "Sector", "Enterprise value (€m)", "Equity ticket sought (€m)"]) {
        await expect(page.getByLabel(label)).toHaveAttribute("aria-required", "true");
        await expect(page.locator("label", { hasText: label })).toContainText("*");
      }
      await expect(page.getByLabel("Website")).not.toHaveAttribute("aria-required", "true");

      const ev = page.getByLabel("Enterprise value (€m)");
      const ticket = page.getByLabel("Equity ticket sought (€m)");
      // Ticket > VE : signalé dès qu'on quitte le champ, sans cliquer sur Find buyers.
      await ev.fill("10");
      await ticket.fill("15");
      await ticket.press("Tab");
      await expect(page.locator("#ticket-error")).toHaveText("The equity ticket cannot exceed the EV");
      await expect(ticket).toHaveAttribute("aria-invalid", "true");
      // Le champ qui a le focus n'est pas caché sous la barre collante « Find buyers » (WCAG 2.4.11).
      await ticket.scrollIntoViewIfNeeded();
      const field = await ticket.boundingBox();
      const bar = await page.getByTestId("submit-bar").boundingBox();
      expect(field!.y + field!.height).toBeLessThanOrEqual(bar!.y);
      await ev.fill("40");
      await expect(page.locator("#ticket-error")).toHaveCount(0);
      await expect(page.getByText("i.e. 38% of EV")).toBeVisible();

      // Montant négatif : refusé en quittant le champ.
      await ev.fill("-5");
      await ev.press("Tab");
      await expect(page.locator("#ev-error")).toHaveText("Enter an amount in €m, e.g. 12.5");
      await expect(ev).toHaveAttribute("aria-invalid", "true");
      await ev.fill("40");
      await expect(page.locator("#ev-error")).toHaveCount(0);

      // Rien n'a été envoyé : pas de résultats, et pas de « Required » tant qu'on n'a pas soumis.
      await expect(page.getByTestId("results")).toHaveCount(0);
      await expect(page.locator("#company-name-error")).toHaveCount(0);
    });

    test("4 · typing a valid amount key by key shows no error on the way", async ({ page }) => {
      const ev = page.getByLabel("Enterprise value (€m)");
      const ticket = page.getByLabel("Equity ticket sought (€m)");
      await ticket.fill("15");
      await ticket.press("Tab");
      // « 1 », « 12 », « 12. » (et « 0 », « 0. » pour 0.5) : jamais d'erreur rouge avant de quitter le champ.
      for (const amount of ["12.5", "0.5"]) {
        await ev.fill("");
        for (const key of amount) {
          await ev.press(key);
          await expect(page.locator("#ev-error")).toHaveCount(0);
          await expect(page.locator("#ticket-error")).toHaveCount(0);
        }
      }
      // 0.5 < 15 : signalé seulement en quittant la VE.
      await ev.press("Tab");
      await expect(page.locator("#ticket-error")).toHaveText("The equity ticket cannot exceed the EV");
    });

    test("1 · no element focused with Tab is hidden under the sticky Find buyers bar", async ({ page }) => {
      // Parcours clavier réel du formulaire (WCAG 2.4.11) ; pour une radio invisible, on mesure son bouton.
      await page.getByLabel("Company name").focus();
      const bar = page.getByTestId("submit-bar");
      for (let i = 0; i < 14; i++) {
        const name = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.id ?? "");
        const box = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement;
          const target = el.matches("input[type=radio]") ? el.closest("label")! : el;
          const r = target.getBoundingClientRect();
          return { top: r.top, bottom: r.bottom, submit: el.getAttribute("type") === "submit" };
        });
        if (box.submit) break;
        const barTop = (await bar.boundingBox())!.y;
        expect(box.bottom, `focused element ${i} (${name}) is above the bar`).toBeLessThanOrEqual(barTop);
        await page.keyboard.press("Tab");
      }
    });

    test("4 · an amount error from submit disappears once the other amount fixes it", async ({ page }) => {
      // Ticket > VE refusé à l'envoi, puis corrigé en relevant la VE (pas le ticket) : plus d'erreur périmée.
      await page.getByLabel("Enterprise value (€m)").fill("10");
      await page.getByLabel("Equity ticket sought (€m)").fill("15");
      await page.getByRole("button", { name: "Find buyers" }).click();
      await expect(page.locator("#ticket-error")).toHaveText("The equity ticket cannot exceed the EV");
      await page.getByLabel("Enterprise value (€m)").fill("40");
      await expect(page.locator("#ticket-error")).toHaveCount(0);
      await expect(page.getByText("i.e. 38% of EV")).toBeVisible();
      // Les autres erreurs de l'envoi restent jusqu'à ce que leur champ soit corrigé.
      await expect(page.locator("#company-name-error")).toHaveText("Required");
    });
  });
}
