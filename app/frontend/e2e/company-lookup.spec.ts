import { expect, test } from "@playwright/test";

// Recherche de l'entreprise par son site : désactivée ici, car npm run verify utilise demoEnv
// (COMPANY_LOOKUP=off), comme npm run demo. Le bouton doit l'expliquer, sans appeler internet ni gêner le formulaire.
test("company lookup is switched off with the demo settings and says so", async ({ page }) => {
  await page.goto("/");
  const button = page.getByRole("button", { name: "Find the company from its website" });
  await expect(button).toBeDisabled();

  await page.getByLabel("Website").fill("www.example.com");
  await button.click();
  await expect(page.getByTestId("lookup-disabled")).toContainText("COMPANY_LOOKUP=live");

  // Un nouveau site efface le message ; le reste du formulaire n'a pas bougé.
  await page.getByLabel("Website").fill("www.example.fr");
  await expect(page.getByTestId("lookup-disabled")).toHaveCount(0);
  await expect(page.getByLabel("Sector")).toHaveValue("");
});
