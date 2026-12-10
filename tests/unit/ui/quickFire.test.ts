import { describe, expect, it } from "vitest";
import { askFor } from "@/app/desk/QuickFire";
import type { PlanSummary, PresetRow } from "@/ui/api";

const plan = (prices?: number[]) =>
  ({
    breakdown: { buys: 0, sells: 0, ...(prices === undefined ? {} : { prices }) },
  }) as unknown as PlanSummary;
const preset = (recipe: PresetRow["recipe"]): PresetRow => ({
  id: "x",
  name: "n",
  pinned: true,
  sort: 0,
  absolute: false,
  recipe,
});

describe("quick-fire sentence", () => {
  it("market presets read as a market batch", () => {
    expect(
      askFor(preset({ kind: "market", symbol: "EURUSD", side: "BUY", count: 1, volume: 0.1 }), plan()),
    ).toEqual({ action: "market" });
  });
  it("ladder presets read the resolved first and last level back from the server's plan", () => {
    expect(
      askFor(preset({ kind: "ladder", symbol: "EURUSD", type: "BUY_LIMIT" }), plan([1.08, 1.075, 1.07])),
    ).toEqual({
      action: "ladder",
      type: "BUY_LIMIT",
      from: "1.08",
      to: "1.07",
    });
    expect(askFor(preset({ kind: "ladder", symbol: "EURUSD", type: "SELL_STOP" }), plan())).toMatchObject({
      from: "?",
      to: "?",
    });
  });
});
