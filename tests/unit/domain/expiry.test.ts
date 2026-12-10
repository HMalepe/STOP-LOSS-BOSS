import { describe, expect, it } from "vitest";
import { expiryProblem } from "@/domain/expiry";
import type { SymbolSpec } from "@/domain/types";

const SPEC: SymbolSpec = {
  symbol: "XAUUSD",
  digits: 2,
  point: 0.01,
  tickSize: 0.01,
  stopsLevel: 0,
  freezeLevel: 0,
  volumeMin: 0.01,
  volumeMax: 100,
  volumeStep: 0.01,
};
const NOW = Date.parse("2026-12-10T12:00:00Z");
const with_ = (m: string[]): SymbolSpec => ({ ...SPEC, expirationModes: m });

describe("R9.12 expiry", () => {
  it("no list from the feed: DAY, GTC and a future time are fine (the broker's refusal is the backstop)", () => {
    expect(expiryProblem({ type: "DAY" }, SPEC, NOW)).toBeNull();
    expect(expiryProblem({ type: "GTC" }, SPEC, NOW)).toBeNull();
    expect(expiryProblem({ type: "SPECIFIED", time: "2026-12-11T00:00:00Z" }, SPEC, NOW)).toBeNull();
    expect(expiryProblem({ type: "GTC" }, with_([]), NOW)).toBeNull();
  });
  it("a mode the symbol doesn't list is refused in plain words", () => {
    const only = with_(["SYMBOL_EXPIRATION_GTC"]);
    expect(expiryProblem({ type: "GTC" }, only, NOW)).toBeNull();
    expect(expiryProblem({ type: "DAY" }, only, NOW)).toBe(
      "XAUUSD doesn't accept end of day expiry on pending orders. Pick another.",
    );
    expect(expiryProblem({ type: "SPECIFIED", time: "2026-12-11T00:00:00Z" }, only, NOW)).toMatch(
      /a chosen time/,
    );
  });
  it("SPECIFIED_DAY also satisfies a chosen time", () => {
    expect(
      expiryProblem(
        { type: "SPECIFIED", time: "2026-12-11T00:00:00Z" },
        with_(["SYMBOL_EXPIRATION_SPECIFIED_DAY"]),
        NOW,
      ),
    ).toBeNull();
  });
  it("a past, equal-to-now or unreadable time is refused whatever the symbol allows", () => {
    for (const time of ["2026-12-10T11:59:59Z", "2026-12-10T12:00:00Z"]) {
      expect(expiryProblem({ type: "SPECIFIED", time }, SPEC, NOW)).toBe(
        "The expiry time is already in the past.",
      );
    }
    expect(expiryProblem({ type: "SPECIFIED", time: "nonsense" }, SPEC, NOW)).toMatch(/isn't a valid/);
  });
});
