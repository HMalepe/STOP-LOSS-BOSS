import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type Candle, CandleError, direction } from "@/strategy/candle";
import { HA_SCALE, type HaCandle, haNext, haSeed, haSeries } from "@/strategy/heikinAshi";

const MIN = 60_000;
const candle = (i: number, open: number, high: number, low: number, close: number): Candle => ({
  openTime: i * MIN,
  open,
  high,
  low,
  close,
});

const candlesArb = (max: number) =>
  fc
    .array(
      fc.record({
        a: fc.integer({ min: 1_000, max: 1_000_000 }),
        b: fc.integer({ min: 1_000, max: 1_000_000 }),
        up: fc.integer({ min: 0, max: 500 }),
        down: fc.integer({ min: 0, max: 500 }),
      }),
      { minLength: 1, maxLength: max },
    )
    .map((rows) =>
      rows.map(({ a, b, up, down }, i) => candle(i, a, Math.max(a, b) + up, Math.min(a, b) - down, b)),
    );

/** Independent reference: exact rationals (BigInt over 2^260), no rounding at all. Valid for < 250 candles. */
function exactHa(candles: Candle[]): { open: bigint; close: bigint }[] {
  const S = 2n ** 260n;
  const out: { open: bigint; close: bigint }[] = [];
  for (const c of candles) {
    const close = (S * BigInt(c.open + c.high + c.low + c.close)) / 4n;
    const prev = out.at(-1);
    const open = prev ? (prev.open + prev.close) / 2n : (S * BigInt(c.open + c.close)) / 2n;
    out.push({ open, close });
  }
  return out;
}

describe("§2.1 standard candle direction", () => {
  it("bullish, bearish, doji", () => {
    expect(direction(100, 101)).toBe("bullish");
    expect(direction(101, 100)).toBe("bearish");
    expect(direction(100, 100)).toBe("neutral");
  });
});

describe("§2.4 Heiken Ashi golden fixture (hand-computed)", () => {
  const out = haSeries([
    candle(0, 100, 110, 95, 105),
    candle(1, 105, 108, 100, 101),
    candle(2, 101, 102, 90, 92),
  ]);
  const u = (points: number) => points * HA_SCALE;

  it("seed: open = (O+C)/2, close = (O+H+L+C)/4, equal means neutral", () => {
    expect(out[0]).toEqual({
      openTime: 0,
      open: u(102.5),
      close: u(102.5),
      high: u(110),
      low: u(95),
      direction: "neutral",
    });
  });

  it("recurrence: HA can be bullish while the standard candle is bearish", () => {
    expect(out[1]).toEqual({
      openTime: MIN,
      open: u(102.5),
      close: u(103.5),
      high: u(108),
      low: u(100),
      direction: "bullish",
    });
  });

  it("HA high takes HA open when it is above the standard high", () => {
    expect(out[2]).toEqual({
      openTime: 2 * MIN,
      open: u(103),
      close: u(96.25),
      high: u(103),
      low: u(90),
      direction: "bearish",
    });
  });
});

describe("§2.4 fixed-point rounding (ties to even on 1/1024 point)", () => {
  const prev = (open: number, close: number): HaCandle => ({
    openTime: 0,
    open,
    close,
    high: 0,
    low: 0,
    direction: "neutral",
  });
  const c = candle(1, 1, 1, 1, 1);

  it.each([
    [1, 2, 2], // 1.5 -> 2
    [2, 3, 2], // 2.5 -> 2
    [3, 4, 4], // 3.5 -> 4
    [4, 6, 5], // exact
  ])("half(%i + %i) = %i", (o, cl, want) => {
    expect(haNext(prev(o, cl), c).open).toBe(want);
  });
});

describe("§2.4 properties", () => {
  it("matches the exact rational reference within 1 unit, and agrees on direction whenever the gap is wider", () => {
    fc.assert(
      fc.property(candlesArb(200), (candles) => {
        const fixed = haSeries(candles);
        const exact = exactHa(candles);
        const unit = 2n ** 260n / BigInt(HA_SCALE);
        fixed.forEach((f, i) => {
          const e = exact[i]!;
          const err = BigInt(f.open) * unit - e.open;
          expect(err <= unit && err >= -unit).toBe(true);
          const gap = e.close - e.open;
          if (gap > 2n * unit) expect(f.direction).toBe("bullish");
          if (gap < -2n * unit) expect(f.direction).toBe("bearish");
        });
      }),
      { numRuns: 200 },
    );
  });

  it("HA high/low always bound HA open/close and the standard high/low", () => {
    fc.assert(
      fc.property(candlesArb(50), (candles) => {
        haSeries(candles).forEach((h, i) => {
          const c = candles[i]!;
          expect(h.high).toBe(Math.max(c.high * HA_SCALE, h.open, h.close));
          expect(h.low).toBe(Math.min(c.low * HA_SCALE, h.open, h.close));
        });
      }),
    );
  });

  it("snapshot restart equals full recalculation (spec Phase 2 acceptance)", () => {
    fc.assert(
      fc.property(candlesArb(80), fc.nat(), (candles, k) => {
        const cut = 1 + (k % candles.length);
        const head = haSeries(candles.slice(0, cut));
        const tail = haSeries(candles.slice(cut), head.at(-1));
        expect([...head, ...tail]).toEqual(haSeries(candles));
      }),
    );
  });

  it("deterministic replay: same candles, same output", () => {
    fc.assert(
      fc.property(candlesArb(80), (candles) => {
        expect(haSeries(candles)).toEqual(haSeries(candles));
      }),
    );
  });

  it("bullish/bearish symmetry: mirroring prices mirrors every HA direction", () => {
    const M = 10_000_000;
    const flip = { bullish: "bearish", bearish: "bullish", neutral: "neutral" } as const;
    fc.assert(
      fc.property(candlesArb(80), (candles) => {
        const mirrored = candles.map((c) =>
          candle(c.openTime / MIN, M - c.open, M - c.low, M - c.high, M - c.close),
        );
        const a = haSeries(candles);
        const b = haSeries(mirrored);
        a.forEach((h, i) => {
          expect(b[i]!.direction).toBe(flip[h.direction]);
        });
      }),
    );
  });

  it("no lookahead: appending candles never changes earlier HA rows", () => {
    fc.assert(
      fc.property(candlesArb(60), fc.nat(), (candles, k) => {
        const cut = 1 + (k % candles.length);
        expect(haSeries(candles).slice(0, cut)).toEqual(haSeries(candles.slice(0, cut)));
      }),
    );
  });
});

describe("§2.4 refuses bad input", () => {
  it("non-integer points", () => {
    expect(() => haSeed(candle(0, 100.5, 101, 100, 100))).toThrow(CandleError);
  });

  it("high/low that do not contain open/close", () => {
    expect(() => haSeed(candle(0, 100, 99, 98, 99))).toThrow(/high\/low/);
    expect(() => haSeed(candle(0, 100, 105, 101, 103))).toThrow(/high\/low/);
  });

  it("a candle that is not after the previous one", () => {
    const first = haSeed(candle(5, 100, 101, 99, 100));
    expect(() => haNext(first, candle(5, 100, 101, 99, 100))).toThrow(/not after/);
    expect(() => haSeries([candle(2, 1, 1, 1, 1), candle(1, 1, 1, 1, 1)])).toThrow(CandleError);
  });

  it("empty input gives an empty series", () => {
    expect(haSeries([])).toEqual([]);
  });
});
