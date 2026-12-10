/**
 * R9.12: a pending order's expiry is explicit, allowed by the symbol, and in the future. Pure: the caller passes the clock.
 * MT5 modes: GTC, DAY, SPECIFIED (an exact time), SPECIFIED_DAY (a day). We send DAY as ORDER_TIME_DAY, a chosen time as
 * ORDER_TIME_SPECIFIED, GTC as ORDER_TIME_GTC.
 */
import type { SymbolSpec } from "./types";

export type ExpiryChoice =
  { readonly type: "DAY" } | { readonly type: "GTC" } | { readonly type: "SPECIFIED"; readonly time: string };

const NEEDS: Record<ExpiryChoice["type"], string> = {
  DAY: "SYMBOL_EXPIRATION_DAY",
  GTC: "SYMBOL_EXPIRATION_GTC",
  SPECIFIED: "SYMBOL_EXPIRATION_SPECIFIED",
};
const WORDS: Record<ExpiryChoice["type"], string> = {
  DAY: "end of day",
  GTC: "good-till-cancelled",
  SPECIFIED: "a chosen time",
};

/** null when fine, otherwise the plain-words reason the plan can't be built. */
export function expiryProblem(e: ExpiryChoice, spec: SymbolSpec, now: number): string | null {
  if (e.type === "SPECIFIED") {
    const at = Date.parse(e.time);
    if (!Number.isFinite(at)) return "The expiry time isn't a valid date and time.";
    if (at <= now) return "The expiry time is already in the past.";
  }
  const allowed = spec.expirationModes;
  if (allowed === undefined || allowed.length === 0) return null;
  const ok =
    allowed.includes(NEEDS[e.type]) ||
    (e.type === "SPECIFIED" && allowed.includes("SYMBOL_EXPIRATION_SPECIFIED_DAY"));
  return ok ? null : `${spec.symbol} doesn't accept ${WORDS[e.type]} expiry on pending orders. Pick another.`;
}
