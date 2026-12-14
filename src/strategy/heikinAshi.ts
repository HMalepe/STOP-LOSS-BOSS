/**
 * Heiken Ashi, spec §2.4. Pure and deterministic.
 *
 * Fixed point: HA values are integers in units of 1/HA_SCALE of a broker point. HA close and the seed are exact;
 * the recurrence HA_Open = (prevOpen + prevClose) / 2 halves forever, so it is rounded half-to-even on that grid
 * (error stays under 1 unit = 1/1024 point). Same integers in, same integers out, in any language or in SQL.
 */
import { type Candle, CandleError, type Direction, assertCandle, direction } from "./candle";

export const HA_SCALE = 1024;
/** Bump when the maths or rounding changes; persisted with every HA row (spec §5.1 ha_candles.calculation_version). */
export const HA_CALC_VERSION = "ha-fixed1024-v1";

export interface HaCandle {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  direction: Direction;
}

/** Halve an integer, ties to even. */
function half(n: number): number {
  const f = Math.floor(n / 2);
  return n % 2 === 0 || f % 2 === 0 ? f : f + 1;
}

function build(c: Candle, open: number): HaCandle {
  const close = (HA_SCALE / 4) * (c.open + c.high + c.low + c.close);
  return {
    openTime: c.openTime,
    open,
    close,
    high: Math.max(c.high * HA_SCALE, open, close),
    low: Math.min(c.low * HA_SCALE, open, close),
    direction: direction(open, close),
  };
}

/** First candle of a series: HA_Open = (O + C) / 2. */
export function haSeed(c: Candle): HaCandle {
  assertCandle(c);
  return build(c, (HA_SCALE / 2) * (c.open + c.close));
}

export function haNext(prev: HaCandle, c: Candle): HaCandle {
  assertCandle(c);
  if (c.openTime <= prev.openTime) {
    throw new CandleError(`candle ${c.openTime} is not after ${prev.openTime}`);
  }
  return build(c, half(prev.open + prev.close));
}

/**
 * HA for a chronological run of candles. Pass `from` (the last HA candle, i.e. a snapshot) to continue a series;
 * omit it to seed from the first candle. Snapshot-continue equals full recalculation by construction.
 */
export function haSeries(candles: readonly Candle[], from?: HaCandle): HaCandle[] {
  const out: HaCandle[] = [];
  let prev = from;
  for (const c of candles) {
    prev = prev ? haNext(prev, c) : haSeed(c);
    out.push(prev);
  }
  return out;
}
