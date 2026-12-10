import { describe, expect, it } from "vitest";
import { batchBreakeven, batchCancel, batchLevels } from "@/ui/batchActions";

describe("batch actions (R9.9): shape the request, catch typos, decide nothing", () => {
  it("levels: only what was typed is sent, scoped to the batch", () => {
    expect(batchLevels("EURUSD", 7, "", "1.2")).toEqual({
      ok: true,
      body: { action: "levels", filter: { symbol: "EURUSD", side: "ALL", batch: 7 }, takeProfit: 1.2 },
    });
    expect(batchLevels("EURUSD", 7, "1,05", " ")).toMatchObject({ ok: true, body: { stopLoss: 1.05 } });
  });
  it("levels: nothing typed, or something that isn't a price, is refused before any request", () => {
    expect(batchLevels("EURUSD", 7, "", "")).toEqual({ ok: false, message: "Enter an SL, a TP, or both." });
    expect(batchLevels("EURUSD", 7, "abc", "")).toEqual({ ok: false, message: "SL and TP must be prices." });
    expect(batchLevels("EURUSD", 7, "0", "")).toMatchObject({ ok: false });
  });
  it("break-even: blank means 0 points, whole non-negative numbers only", () => {
    expect(batchBreakeven("EURUSD", 7, "")).toMatchObject({ ok: true, body: { offsetPoints: 0 } });
    expect(batchBreakeven("EURUSD", 7, "15")).toMatchObject({ ok: true, body: { offsetPoints: 15 } });
    for (const bad of ["-1", "1.5", "x"]) expect(batchBreakeven("EURUSD", 7, bad).ok).toBe(false);
  });
  it("cancel is scoped to the batch", () => {
    expect(batchCancel("EURUSD", 7)).toEqual({
      action: "cancel",
      filter: { symbol: "EURUSD", side: "ALL", batch: 7 },
    });
  });
});
