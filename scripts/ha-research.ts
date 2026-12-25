/**
 * Searches for better versions of the HA rules on M5 and M15. The plan, fixed before the first run, is
 * docs/experiments/2026-12-25-ha-m5-m15-plan.md. Usage: pnpm ha:research <m1.csv> [--final]
 * Without --final the July to December 2026 candles are never used. Paper-only: reads one file, writes nothing.
 */
import { readFileSync } from "node:fs";
import type { Candle } from "@/strategy/candle";
import { aggregate, bootstrapMeanCi, parseMt5Bars, simulateTrade } from "@/strategy/paper";
import { type ConfigVersion, type Engine, initialState, replay } from "@/strategy/setupTracker";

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
const DAY = 86_400_000;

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
interface Trade {
  r: number;
  day: number;
  entry: number;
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
type Book = Map<string, Signal[]>;

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const print = (line: string) => process.stdout.write(`${line}\n`);

function signalsOf(m1: Candle[], spreads: number[], tf: number, [, engine, config]: Rule): Signal[] {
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

const [file, flag] = process.argv.slice(2);
if (!file) throw new Error("usage: pnpm ha:research <m1.csv> [--final]");
const all = parseMt5Bars(readFileSync(file, "utf8"), 3);

/** Each period is cut out first, so nothing in it can see another. `cost` multiplies the recorded spread. */
function book(fromDate: string, toDate: string, cost = 1): Book {
  const lo = Date.parse(fromDate);
  const hi = Date.parse(toDate);
  const first = all.candles.findIndex((c) => c.openTime >= lo);
  const after = all.candles.findIndex((c) => c.openTime >= hi);
  const span = [first, after === -1 ? all.candles.length : after] as const;
  const m1 = all.candles.slice(...span);
  const spreads = all.spreads.slice(...span).map((x) => x * cost);
  return new Map(
    TIMEFRAMES.flatMap((tf) =>
      RULES.map((rule, r) => [`${tf}:${r}`, signalsOf(m1, spreads, tf, rule)] as const),
    ),
  );
}

function tradesOf(b: Book, v: Variant, medianSize: Map<number, number>): Trade[] {
  const out: Trade[] = [];
  let busyUntil = -1;
  for (const s of b.get(`${v.tf}:${v.rule}`) ?? []) {
    const long = s.long !== v.opposite;
    if (s.run < v.minRun || (v.big && s.size <= (medianSize.get(v.tf) ?? NaN))) continue;
    if (v.trend !== "any" && (v.trend === "with") !== (long === s.above)) continue;
    if (v.dayOnly && (s.hour < 7 || s.hour >= 20)) continue;
    const t = s.trades[v.opposite ? 1 : 0]?.[v.exit];
    if (!t || t.entry <= busyUntil) continue;
    out.push(t);
    busyUntil = t.exit;
  }
  return out;
}

const byDay = (ts: Trade[]) => {
  const days = new Map<number, number[]>();
  for (const t of ts) days.set(t.day, [...(days.get(t.day) ?? []), t.r]);
  return days;
};
/** Mean R, its day-clustered t-statistic, and each day's summed deviation from the mean. */
function score(ts: Trade[]) {
  const m = mean(ts.map((t) => t.r));
  const dev = new Map([...byDay(ts)].map(([day, rs]) => [day, rs.reduce((a, r) => a + r - m, 0)]));
  const ss = [...dev.values()].reduce((a, u) => a + u * u, 0);
  const t = (m * ts.length) / Math.sqrt((ss * dev.size) / (dev.size - 1));
  return { n: ts.length, mean: m, t, dev, ss };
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
const cells = (s: { n: number; mean: number; t: number }) =>
  `${s.n} | ${s.mean.toFixed(3)} | ${s.t.toFixed(2)}`;

const search = book("2025-01-01", "2026-01-01");
const medianSize = new Map(
  TIMEFRAMES.map((tf) => {
    const sizes = (search.get(`${tf}:0`) ?? []).map((s) => s.size).toSorted((a, b) => a - b);
    return [tf, sizes[Math.floor(sizes.length / 2)] ?? NaN];
  }),
);
const ranked = variants
  .map((v) => ({ v, s: score(tradesOf(search, v, medianSize)) }))
  .filter((x) => x.s.n >= 100)
  .sort((a, b) => b.s.t - a.s.t);

/** Best t-statistic luck alone gives: flip whole days at random, the same way for every version. */
function luck(runs: number) {
  const days = [...new Set(ranked.flatMap((x) => [...x.s.dev.keys()]))];
  let seed = 1;
  const best = Array.from({ length: runs }, () => {
    const sign = new Map(
      days.map((d) => [d, (seed = (seed * 48_271) % 2_147_483_647) > 1_073_741_823 ? 1 : -1]),
    );
    return Math.max(
      ...ranked.map(({ s }) => {
        let sum = 0;
        for (const [d, u] of s.dev) sum += u * (sign.get(d) ?? 0);
        return sum / Math.sqrt(s.ss);
      }),
    );
  }).sort((a, b) => a - b);
  return { median: best[Math.floor(runs / 2)] ?? NaN, p95: best[Math.floor(runs * 0.95)] ?? NaN };
}

const l = luck(500);
print(`# HA search on M5 and M15\n`);
print(`- Versions: ${variants.length}, of which ${ranked.length} had 100+ trades in the search period`);
print(
  `- Versions with a positive average in the search period: ${ranked.filter((x) => x.s.mean > 0).length}`,
);
print(
  `- Best search t-statistic: ${ranked[0]?.s.t.toFixed(2)}. Luck alone: median best ${l.median.toFixed(2)}, 95th percentile ${l.p95.toFixed(2)}`,
);

const check = book("2026-01-01", "2026-07-01");
const top = ranked.slice(0, 20).map((x) => ({ ...x, c: score(tradesOf(check, x.v, medianSize)) }));
print(`\n## Top 20 from the search period, then the check period (R per trade after spread)\n`);
print(
  `| Version | Search n | mean R | t | Check n | mean R | t |\n| --- | --- | --- | --- | --- | --- | --- |`,
);
for (const x of top) print(`| ${label(x.v)} | ${cells(x.s)} | ${cells(x.c)} |`);

const finalists: typeof top = [];
for (const x of top.filter((x) => x.c.n >= 30 && x.c.mean > 0).sort((a, b) => b.c.t - a.c.t)) {
  const family = (v: Variant) => `${v.tf}:${v.rule}:${v.opposite}`;
  if (finalists.length < 3 && !finalists.some((f) => family(f.v) === family(x.v))) finalists.push(x);
}
print(`\n## Finalists\n`);
for (const f of finalists) print(`- ${label(f.v)}`);
if (finalists.length === 0) print("None: nothing in the top 20 stayed positive in the check period.");

if (flag === "--final") {
  print(`\n## Final period, tested once\n`);
  print(
    `| Version | n | mean R | t | 98.3% range | mean R at double spread |\n| --- | --- | --- | --- | --- | --- |`,
  );
  const last = book("2026-07-01", "2027-01-01");
  const costly = book("2026-07-01", "2027-01-01", 2);
  for (const f of finalists) {
    const ts = tradesOf(last, f.v, medianSize);
    const range = bootstrapMeanCi([...byDay(ts).values()], 1 - 0.05 / 3).map((x) => x.toFixed(3));
    const double = mean(tradesOf(costly, f.v, medianSize).map((t) => t.r));
    print(`| ${label(f.v)} | ${cells(score(ts))} | ${range.join(" to ")} | ${double.toFixed(3)} |`);
  }
}
