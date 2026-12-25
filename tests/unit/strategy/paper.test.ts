import { describe, expect, it } from "vitest";
import { type Candle, CandleError } from "@/strategy/candle";
import { aggregate, bootstrapMeanCi, observe, parseMt5Bars, simulateTrade } from "@/strategy/paper";

const c = (i: number, open: number, high: number, low: number, close: number): Candle => ({
  openTime: i * 60_000,
  open,
  high,
  low,
  close,
});

describe("§8 paper observation", () => {
  // Signal on candle 0. Entry is the open of candle 1, not the signal close.
  const candles = [c(0, 90, 99, 80, 95), c(1, 100, 104, 97, 103), c(2, 103, 110, 101, 108)];
  const spreads = [50, 2, 3];

  it("long: enters at the next open, pays the entry spread, MFE/MAE run from entry to checkpoint", () => {
    expect(observe(candles, spreads, 0, "bullish", 1)).toEqual({ gross: 3, net: 1, mfe: 4, mae: 3 });
    expect(observe(candles, spreads, 0, "bullish", 2)).toEqual({ gross: 8, net: 6, mfe: 10, mae: 3 });
  });

  it("short: same path mirrored, pays the spread at the checkpoint (buying back at the ask)", () => {
    expect(observe(candles, spreads, 0, "bearish", 2)).toEqual({ gross: -8, net: -11, mfe: 3, mae: 10 });
  });

  it("null when the data ends before the checkpoint", () => {
    expect(observe(candles, spreads, 0, "bullish", 3)).toBeNull();
    expect(observe(candles, spreads, 2, "bullish", 1)).toBeNull();
  });
});

describe("MT5 bar export", () => {
  const HEAD = "<DATE>\t<TIME>\t<OPEN>\t<HIGH>\t<LOW>\t<CLOSE>\t<TICKVOL>\t<VOL>\t<SPREAD>";
  const ROW = "2026.09.14\t23:39:00\t4289.965\t4289.965\t4289.068\t4289.163\t60\t0\t240";

  it("reads prices as exact integer points and times as UTC", () => {
    expect(parseMt5Bars(`${HEAD}\r\n${ROW}\r\n`, 3)).toEqual({
      candles: [
        {
          openTime: Date.UTC(2026, 8, 14, 23, 39),
          open: 4289965,
          high: 4289965,
          low: 4289068,
          close: 4289163,
        },
      ],
      spreads: [240],
    });
  });

  it.each([
    ["wrong header", `a\tb\n${ROW}`],
    ["too many decimals", `${HEAD}\n${ROW.replace("4289.163", "4289.1634")}`],
    ["missing column", `${HEAD}\n${ROW.replace("\t240", "")}`],
    ["bad spread", `${HEAD}\n${ROW.replace("\t240", "\t-1")}`],
    ["bad date", `${HEAD}\n${ROW.replace("2026.09.14", "14/09/2026")}`],
    ["high below close", `${HEAD}\n${ROW.replace("\t4289.965\t4289.068", "\t4289.100\t4289.068")}`],
  ])("refuses the whole file: %s", (_, text) => {
    expect(() => parseMt5Bars(text, 3)).toThrow(CandleError);
  });
});

describe("day-block bootstrap", () => {
  it("is deterministic, brackets the mean, and is zero-width when every day agrees", () => {
    const days = [[1, 3], [2], [9, 1, 2], [4]];
    const [lo, hi] = bootstrapMeanCi(days, 0.95);
    expect(bootstrapMeanCi(days, 0.95)).toEqual([lo, hi]);
    expect(lo).toBeLessThan(22 / 7);
    expect(hi).toBeGreaterThan(22 / 7);
    expect(bootstrapMeanCi([[5], [5, 5]], 0.95)).toEqual([5, 5]);
  });

  it("resamples whole days, so repeating trades inside a day adds no certainty", () => {
    const once = [[1], [-1], [2], [-2], [3], [-3]];
    const tenfold = once.map((d) => Array.from({ length: 10 }, () => d[0]!));
    expect(bootstrapMeanCi(tenfold, 0.95)).toEqual(bootstrapMeanCi(once, 0.95));
  });
});

describe("aggregate", () => {
  it("builds UTC-aligned bars from the minutes that exist and says where each starts", () => {
    const m1 = [c(4, 10, 12, 9, 11), c(5, 11, 15, 11, 14), c(7, 14, 14, 8, 9), c(10, 9, 9, 9, 9)];
    expect(aggregate(m1, 5)).toEqual({
      candles: [c(0, 10, 12, 9, 11), c(5, 11, 15, 8, 9), c(10, 9, 9, 9, 9)],
      starts: [0, 1, 3],
    });
  });
});

describe("simulateTrade", () => {
  const flat = [2, 2, 2, 2];
  const trade = (m1: Candle[], side: "bullish" | "bearish", target: number | null, spreads = flat) =>
    simulateTrade(m1, spreads, { from: 0, until: m1.length, side, risk: 10, target });

  it("long buys at the ask, and the target is measured from there on the bid", () => {
    // Ask 102. Target 112, stop 92.
    expect(trade([c(0, 100, 111, 93, 105), c(1, 105, 112, 104, 110)], "bullish", 1)).toEqual({
      net: 10,
      exit: 1,
    });
  });

  it("short sells at the bid, and both levels are touched by the ask", () => {
    // Bid 100. Target 90 needs the ask at 90, so the bid at 88. Stop 110 needs the bid at 108.
    expect(trade([c(0, 100, 107, 89, 95), c(1, 95, 96, 88, 90)], "bearish", 1)).toEqual({ net: 10, exit: 1 });
    expect(trade([c(0, 100, 108, 95, 96)], "bearish", 1)).toEqual({ net: -10, exit: 0 });
  });

  it("a candle touching both levels counts as the stop", () => {
    expect(trade([c(0, 100, 130, 80, 120)], "bullish", 1)).toEqual({ net: -10, exit: 0 });
  });

  it("a gap through the stop fills at the open, worse than 1R; a gap through the target gets only the target", () => {
    expect(trade([c(0, 100, 101, 99, 100), c(1, 80, 81, 79, 80)], "bullish", 1)).toEqual({
      net: -22,
      exit: 1,
    });
    expect(trade([c(0, 100, 101, 99, 100), c(1, 120, 121, 119, 120)], "bearish", 1)).toEqual({
      net: -22,
      exit: 1,
    });
    expect(trade([c(0, 100, 101, 99, 100), c(1, 130, 131, 129, 130)], "bullish", 1)).toEqual({
      net: 10,
      exit: 1,
    });
  });

  it("no exit hit: closes at the last candle, and with no target there is no stop either", () => {
    expect(trade([c(0, 100, 101, 99, 100), c(1, 100, 104, 99, 104)], "bullish", 3)).toEqual({
      net: 2,
      exit: 1,
    });
    expect(trade([c(0, 100, 101, 50, 60)], "bullish", null)).toEqual({ net: -42, exit: 0 });
    expect(trade([c(0, 100, 101, 50, 60)], "bearish", null)).toEqual({ net: 38, exit: 0 });
  });

  it("null when there is no candle to enter on", () => {
    expect(trade([], "bullish", 1)).toBeNull();
  });
});
