import { describe, expect, it } from "vitest";
import { fillingFor } from "@/domain/fill";
import type { SymbolSpec } from "@/domain/types";

const SPEC: SymbolSpec = {
  symbol: "EURUSD",
  digits: 5,
  point: 0.00001,
  tickSize: 0.00001,
  stopsLevel: 0,
  freezeLevel: 0,
  volumeMin: 0.01,
  volumeMax: 50,
  volumeStep: 0.01,
};
const modes = (m: string[]): SymbolSpec => ({ ...SPEC, fillingModes: m });

describe("R9.11 fillingFor", () => {
  it("not reported or empty → null (leave it to the SDK default)", () => {
    expect(fillingFor(SPEC)).toBeNull();
    expect(fillingFor(modes([]))).toBeNull();
  });
  it("IOC first (it can fill partly), then FOK; only the ones the symbol lists", () => {
    expect(fillingFor(modes(["SYMBOL_FILLING_FOK", "SYMBOL_FILLING_IOC"]))).toEqual([
      "ORDER_FILLING_IOC",
      "ORDER_FILLING_FOK",
    ]);
    expect(fillingFor(modes(["SYMBOL_FILLING_FOK"]))).toEqual(["ORDER_FILLING_FOK"]);
    expect(fillingFor(modes(["SYMBOL_FILLING_IOC"]))).toEqual(["ORDER_FILLING_IOC"]);
  });
  it("BOC / RETURN alone aren't used for market entries → null", () => {
    expect(fillingFor(modes(["SYMBOL_FILLING_BOC", "SYMBOL_FILLING_RETURN"]))).toBeNull();
  });
});
