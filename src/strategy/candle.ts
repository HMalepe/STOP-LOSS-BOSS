/** Spec docs/14-HA-REVERSAL-SPEC.md §2.1. Prices are integer broker points (ingestion converts with the symbol's metadata). */
export type Direction = "bullish" | "bearish" | "neutral";

export interface Candle {
  /** UTC epoch ms of the candle open. */
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export class CandleError extends Error {
  override name = "CandleError";
}

export function direction(open: number, close: number): Direction {
  return close > open ? "bullish" : close < open ? "bearish" : "neutral";
}

/** Rejects anything that is not a well-formed closed candle in integer points. Ingestion quarantines; this is the last guard. */
export function assertCandle(c: Candle): void {
  const vals = [c.openTime, c.open, c.high, c.low, c.close];
  if (!vals.every(Number.isSafeInteger)) {
    throw new CandleError(`candle ${c.openTime}: values must be integer points`);
  }
  if (c.high < Math.max(c.open, c.close) || c.low > Math.min(c.open, c.close)) {
    throw new CandleError(`candle ${c.openTime}: high/low do not contain open/close`);
  }
}
