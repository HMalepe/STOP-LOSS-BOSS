/** Shared by the research scripts: periods, scoring, and the search, check, final funnel described in docs/experiments. */
import { readFileSync } from "node:fs";
import type { Candle } from "@/strategy/candle";
import { bootstrapMeanCi, parseMt5Bars } from "@/strategy/paper";

export interface Trade {
  /** Result in units of risk, after spread. */
  r: number;
  day: number;
  /** M1 indices. */
  entry: number;
  exit: number;
}
export interface Period {
  m1: Candle[];
  spreads: number[];
  /** Trades may enter from this index on; anything before it is warm-up. */
  start: number;
}
export interface Version {
  label: string;
  /** At most one finalist per family. */
  family: string;
  trades: (p: Period) => Trade[];
}
export interface Funnel {
  title: string;
  minSearch: number;
  minCheck: number;
  warmupDays: number;
  /** Finalists ever tested on the final period, this search included. The 95% is shared across them. */
  finalTests: number;
}

export const DAY = 86_400_000;
export const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
export const print = (line: string) => process.stdout.write(`${line}\n`);

/** Keep only trades that start after the previous one is closed. */
export function oneAtATime(trades: Iterable<Trade>): Trade[] {
  const out: Trade[] = [];
  let busyUntil = -1;
  for (const t of trades) {
    if (t.entry <= busyUntil) continue;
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
type Score = ReturnType<typeof score>;
const cells = (s: Score) => `${s.n} | ${s.mean.toFixed(3)} | ${s.t.toFixed(2)}`;

/** Best t-statistic luck alone gives: flip whole days at random, the same way for every version. */
function luck(scores: Score[], runs: number) {
  const days = [...new Set(scores.flatMap((s) => [...s.dev.keys()]))];
  let seed = 1;
  const best = Array.from({ length: runs }, () => {
    const sign = new Map(
      days.map((d) => [d, (seed = (seed * 48_271) % 2_147_483_647) > 1_073_741_823 ? 1 : -1]),
    );
    return Math.max(
      ...scores.map((s) => {
        let sum = 0;
        for (const [d, u] of s.dev) sum += u * (sign.get(d) ?? 0);
        return sum / Math.sqrt(s.ss);
      }),
    );
  }).sort((a, b) => a - b);
  return { median: best[Math.floor(runs / 2)] ?? NaN, p95: best[Math.floor(runs * 0.95)] ?? NaN };
}

export function runFunnel(file: string, final: boolean, versions: Version[], f: Funnel) {
  const all = parseMt5Bars(readFileSync(file, "utf8"), 3);
  /** `cost` multiplies the recorded spread. Nothing after `to` is ever in a period. */
  const period = (from: string, to: string, cost = 1): Period => {
    const indexAt = (ms: number) => {
      const i = all.candles.findIndex((c) => c.openTime >= ms);
      return i === -1 ? all.candles.length : i;
    };
    const lo = indexAt(Date.parse(from) - f.warmupDays * DAY);
    const hi = indexAt(Date.parse(to));
    return {
      m1: all.candles.slice(lo, hi),
      spreads: all.spreads.slice(lo, hi).map((s) => s * cost),
      start: indexAt(Date.parse(from)) - lo,
    };
  };

  const search = period("2025-01-01", "2026-01-01");
  const ranked = versions
    .map((v) => ({ v, s: score(v.trades(search)) }))
    .filter((x) => x.s.n >= f.minSearch)
    .sort((a, b) => b.s.t - a.s.t);
  const l = luck(
    ranked.map((x) => x.s),
    500,
  );
  print(`# ${f.title}\n`);
  print(
    `- Versions: ${versions.length}, of which ${ranked.length} had ${f.minSearch}+ trades in the search period`,
  );
  print(
    `- Versions with a positive average in the search period: ${ranked.filter((x) => x.s.mean > 0).length}`,
  );
  print(
    `- Best search t-statistic: ${ranked[0]?.s.t.toFixed(2)}. Luck alone: median best ${l.median.toFixed(2)}, 95th percentile ${l.p95.toFixed(2)}`,
  );

  const check = period("2026-01-01", "2026-07-01");
  const top = ranked.slice(0, 20).map((x) => ({ ...x, c: score(x.v.trades(check)) }));
  print(`\n## Top 20 from the search period, then the check period (R per trade after spread)\n`);
  print(
    `| Version | Search n | mean R | t | Check n | mean R | t |\n| --- | --- | --- | --- | --- | --- | --- |`,
  );
  for (const x of top) print(`| ${x.v.label} | ${cells(x.s)} | ${cells(x.c)} |`);

  const finalists: typeof top = [];
  for (const x of top.filter((x) => x.c.n >= f.minCheck && x.c.mean > 0).sort((a, b) => b.c.t - a.c.t)) {
    if (finalists.length < 3 && !finalists.some((y) => y.v.family === x.v.family)) finalists.push(x);
  }
  print(`\n## Finalists\n`);
  for (const x of finalists) print(`- ${x.v.label}`);
  if (finalists.length === 0) print("None: nothing in the top 20 stayed positive in the check period.");
  if (!final) return;

  const level = 1 - 0.05 / f.finalTests;
  print(`\n## Final period, tested once\n`);
  print(
    `| Version | n | mean R | t | ${(100 * level).toFixed(1)}% range | mean R at double spread |\n| --- | --- | --- | --- | --- | --- |`,
  );
  const last = period("2026-07-01", "2027-01-01");
  const costly = period("2026-07-01", "2027-01-01", 2);
  for (const { v } of finalists) {
    const ts = v.trades(last);
    const range = bootstrapMeanCi([...byDay(ts).values()], level).map((x) => x.toFixed(3));
    const double = mean(v.trades(costly).map((t) => t.r));
    print(`| ${v.label} | ${cells(score(ts))} | ${range.join(" to ")} | ${double.toFixed(3)} |`);
  }
}

/** Remember one result per period. */
export function perPeriod<T>(make: (p: Period) => T): (p: Period) => T {
  const seen = new WeakMap<Period, { value: T }>();
  return (p) => {
    const hit = seen.get(p) ?? { value: make(p) };
    seen.set(p, hit);
    return hit.value;
  };
}
