/**
 * Searches for better versions of the HA rules on M5 and M15. The plan, fixed before the first run, is
 * docs/experiments/2026-12-25-ha-m5-m15-plan.md. Usage: pnpm ha:research <m1.csv> [--final]
 * Without --final the July to December 2026 candles are never used. Paper-only: reads one file, writes nothing.
 */
import { aggregate, simulateTrade } from "@/strategy/paper";
import { type ConfigVersion, type Engine, initialState, replay } from "@/strategy/setupTracker";
import { DAY, type Period, type Trade, mean, oneAtATime, perPeriod, runFunnel } from "./lib/search";

type Rule = [name: string, engine: Engine, config: ConfigVersion];
const RULES: Rule[] = [
  ["A", "A", "restart-on-reversal-colour-v1"],
  ["B literal", "B", "restart-on-reversal-colour-v1"],
  ["B swing-back", "B", "restart-on-swing-back-v1"],
];
const TIMEFRAMES = [5, 15];
const EXITS = [
  { name: "12 candles", target: null, candles: 12 },
  { name: "1R", target: 1, candles: 48 },
  { name: "2R", target: 2, candles: 48 },
  { name: "3R", target: 3, candles: 48 },
];
const ATR = 14;
const TREND = 100;

type Trend = "any" | "with" | "against";
interface Variant {
  tf: number;
  rule: number;
  opposite: boolean;
  minRun: number;
  big: boolean;
  trend: Trend;
  dayOnly: boolean;
  exit: number;
}
interface Signal {
  run: number;
  /** Displacement size in ATRs. */
  size: number;
  /** Close above the trend average. */
  above: boolean;
  /** Side the rule signals. */
  long: boolean;
  hour: number;
  /** [as signalled, opposite] x exit. */
  trades: (Trade | null)[][];
}

function signalsOf({ m1, spreads }: Period, tf: number, [, engine, config]: Rule): Signal[] {
  const { candles, starts } = aggregate(m1, tf);
  const type = engine === "A" ? "REVERSAL_OBSERVED" : "HA_CONFIRMATION";
  const index = new Map(candles.map((c, i) => [c.openTime, i]));
  return replay(initialState(engine, config), candles).events.flatMap((e) => {
    if (e.type !== type) return [];
    const i = index.get(e.candle.openTime) ?? NaN;
    const from = starts[i + 1];
    const entry = m1[from ?? NaN];
    if (i < TREND || from === undefined || !entry) return [];
    const atr = mean(
      candles.slice(i - ATR + 1, i + 1).map((c, k) => {
        const prev = candles[i - ATR + k]?.close ?? c.open;
        return Math.max(c.high, prev) - Math.min(c.low, prev);
      }),
    );
    const d = e.displacement;
    const start = index.get(d.startTime) ?? NaN;
    const long = d.direction === "bearish";
    const risk = Math.max(Math.abs(entry.open - d.extreme), atr);
    return [
      {
        run: (index.get(d.endTime) ?? NaN) - start + 1,
        size: Math.abs(d.extreme - (candles[start]?.open ?? NaN)) / atr,
        above: e.candle.close > mean(candles.slice(i - TREND + 1, i + 1).map((c) => c.close)),
        long,
        hour: new Date(entry.openTime).getUTCHours(),
        trades: [false, true].map((opposite) =>
          EXITS.map(({ target, candles: hold }) => {
            const t = simulateTrade(m1, spreads, {
              from,
              until: starts[i + 1 + hold] ?? m1.length,
              side: long !== opposite ? "bullish" : "bearish",
              risk,
              target,
            });
            return t && { r: t.net / risk, day: Math.floor(entry.openTime / DAY), entry: from, exit: t.exit };
          }),
        ),
      },
    ];
  });
}

/** Signals for one timeframe and rule, worked out once per period. */
const signals = new Map(
  TIMEFRAMES.flatMap((tf) =>
    RULES.map((rule, r) => [`${tf}:${r}`, perPeriod((p) => signalsOf(p, tf, rule))] as const),
  ),
);
/** Median run size per timeframe. Set by the first period used, which is the search period. */
const medianSize = new Map<number, number>();

function tradesOf(p: Period, v: Variant): Trade[] {
  if (!medianSize.has(v.tf)) {
    const sizes = (signals.get(`${v.tf}:0`)?.(p) ?? []).map((s) => s.size).toSorted((a, b) => a - b);
    medianSize.set(v.tf, sizes[Math.floor(sizes.length / 2)] ?? NaN);
  }
  return oneAtATime(
    (signals.get(`${v.tf}:${v.rule}`)?.(p) ?? []).flatMap((s) => {
      const long = s.long !== v.opposite;
      if (s.run < v.minRun || (v.big && s.size <= (medianSize.get(v.tf) ?? NaN))) return [];
      if (v.trend !== "any" && (v.trend === "with") !== (long === s.above)) return [];
      if (v.dayOnly && (s.hour < 7 || s.hour >= 20)) return [];
      return s.trades[v.opposite ? 1 : 0]?.[v.exit] ?? [];
    }),
  );
}

const variants: Variant[] = TIMEFRAMES.flatMap((tf) =>
  RULES.flatMap((_, rule) =>
    [false, true].flatMap((opposite) =>
      [4, 5].flatMap((minRun) =>
        [false, true].flatMap((big) =>
          (["any", "with", "against"] as const).flatMap((trend) =>
            [false, true].flatMap((dayOnly) =>
              EXITS.map((_, exit) => ({ tf, rule, opposite, minRun, big, trend, dayOnly, exit })),
            ),
          ),
        ),
      ),
    ),
  ),
);
const label = (v: Variant) =>
  [
    `M${v.tf}`,
    RULES[v.rule]?.[0],
    v.opposite ? "opposite side" : "as signalled",
    `run ${v.minRun}+`,
    v.big ? "big runs" : "any size",
    `trend ${v.trend}`,
    v.dayOnly ? "07-20 UTC" : "all hours",
    `exit ${EXITS[v.exit]?.name}`,
  ].join(", ");

const [file, flag] = process.argv.slice(2);
if (!file) throw new Error("usage: pnpm ha:research <m1.csv> [--final]");
runFunnel(
  file,
  flag === "--final",
  variants.map((v) => ({
    label: label(v),
    family: `${v.tf}:${v.rule}:${v.opposite}`,
    trades: (p) => tradesOf(p, v),
  })),
  { title: "HA search on M5 and M15", minSearch: 100, minCheck: 30, warmupDays: 0, finalTests: 3 },
);
