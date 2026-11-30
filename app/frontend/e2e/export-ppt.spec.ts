import { copyFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

// PowerPoint export on the real database: top 5 of each tier in the shortlist, one fund starred,
// "Export PPT" downloads a .pptx next to the CSV export. The file is checked slide by slide in
// lib/pptExport.test.ts; here we check that the browser journey produces a real file.
// PPT_OUT=<path> keeps a copy of the downloaded file (for a visual comparison with the reference).
test("Export PPT downloads a PowerPoint of the shortlist; Export CSV still works", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Company name").fill("Fabulous French Brasseurs");
  await page.getByLabel("Sector").selectOption("food_beverage");
  await page.getByLabel("Enterprise value (€m)").fill("65");
  await page.getByLabel("Equity ticket sought (€m)").fill("30");
  await page.getByRole("button", { name: "Find buyers" }).click();
  await expect(page.getByTestId("results")).toBeVisible({ timeout: 15_000 });

  await page.getByLabel("Funds shown per tier").selectOption("5");
  await page.getByRole("button", { name: "Use visible funds only" }).click();
  const firstRow = page.getByTestId("ranking-row").first();
  await firstRow.getByLabel(/^Interest expressed by /).click();

  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  expect((await csv).suggestedFilename()).toMatch(/\.csv$/);

  const ppt = page.waitForEvent("download", { timeout: 60_000 });
  await page.getByRole("button", { name: "Export PPT" }).click();
  const file = await ppt;
  expect(file.suggestedFilename()).toBe("financial-partners-Fabulous-French-Brasseurs.pptx");
  const path = await file.path();
  expect(path).toBeTruthy();
  if (process.env.PPT_OUT) await copyFile(path!, process.env.PPT_OUT);
  await expect(page.getByTestId("selection-bar").getByRole("alert")).toHaveCount(0);
});
