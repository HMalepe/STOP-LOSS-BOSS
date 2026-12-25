/**
 * Replays the HA Reversal engines over an MT5 "Export Bars" file and prints a Markdown report (docs/14 §9).
 * Usage: pnpm ha:replay <m1.csv> [minutes=1] [digits=3]. `minutes` builds bigger candles from M1. Paper-only: reads one file, writes nothing.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Candle } from "@/strategy/candle";
import { HORIZONS, aggregate, bootstrapMeanCi, observe, parseMt5Bars } from "@/strategy/paper";
import {
  type ConfigVersion,
  type Engine,
  SETUP_ENGINE_VERSION,
  type SetupEvent,
  initialState,
  replay,
} from "@/strategy/setupTracker";

const VARIANTS: [name: string, engine: Engine, config: ConfigVersion][] = [
  ["A: every reversal (baseline)", "A", "restart-on-reversal-colour-v1"],
  ["B literal", "B", "restart-on-reversal-colour-v1"],
  ["B swing-back", "B", "restart-on-swing-back-v1"],
];
/** 3 variants x 6 horizons are tested at once, so the strict interval is 95% shared across all 18 (Bonferroni). */
const STRICT_LEVEL = 1 - 0.05 / (VARIANTS.length * HORIZONS.length);

const [file, minutesArg = "1", digitsArg = "3"] = process.argv.slice(2);
if (!file) throw new Error("usage: pnpm ha:replay <m1.csv> [minutes=1] [digits=3]");
const raw = readFileSync(file);
const digits = Number(digitsArg);
const minutes = Number(minutesArg);
const m1 = parseMt5Bars(raw.toString("utf8"), digits);
const { candles, starts } = aggregate(m1.candles, minutes);
/** A bigger candle takes its first minute's spread. */
const spreads = starts.map((i) => m1.spreads[i] ?? NaN);

const print = (line: string) => process.stdout.write(`${line}\n`);
const usd = (points: number) => (points / 10 ** digits).toFixed(3);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const median = (xs: number[]) => xs.toSorted((a, b) => a - b)[Math.floor(xs.length / 2)] ?? NaN;
const pct = (n: number, of: number) => `${((100 * n) / of).toFixed(1)}%`;
const row = (...cells: (string | number)[]) => {
  print(`| ${cells.join(" | ")} |`);
};
const head = (...cells: string[]) => {
  row(...cells);
  row(...cells.map(() => "---"));
};

interface Segment {
  candles: Candle[];
  spreads: number[];
}
/** Cut at every gap, so no run, HA value or observation crosses a closed market. */
function splitAtGaps(): Segment[] {
  const out: Segment[] = [];
  candles.forEach((c, i) => {
    let seg = out.at(-1);
    if (!seg || c.openTime - (candles[i - 1]?.openTime ?? 0) !== minutes * 60_000) {
      out.push((seg = { candles: [], spreads: [] }));
    }
    seg.candles.push(c);
    seg.spreads.push(spreads[i] ?? NaN);
  });
  return out;
}

/** Average move over the horizon from any candle at all: what the trend alone gave a long. */
function driftOf(segments: Segment[], horizon: number): number {
  return mean(
    segments.flatMap((s) =>
      s.candles.flatMap((_, i) => {
        const o = s.candles[i + 1];
        const c = s.candles[i + horizon];
        return o && c ? [c.close - o.open] : [];
      }),
    ),
  );
}

function report(segments: Segment[]) {
  const drift = new Map(HORIZONS.map((h) => [h, driftOf(segments, h)]));
  const runs = VARIANTS.map(([name, engine, config]) => {
    const signalType = engine === "A" ? "REVERSAL_OBSERVED" : "HA_CONFIRMATION";
    const runs = segments.map((s) => {
      const { events } = replay(initialState(engine, config), s.candles);
      const index = new Map(s.candles.map((c, i) => [c.openTime, i]));
      return { s, events, index };
    });
    const events = runs.flatMap((r) => r.events);
    const signals = runs.flatMap(({ s, events, index }) =>
      events
        .filter((e) => e.type === signalType)
        .map((e) => ({ s, i: index.get(e.candle.openTime) ?? NaN, e })),
    );
    return { name, events, signals };
  });

  print("\n### What each rule did\n");
  head(
    "Engine",
    "Reversals",
    "Signals",
    "Restarted",
    "Died waiting",
    "Same-candle signals",
    "Median wait (candles)",
  );
  for (const { name, events, signals } of runs) {
    const of = (type: SetupEvent["type"]) => events.filter((e) => e.type === type);
    const reversal = new Map(of("REVERSAL_OBSERVED").map((e) => [e.setupId, e]));
    const signalled = new Set(signals.map((x) => x.e.setupId));
    const waits = signals.map(
      ({ e }) => (e.candle.openTime - (reversal.get(e.setupId)?.candle.openTime ?? NaN)) / (minutes * 60_000),
    );
    const died = of("SETUP_INVALIDATED").filter(
      (e) => reversal.has(e.setupId) && !signalled.has(e.setupId),
    ).length;
    row(
      name,
      reversal.size,
      `${signals.length} (${pct(signals.length, reversal.size)})`,
      of("SETUP_RESTARTED").length,
      died,
      waits.filter((w) => w === 0).length,
      median(waits),
    );
  }

  print("\n### Average move after a signal, in dollars of gold price\n");
  head(
    "Engine",
    "Candles later",
    "n",
    "Before spread",
    "After spread",
    "After spread, 95% range",
    "Before spread, trend removed",
    "Trend removed, 95% range",
    "Trend removed, strict range",
    "Up after spread",
    "Median best",
    "Median worst",
  );
  for (const { name, signals } of runs) {
    for (const h of HORIZONS) {
      const seen = signals.flatMap(({ s, i, e }) => {
        const side = e.displacement.direction === "bullish" ? "bearish" : "bullish";
        const o = observe(s.candles, s.spreads, i, side, h);
        const trend = (side === "bullish" ? 1 : -1) * (drift.get(h) ?? NaN);
        return o
          ? [{ ...o, side, excess: o.gross - trend, day: Math.floor(e.candle.openTime / 86_400_000) }]
          : [];
      });
      const byDay = new Map<number, typeof seen>();
      for (const x of seen) byDay.set(x.day, [...(byDay.get(x.day) ?? []), x]);
      const days = [...byDay.values()];
      const ci = (pick: (x: (typeof seen)[number]) => number, level: number) =>
        bootstrapMeanCi(
          days.map((d) => d.map(pick)),
          level,
        )
          .map(usd)
          .join(" to ");
      row(
        name,
        h,
        seen.length,
        usd(mean(seen.map((x) => x.gross))),
        usd(mean(seen.map((x) => x.net))),
        ci((x) => x.net, 0.95),
        usd(mean(seen.map((x) => x.excess))),
        ci((x) => x.excess, 0.95),
        ci((x) => x.excess, STRICT_LEVEL),
        pct(seen.filter((x) => x.net > 0).length, seen.length),
        usd(median(seen.map((x) => x.mfe))),
        usd(median(seen.map((x) => x.mae))),
      );
    }
  }

  print("\n### Longs and shorts apart, 15 candles later\n");
  head("Engine", "Side", "n", "Before spread", "After spread", "Before spread, trend removed");
  for (const { name, signals } of runs) {
    for (const side of ["bullish", "bearish"] as const) {
      const seen = signals.flatMap(({ s, i, e }) =>
        e.displacement.direction === side ? [] : (observe(s.candles, s.spreads, i, side, 15) ?? []),
      );
      const gross = mean(seen.map((x) => x.gross));
      const trend = (side === "bullish" ? 1 : -1) * (drift.get(15) ?? NaN);
      row(
        name,
        side === "bullish" ? "long" : "short",
        seen.length,
        usd(gross),
        usd(mean(seen.map((x) => x.net))),
        usd(gross - trend),
      );
    }
  }
}

const iso = (c: Candle | undefined) => new Date(c?.openTime ?? NaN).toISOString().slice(0, 16);
const segments = splitAtGaps();
print(`# HA Reversal replay\n
- Data: ${candles.length} M${minutes} candles, ${iso(candles[0])} to ${iso(candles.at(-1))} UTC, sha256 \`${createHash("sha256").update(raw).digest("hex")}\`
- Price: ${usd(candles[0]?.open ?? NaN)} to ${usd(candles.at(-1)?.close ?? NaN)}. Median spread ${usd(median(spreads))}. Gaps: ${segments.length - 1}
- Engine: ${SETUP_ENGINE_VERSION}. Strict range level: ${(100 * STRICT_LEVEL).toFixed(2)}%`);
print("\n## Continuous: setups carry over closed markets");
report([{ candles, spreads }]);
print("\n## Check: everything restarts at each gap");
report(segments);
