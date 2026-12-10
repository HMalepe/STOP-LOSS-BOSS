/**
 * Pure builders for what the Batches card sends (R9.9). A batch is addressed by its number; the server turns that into the
 * magic filter. Nothing here decides whether a trade is valid: it only shapes the request and catches typos early.
 */
import { parsePrice } from "./logic";

export type BatchBody = Record<string, unknown>;
export type Built =
  { readonly ok: true; readonly body: BatchBody } | { readonly ok: false; readonly message: string };

const filterOf = (symbol: string, batch: number) => ({ symbol, side: "ALL", batch });

export function batchLevels(symbol: string, batch: number, sl: string, tp: string): Built {
  const s = sl.trim() === "" ? undefined : parsePrice(sl);
  const t = tp.trim() === "" ? undefined : parsePrice(tp);
  if (s === null || t === null) return { ok: false, message: "SL and TP must be prices." };
  if (s === undefined && t === undefined) return { ok: false, message: "Enter an SL, a TP, or both." };
  return {
    ok: true,
    body: {
      action: "levels",
      filter: filterOf(symbol, batch),
      ...(s === undefined ? {} : { stopLoss: s }),
      ...(t === undefined ? {} : { takeProfit: t }),
    },
  };
}

export function batchBreakeven(symbol: string, batch: number, offset: string): Built {
  const n = offset.trim() === "" ? 0 : Number(offset);
  if (!Number.isInteger(n) || n < 0) return { ok: false, message: "Points must be a whole number." };
  return { ok: true, body: { action: "breakeven", filter: filterOf(symbol, batch), offsetPoints: n } };
}

export function batchCancel(symbol: string, batch: number): BatchBody {
  return { action: "cancel", filter: filterOf(symbol, batch) };
}
