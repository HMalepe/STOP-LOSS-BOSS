import { expect, test } from "@playwright/test";
import { signInWithRecovery } from "./helpers";

test("Quick fire: save a market preset, flip it to SELL, fire it through the normal confirm sheet", async ({
  page,
}) => {
  await signInWithRecovery(page, 5);
  await page.getByRole("combobox", { name: "Symbol" }).selectOption("EURUSD");

  // Nothing pinned yet → no strip.
  await expect(page.getByRole("region", { name: "Quick fire" })).toHaveCount(0);

  // Save from the Market form (same parsing as a preview: a name is required, a stop is required).
  await page.getByRole("tab", { name: "Orders", exact: true }).click();
  await page.getByLabel("Lots each", { exact: true }).fill("0.05");
  await page.getByLabel("Orders", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert").first()).toContainText("name");
  await page.getByLabel("Save as quick-fire preset").fill("Scalp two");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert").first()).toContainText("No stop");
  await page.getByLabel(/^Stop loss/).fill("150");
  await page.getByRole("button", { name: "Save", exact: true }).click();

  const strip = page.getByRole("region", { name: "Quick fire" });
  await expect(strip).toContainText("Scalp two");
  await expect(strip).toContainText("Buy 2 × 0.05");

  // Flip to SELL, fire: a fresh plan, the same sheet, nothing sent until Confirm.
  await strip.getByRole("button", { name: "Sell", exact: true }).click();
  await expect(strip).toContainText("Sell 2 × 0.05");
  await strip.getByRole("button", { name: "Fire Scalp two" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toContainText("Sell 2 EURUSD orders at market");
  await expect(sheet).toContainText("At risk");
  await sheet.getByRole("button", { name: "Sell 2 EURUSD" }).click();
  await expect(page.getByRole("status").filter({ hasText: "All 2 done" })).toBeVisible();
});
