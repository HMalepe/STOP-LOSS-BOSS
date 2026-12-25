/**
 * Paper observation of a signal, spec §8. Movements are measured, nothing is traded: there is no TP, SL or exit in V1.
 * MT5 bars are bid prices with one spread per bar, so the ask is modelled as bid + that bar's spread.
 */
import { type Candle, CandleError, type Direction, assertCandle } from "./candle";

export const HORIZONS = [1, 5, 10, 15, 30, 60] as const;

/** All in points. MFE and MAE are the best and worst excursions, both as positive distances, before spread. */
export interface Checkpoint {
  gross: number;
  net: number;
  mfe: number;
  mae: number;
}

/** Signal on candle `i`: enter at the open of `i + 1`, read the close `horizon` candles in. Null if data runs out. */
export function observe(
  candles: readonly Candle[],
  spreads: readonly number[],
  i: number,
  side: Exclude<Direction, "neutral">,
  horizon: number,
): Checkpoint | null {
  const path = candles.slice(i + 1, i + 1 + horizon);
  const [entry] = path;
  const last = path.at(-1);
  if (!entry || !last || path.length < horizon) return null;
  const up = Math.max(...path.map((c) => c.high)) - entry.open;
  const down = entry.open - Math.min(...path.map((c) => c.low));
  const move = last.close - entry.open;
  const long = side === "bullish";
  const gross = long ? move : -move;
  const spread = spreads[long ? i + 1 : i + horizon] ?? NaN;
  return { gross, net: gross - spread, mfe: long ? up : down, mae: long ? down : up };
}

const HEADER = "<DATE>\t<TIME>\t<OPEN>\t<HIGH>\t<LOW>\t<CLOSE>\t<TICKVOL>\t<VOL>\t<SPREAD>";

/**
 * MT5 "Export Bars" text to integer points. `digits` is the symbol's price precision. Times are read as UTC, which is
 * Exness server time. Any bad row refuses the file.
 */
export function parseMt5Bars(text: string, digits: number): { candles: Candle[]; spreads: number[] } {
  const [header, ...rows] = text.trimEnd().split(/\r?\n/);
  if (header !== HEADER) throw new CandleError("not an MT5 bar export");
  const price = new RegExp(String.raw`^\d+\.\d{${digits}}$`);
  const candles: Candle[] = [];
  const spreads: number[] = [];
  rows.forEach((row, n) => {
    const [date = "", time = "", ...rest] = row.split("\t");
    const openTime = Date.parse(`${date.replaceAll(".", "-")}T${time}Z`);
    const prices = rest.slice(0, 4);
    const spread = rest[6] ?? "";
    if (Number.isNaN(openTime) || !prices.every((p) => price.test(p)) || !/^\d+$/.test(spread)) {
      throw new CandleError(`row ${n + 2} is malformed`);
    }
    const [open, high, low, close] = prices.map((p) => Number(p.replace(".", ""))) as [
      number,
      number,
      number,
      number,
    ];
    const candle = { openTime, open, high, low, close };
    assertCandle(candle);
    candles.push(candle);
    spreads.push(Number(spread));
  });
  return { candles, spreads };
}

/**
 * Confidence interval for the mean, resampling whole days: signals on the same day overlap and share the same market,
 * so treating them as independent would make the interval too narrow. Seeded, so reruns match.
 */
export function bootstrapMeanCi(days: readonly (readonly number[])[], level: number): [number, number] {
  const RUNS = 5_000;
  const blocks = days.map((d) => ({ sum: d.reduce((a, b) => a + b, 0), n: d.length }));
  let seed = 1;
  const next = () => (seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647;
  const means = Array.from({ length: RUNS }, () => {
    let sum = 0;
    let n = 0;
    blocks.forEach(() => {
      const b = blocks[Math.floor(next() * blocks.length)];
      sum += b?.sum ?? 0;
      n += b?.n ?? 0;
    });
    return sum / n;
  }).sort((a, b) => a - b);
  const at = (q: number) => means[Math.min(RUNS - 1, Math.floor(q * RUNS))] ?? NaN;
  return [at((1 - level) / 2), at((1 + level) / 2)];
}

/** M1 to a bigger timeframe, on UTC boundaries as MT5 does. `starts[k]` is the index of bar k's first minute. */
export function aggregate(m1: readonly Candle[], minutes: number): { candles: Candle[]; starts: number[] } {
  const size = minutes * 60_000;
  const candles: Candle[] = [];
  const starts: number[] = [];
  m1.forEach((c, i) => {
    const openTime = Math.floor(c.openTime / size) * size;
    const bar = candles.at(-1);
    if (bar?.openTime !== openTime) {
      candles.push({ ...c, openTime });
      starts.push(i);
      return;
    }
    bar.high = Math.max(bar.high, c.high);
    bar.low = Math.min(bar.low, c.low);
    bar.close = c.close;
  });
  return { candles, starts };
}

export interface TradePlan {
  /** Enter at the open of candle `from`; if nothing is hit, leave at the close of candle `until - 1`. */
  from: number;
  until: number;
  side: Exclude<Direction, "neutral">;
  /** Stop distance in points. */
  risk: number;
  /** Target as a multiple of risk. Null means no stop and no target: a pure time exit. */
  target: number | null;
}

/**
 * One paper trade walked candle by candle. Pessimistic where a bar is ambiguous: both levels touched counts as the
 * stop, a gap through the stop fills at the open, a gap through the target still gets only the target.
 */
export function simulateTrade(
  candles: readonly Candle[],
  spreads: readonly number[],
  { from, until, side, risk, target }: TradePlan,
): { net: number; exit: number } | null {
  const long = side === "bullish";
  const first = candles[from];
  if (!first || until <= from) return null;
  const ask = (i: number) => spreads[i] ?? NaN;
  const entry = long ? first.open + ask(from) : first.open;
  let net = 0;
  let exit = from;
  for (let i = from; i < Math.min(until, candles.length); i++) {
    const c = candles[i];
    if (!c) break;
    // Profit if closed at this bid: a long sells at the bid, a short buys back at the ask.
    const at = (bid: number) => (long ? bid - entry : entry - (bid + ask(i)));
    if (target !== null) {
      if (at(long ? c.low : c.high) <= -risk) return { net: Math.min(-risk, at(c.open)), exit: i };
      if (at(long ? c.high : c.low) >= target * risk) return { net: target * risk, exit: i };
    }
    net = at(c.close);
    exit = i;
  }
  return { net, exit };
}
