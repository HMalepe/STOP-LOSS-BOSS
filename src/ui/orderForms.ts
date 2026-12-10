/**
 * Order Desk forms → request bodies (07-UI-SPEC #5). Pure: no DOM. This only PARSES what was typed. Whether a trade is valid
 * (lot step, caps, stops level, margin) is the server's call and comes back in the preview; the UI never decides it.
 * The one rule it enforces itself: a stop is never omitted by accident. Leave the SL empty and you must have said "No stop".
 */
export type EntrySide = "BUY" | "SELL";
export type LadderType = "BUY_LIMIT" | "BUY_STOP" | "SELL_LIMIT" | "SELL_STOP";
export type Built =
  | { readonly ok: true; readonly body: Record<string, unknown> }
  | { readonly ok: false; readonly message: string };

export interface MarketForm {
  readonly side: EntrySide;
  readonly count: string;
  readonly volume: string;
  readonly slPoints: string;
  readonly tpPoints: string;
  readonly noStop: boolean;
}
export interface LadderForm {
  readonly type: LadderType;
  readonly from: string;
  readonly to: string;
  readonly spacing: "levels" | "step";
  readonly levels: string;
  readonly stepPoints: string;
  readonly lots: "flat" | "scaled";
  readonly volume: string;
  readonly start: string;
  readonly end: string;
  readonly slPoints: string;
  readonly tpPoints: string;
  readonly noStop: boolean;
  readonly expiry: "DAY" | "GTC" | "SPECIFIED";
  /** A `datetime-local` value, read as the phone's local time. */
  readonly expiryAt: string;
}

const bad = (message: string): Built => ({ ok: false, message });
const clean = (t: string) => t.trim().replace(",", ".");

/** A positive decimal ("0.05", "0,05"), or null. */
export function parseDecimal(t: string): number | null {
  const s = clean(t);
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}
/** A positive whole number, or null. */
export function parseWhole(t: string): number | null {
  const s = t.trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** Optional points field: "" → undefined (not given), junk → null (an error). */
function optionalPoints(t: string): number | undefined | null {
  if (t.trim() === "") return undefined;
  return parseWhole(t);
}

const NO_STOP = "Add a stop loss in points, or switch on “No stop” if you really mean it.";

export function marketBody(symbol: string, f: MarketForm): Built {
  const count = parseWhole(f.count);
  if (count === null) return bad("How many orders? Enter a whole number.");
  const volume = parseDecimal(f.volume);
  if (volume === null) return bad("Enter the lot size for each order, e.g. 0.05.");
  const sl = optionalPoints(f.slPoints);
  const tp = optionalPoints(f.tpPoints);
  if (sl === null) return bad("Stop loss must be a whole number of points.");
  if (tp === null) return bad("Take profit must be a whole number of points.");
  if (sl === undefined && !f.noStop) return bad(NO_STOP);
  return {
    ok: true,
    body: {
      action: "market",
      symbol,
      side: f.side,
      count,
      volume,
      ...(sl === undefined ? { noStop: true } : { sl: { mode: "points", points: sl } }),
      ...(tp === undefined ? {} : { tp: { mode: "points", points: tp } }),
    },
  };
}

export function ladderBody(symbol: string, f: LadderForm): Built {
  const from = parseDecimal(f.from);
  const to = parseDecimal(f.to);
  if (from === null || to === null) return bad("Enter both prices of the ladder (from and to).");
  let spacing: Record<string, unknown>;
  if (f.spacing === "levels") {
    const levels = parseWhole(f.levels);
    if (levels === null) return bad("How many levels? Enter a whole number.");
    spacing = { kind: "levels", levels };
  } else {
    const step = parseWhole(f.stepPoints);
    if (step === null) return bad("Step must be a whole number of points.");
    spacing = { kind: "step", stepPoints: step };
  }
  let lots: Record<string, unknown>;
  if (f.lots === "flat") {
    const volume = parseDecimal(f.volume);
    if (volume === null) return bad("Enter the lot size for each order, e.g. 0.05.");
    lots = { kind: "flat", volume };
  } else {
    const start = parseDecimal(f.start);
    const end = parseDecimal(f.end);
    if (start === null || end === null) return bad("Enter the first and last lot size.");
    lots = { kind: "scaled", start, end };
  }
  const sl = optionalPoints(f.slPoints);
  const tp = optionalPoints(f.tpPoints);
  if (sl === null) return bad("Stop loss must be a whole number of points.");
  if (tp === null) return bad("Take profit must be a whole number of points.");
  if (sl === undefined && !f.noStop) return bad(NO_STOP);
  let expiry: Record<string, unknown>;
  if (f.expiry === "SPECIFIED") {
    const at = new Date(f.expiryAt);
    if (f.expiryAt.trim() === "" || Number.isNaN(at.getTime())) {
      return bad("Pick the date and time the orders expire.");
    }
    expiry = { type: "SPECIFIED", time: at.toISOString() };
  } else expiry = { type: f.expiry };
  return {
    ok: true,
    body: {
      action: "ladder",
      symbol,
      type: f.type,
      from,
      to,
      spacing,
      lots,
      expiry,
      ...(sl === undefined ? { noStop: true } : { slPoints: sl }),
      ...(tp === undefined ? {} : { tpPoints: tp }),
    },
  };
}

/** Cancel pending orders: one batch, or every pending order on the symbol (optionally one side). */
export function cancelBody(symbol: string, side: "ALL" | "BUY" | "SELL", batch: number | null): Built {
  return {
    ok: true,
    body: { action: "cancel", filter: { symbol, side, ...(batch === null ? {} : { batch }) } },
  };
}

export const isBuy = (t: LadderType) => t.startsWith("BUY");

/**
 * Save the Market form as a preset (R9.6): the same parsing as a preview, so a recipe can't be saved that couldn't be previewed.
 * Market recipes are points only, so nothing in them can go stale.
 */
export function marketPreset(symbol: string, name: string, f: MarketForm): Built {
  const n = name.trim();
  if (n === "") return bad("Give the preset a name.");
  const b = marketBody(symbol, f);
  if (!b.ok) return b;
  const rest = { ...b.body };
  delete rest.action;
  return { ok: true, body: { name: n, pinned: true, recipe: { kind: "market", ...rest } } };
}
