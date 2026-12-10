import { expect, test } from "@playwright/test";
import { signInWithRecovery } from "./helpers";

test("Batches card: a fired batch shows up with its number, can be set to SL/TP through the sheet, and closed on its own", async ({
  page,
}) => {
  await signInWithRecovery(page, 6);
  await page.getByRole("combobox", { name: "Symbol" }).selectOption("EURUSD");
  await page.getByRole("tab", { name: "Orders", exact: true }).click();
  await page.getByLabel("Lots each", { exact: true }).fill("0.05");
  await page.getByLabel("Orders", { exact: true }).fill("2");
  await page.getByLabel(/^Stop loss/).fill("150");
  await page.getByRole("button", { name: "Preview buys" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Buy 2 EURUSD" }).click();
  await expect(page.getByRole("status").filter({ hasText: "All 2 done" })).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();

  const card = page.getByRole("region", { name: "Batches" });
  await expect(card).toContainText("Batch #");
  await card
    .getByRole("button", { name: /Batch #/ })
    .first()
    .click();

  // Manage just this batch: a bad price is caught on the phone; a good one goes through the normal sheet.
  await card.getByLabel("Take profit").fill("abc");
  await card.getByRole("button", { name: "Preview SL / TP" }).click();
  await expect(card.getByRole("alert")).toContainText("must be prices");
  await card.getByLabel("Take profit").fill("1.2");
  await card.getByRole("button", { name: "Preview SL / TP" }).click();
  await expect(page.getByRole("dialog")).toContainText("TP 1.2");
  await page.getByRole("dialog").getByRole("button", { name: "Confirm 2" }).click();
  await expect(page.getByRole("status").filter({ hasText: "All 2 done" })).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();

  // Two taps close the batch (its card is still open from above).
  const close = card.getByRole("button", { name: /Close batch #/ });
  await close.click();
  await card.getByRole("button", { name: /Tap again: close batch #/ }).click();
  await expect(page.getByRole("status").filter({ hasText: /done/ })).toBeVisible();
});
