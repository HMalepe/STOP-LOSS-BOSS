import { expect, test } from "@playwright/test";
import { signInWithRecovery } from "./helpers";

test("Orders tab: a market batch needs its stop, previews risk and margin, runs; a ladder places; Cancel removes only pending", async ({
  page,
}) => {
  await signInWithRecovery(page, 4);
  await page.getByRole("combobox", { name: "Symbol" }).selectOption("EURUSD");
  await page.getByRole("tab", { name: "Orders", exact: true }).click();

  // Market: no stop typed and No-stop not switched on → refused here, nothing sent.
  await page.getByLabel("Lots each", { exact: true }).fill("0.05");
  await page.getByLabel("Orders", { exact: true }).fill("3");
  await page.getByRole("button", { name: "Preview buys" }).click();
  await expect(page.getByRole("alert").first()).toContainText("No stop");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // With a stop: the sheet shows what is at risk, the margin against free, the batch number.
  await page.getByLabel(/^Stop loss/).fill("150");
  await page.getByRole("button", { name: "Preview buys" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toContainText("Buy 3 EURUSD orders at market");
  await expect(sheet).toContainText("At risk");
  await expect(sheet).toContainText("Margin");
  await expect(sheet).toContainText("Batch");
  await sheet.getByRole("button", { name: "Buy 3 EURUSD" }).click();
  await expect(page.getByRole("status").filter({ hasText: "All 3 done" })).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();

  // Ladder: three buy limits below the market, each with its stop.
  await page.getByRole("tab", { name: "Ladder", exact: true }).click();
  await page.getByLabel("From", { exact: true }).fill("1.07000");
  await page.getByLabel("To", { exact: true }).fill("1.06900");
  await page.getByLabel("Levels", { exact: true }).fill("3");
  await page.getByLabel("Lots each", { exact: true }).fill("0.05");
  await page.getByLabel(/^Stop loss/).fill("150");
  await page.getByRole("button", { name: "Preview ladder" }).click();
  await expect(page.getByRole("dialog")).toContainText("Place 3 BUY LIMIT orders on EURUSD");
  await page.getByRole("dialog").getByRole("button", { name: "Buy 3 EURUSD" }).click();
  await expect(page.getByRole("status").filter({ hasText: "All 3 done" })).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();

  // Cancel: pick the batch that has pending orders; positions stay.
  await page.getByRole("tab", { name: "Cancel", exact: true }).click();
  await page
    .getByRole("radio", { name: /Batch #\d+/ })
    .first()
    .check();
  await page.getByRole("button", { name: "Preview cancel" }).click();
  await expect(page.getByRole("dialog")).toContainText("Open positions are not touched");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Confirm/ })
    .click();
  await expect(page.getByRole("status").filter({ hasText: /All \d+ done/ })).toBeVisible();
});
