/**
 * Tests well-known kinds of gold strategy. The plan, fixed before the first run, is
 * docs/experiments/2026-12-25-gold-edge-plan.md. Usage: pnpm edge:search <m1.csv> [--final]
 * Without --final the July to December 2026 candles are never used. Paper-only: reads one file, writes nothing.
 */
import type { Candle } from "@/strategy/candle";
import { aggregate, simulateTrade } from "@/strategy/paper";
import {
  DAY,
  type Period,
  type Trade,
  type Version,
  mean,
  oneAtATime,
  perPeriod,
  runFunnel,
} from "./lib/search";

const HOUR = 3_600_000;
const NO_TARGET = Infinity;
const SIDES = [false, true];

/** Minutes a time zone is from UTC, worked out once per UTC hour. */
function offsetOf(timeZone: string) {
  const format = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" });
  const seen = new Map<number, number>();
  return (ms: number) => {
    const hour = Math.floor(ms / HOUR);
    let offset = seen.get(hour);
    if (offset === undefined) {
      const m = /GMT(?:([+-])(\d\d):(\d\d))?/.exec(format.format(ms));
      offset = (m?.[1] === "-" ? -1 : 1) * (Number(m?.[2] ?? 0) * 60 + Number(m?.[3] ?? 0));
      seen.set(hour, offset);
    }
    return offset;
  };
}
const newYork = offsetOf("America/New_York");
const london = offsetOf("Europe/London");

/** Minutes after 18:00 New York, when the trading day starts. */
const at = (hour: number, minute = 0) => ((hour + 6) % 24) * 60 + minute;
/** New York time shifted so that a trading day is a whole UTC-style day. */
const shifted = (ms: number) => ms + newYork(ms) * 60_000 + 6 * HOUR;
const minuteOf = (ms: number) => Math.floor((shifted(ms) % DAY) / 60_000);

interface Session {
  from: number;
  /** One past the last M1 index. */
  to: number;
  open: number;
  high: number;
  low: number;
  close: number;
}
const sessions = perPeriod(({ m1 }) => {
  const out: Session[] = [];
  let key = NaN;
  m1.forEach((c, i) => {
    const day = Math.floor(shifted(c.openTime) / DAY);
    const s = out.at(-1);
    if (!s || day !== key) {
      key = day;
      out.push({ from: i, to: i + 1, open: c.open, high: c.high, low: c.low, close: c.close });
      return;
    }
    s.to = i + 1;
    s.high = Math.max(s.high, c.high);
    s.low = Math.min(s.low, c.low);
    s.close = c.close;
  });
  return out;
});

/** First M1 index at or after a minute of the session. */
function indexAt({ m1 }: Period, s: Session, minute: number): number {
  let lo = s.from;
  let hi = s.to;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (minuteOf(m1[mid]?.openTime ?? NaN) < minute) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
/** The same, or null if the market was not trading within 5 minutes of it. */
function openAt(p: Period, s: Session, minute: number): number | null {
  const i = indexAt(p, s, minute);
  const c = p.m1[i];
  return i < s.to && c && minuteOf(c.openTime) <= minute + 5 ? i : null;
}

/** Trend and ATR from completed sessions only. */
const daily = perPeriod((p) => {
  const all = sessions(p);
  return all.map((s, k) => {
    const past = all.slice(Math.max(0, k - 20), k);
    const ranges = all.slice(Math.max(1, k - 14), k).map((d, j) => {
      const prev = all[Math.max(1, k - 14) + j - 1]?.close ?? d.open;
      return Math.max(d.high, prev) - Math.min(d.low, prev);
    });
    const last = past.at(-1);
    const ready = past.length === 20 && last;
    return {
      s,
      prev: last,
      up: ready ? last.close > mean(past.map((d) => d.close)) : null,
      atr: ready ? mean(ranges) : null,
    };
  });
});

const bars = new Map(
  [15, 60, 240].map((tf) => [
    tf,
    perPeriod(({ m1 }) => {
      const { candles, starts } = aggregate(m1, tf);
      const atr = candles.map((_, i) =>
        i < 14
          ? NaN
          : mean(
              candles.slice(i - 13, i + 1).map((c, k) => {
                const prev = candles[i - 14 + k]?.close ?? c.open;
                return Math.max(c.high, prev) - Math.min(c.low, prev);
              }),
            ),
      );
      return { candles, starts, atr };
    }),
  ]),
);
const barsOf = (p: Period, tf: number) => bars.get(tf)?.(p) ?? { candles: [], starts: [], atr: [] };

function sma(candles: Candle[], n: number): number[] {
  let sum = 0;
  return candles.map((c, i) => {
    sum += c.close - (candles[i - n]?.close ?? 0);
    return i >= n - 1 ? sum / n : NaN;
  });
}
/** Wilder's RSI. */
function rsi(candles: Candle[], n: number): number[] {
  let up = 0;
  let down = 0;
  return candles.map((c, i) => {
    const move = c.close - (candles[i - 1]?.close ?? c.close);
    up += (Math.max(move, 0) - up) / n;
    down += (Math.max(-move, 0) - down) / n;
    return i >= n * 5 ? 100 - 100 / (1 + up / Math.max(down, 1e-9)) : NaN;
  });
}

function trade(
  p: Period,
  from: number,
  until: number,
  long: boolean,
  risk: number,
  target: number | null,
): Trade[] {
  const entry = p.m1[from];
  if (from < p.start || !entry || !(risk > 0)) return [];
  const t = simulateTrade(p.m1, p.spreads, { from, until, side: long ? "bullish" : "bearish", risk, target });
  return t
    ? [{ r: t.net / risk, day: Math.floor(shifted(entry.openTime) / DAY), entry: from, exit: t.exit }]
    : [];
}

/** Trades for a signal on a closed bar: enter at the next bar's open. */
function onBars(
  p: Period,
  tf: number,
  o: { stop: number; target: number; hold: number; opposite: boolean },
  signal: (i: number) => boolean | null,
): Trade[] {
  const { candles, starts, atr } = barsOf(p, tf);
  return oneAtATime(
    candles.flatMap((_, i) => {
      const long = signal(i);
      const from = starts[i + 1];
      if (long === null || from === undefined) return [];
      return trade(
        p,
        from,
        starts[i + 1 + o.hold] ?? p.m1.length,
        long !== o.opposite,
        o.stop * (atr[i] ?? NaN),
        o.target,
      );
    }),
  );
}

const sideName = (opposite: boolean) => (opposite ? "opposite side" : "normal side");
const targetName = (t: number) => (t === NO_TARGET ? "no target" : `target ${t}R`);
const trendName = (t: boolean) => (t ? "with trend" : "any trend");

const versions: Version[] = [];
const add = (type: string, parts: string[], trades: Version["trades"]) =>
  versions.push({ label: [type, ...parts].join(", "), family: type, trades });

/** Follow the first M1 close beyond a level, searched between two indices. */
function firstBreak(
  p: Period,
  from: number,
  to: number,
  high: number,
  low: number,
): { i: number; long: boolean } | null {
  for (let i = from; i < to; i++) {
    const close = p.m1[i]?.close ?? NaN;
    if (close > high) return { i, long: true };
    if (close < low) return { i, long: false };
  }
  return null;
}

/** London is usually 5 hours ahead of New York, but 4 for a few weeks a year. */
const LONDON_8 = (s: Session, { m1 }: Period) => {
  const ms = m1[s.from]?.openTime ?? NaN;
  return at(8) - (london(ms) - newYork(ms));
};
const OPENS: [string, (s: Session, p: Period) => number][] = [
  ["08:00 London", LONDON_8],
  ["08:20 NY", () => at(8, 20)],
  ["09:30 NY", () => at(9, 30)],
];
for (const [name, minute] of OPENS) {
  for (const length of [15, 30, 60]) {
    for (const target of [1, 2, NO_TARGET]) {
      for (const trend of [false, true]) {
        for (const opposite of SIDES) {
          add(
            "Opening range",
            [name, `${length} min`, targetName(target), trendName(trend), sideName(opposite)],
            (p) =>
              daily(p).flatMap(({ s, up }) => {
                const open = minute(s, p);
                const from = openAt(p, s, open);
                if (from === null || up === null) return [];
                const end = indexAt(p, s, open + length);
                const range = p.m1.slice(from, end);
                const high = Math.max(...range.map((c) => c.high));
                const low = Math.min(...range.map((c) => c.low));
                const b = firstBreak(p, end, indexAt(p, s, open + length + 180), high, low);
                if (!b) return [];
                const long = b.long !== opposite;
                const close = indexAt(p, s, at(16));
                return trend && long !== up ? [] : trade(p, b.i + 1, close, long, high - low, target);
              }),
          );
        }
      }
    }
  }
}

for (const tf of [60, 240]) {
  for (const look of [20, 55]) {
    for (const stop of [2, 3]) {
      for (const target of [3, NO_TARGET]) {
        for (const opposite of SIDES) {
          add(
            "Channel breakout",
            [`H${tf / 60}`, `${look} bars`, `stop ${stop} ATR`, targetName(target), sideName(opposite)],
            (p) => {
              const { candles } = barsOf(p, tf);
              return onBars(p, tf, { stop, target, hold: 72, opposite }, (i) => {
                if (i < look) return null;
                const past = candles.slice(i - look, i);
                const close = candles[i]?.close ?? NaN;
                if (close > Math.max(...past.map((c) => c.high))) return true;
                return close < Math.min(...past.map((c) => c.low)) ? false : null;
              });
            },
          );
        }
      }
    }
  }
}

for (const tf of [15, 60, 240]) {
  for (const [fast, slow] of [
    [20, 100],
    [50, 200],
  ] as const) {
    for (const stop of [2, 4]) {
      for (const target of [3, NO_TARGET]) {
        for (const opposite of SIDES) {
          add(
            "Average cross",
            [`M${tf}`, `${fast}/${slow}`, `stop ${stop} ATR`, targetName(target), sideName(opposite)],
            (p) => {
              const { candles } = barsOf(p, tf);
              const a = sma(candles, fast);
              const b = sma(candles, slow);
              return onBars(p, tf, { stop, target, hold: 200, opposite }, (i) => {
                const now = (a[i] ?? NaN) - (b[i] ?? NaN);
                const before = (a[i - 1] ?? NaN) - (b[i - 1] ?? NaN);
                return before <= 0 && now > 0 ? true : before >= 0 && now < 0 ? false : null;
              });
            },
          );
        }
      }
    }
  }
}

for (const tf of [15, 60]) {
  for (const [length, low] of [
    [2, 10],
    [14, 30],
  ] as const) {
    for (const trend of [false, true]) {
      for (const stop of [2, 4]) {
        for (const target of [1, NO_TARGET]) {
          for (const asia of [false, true]) {
            for (const opposite of SIDES) {
              add(
                "RSI extreme",
                [
                  `M${tf}`,
                  `RSI(${length}) ${low}/${100 - low}`,
                  trendName(trend),
                  `stop ${stop} ATR`,
                  targetName(target),
                  asia ? "18:00-03:00 NY" : "all hours",
                  sideName(opposite),
                ],
                (p) => {
                  const { candles, starts } = barsOf(p, tf);
                  const x = rsi(candles, length);
                  const average = sma(candles, 200);
                  return onBars(p, tf, { stop, target, hold: 12, opposite }, (i) => {
                    const now = x[i] ?? NaN;
                    const before = x[i - 1] ?? NaN;
                    const long = before >= low && now < low;
                    if (!long && !(before <= 100 - low && now > 100 - low)) return null;
                    const entry = p.m1[starts[i + 1] ?? NaN];
                    if (asia && !(entry && minuteOf(entry.openTime) < at(3))) return null;
                    const mean200 = average[i] ?? NaN;
                    if (trend && Number.isNaN(mean200)) return null;
                    if (
                      trend &&
                      !((candles[i]?.close ?? NaN) > mean200 ? long !== opposite : long === opposite)
                    ) {
                      return null;
                    }
                    return long;
                  });
                },
              );
            }
          }
        }
      }
    }
  }
}

const WINDOWS: [string, number, number][] = [
  ["18:00-03:00 NY", at(18), at(3)],
  ["03:00-08:20 NY", at(3), at(8, 20)],
  ["08:20-12:00 NY", at(8, 20), at(12)],
  ["12:00-16:45 NY", at(12), at(16, 45)],
];
for (const [name, start, end] of WINDOWS) {
  for (const trend of [false, true]) {
    for (const opposite of SIDES) {
      add("Time of day", [name, trendName(trend), opposite ? "sell" : "buy"], (p) =>
        daily(p).flatMap(({ s, up, atr }) => {
          const from = openAt(p, s, start);
          if (from === null || atr === null || (trend && up === opposite)) return [];
          return trade(p, from, indexAt(p, s, end), !opposite, atr, null);
        }),
      );
    }
  }
}

for (const k of [0.3, 0.5, 0.7]) {
  for (const target of [2, NO_TARGET]) {
    for (const trend of [false, true]) {
      for (const opposite of SIDES) {
        add(
          "Daily range breakout",
          [`${k} of yesterday`, targetName(target), trendName(trend), sideName(opposite)],
          (p) =>
            daily(p).flatMap(({ s, prev, up }) => {
              if (!prev || up === null) return [];
              const d = k * (prev.high - prev.low);
              const end = indexAt(p, s, at(16, 45));
              const b = firstBreak(p, s.from, end, s.open + d, s.open - d);
              if (!b) return [];
              const long = b.long !== opposite;
              return trend && long !== up ? [] : trade(p, b.i + 1, end, long, d, target);
            }),
        );
      }
    }
  }
}

const HALF_HOURS: [string, number, number, number, number][] = [
  ["08:20-08:50 then 13:00-13:30 NY", at(8, 20), at(8, 50), at(13), at(13, 30)],
  ["09:30-10:00 then 15:30-16:00 NY", at(9, 30), at(10), at(15, 30), at(16)],
];
for (const [name, a, b, start, end] of HALF_HOURS) {
  for (const opposite of SIDES) {
    add("First half hour", [name, sideName(opposite)], (p) =>
      daily(p).flatMap(({ s, atr }) => {
        const first = openAt(p, s, a);
        const from = openAt(p, s, start);
        if (first === null || from === null || atr === null) return [];
        const move = (p.m1[indexAt(p, s, b) - 1]?.close ?? NaN) - (p.m1[first]?.open ?? NaN);
        return move === 0 ? [] : trade(p, from, indexAt(p, s, end), move > 0 !== opposite, atr, null);
      }),
    );
  }
}

const [file, flag] = process.argv.slice(2);
if (!file) throw new Error("usage: pnpm edge:search <m1.csv> [--final]");
runFunnel(file, flag === "--final", versions, {
  title: "Well-known gold strategies",
  minSearch: 60,
  minCheck: 25,
  warmupDays: 90,
  finalTests: 6,
});
