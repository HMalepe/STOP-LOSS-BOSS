/**
 * R9.11: the filling modes to ask for, from what the symbol reports. IOC first: it is the one that can fill partly
 * (R6.7 handles that), where FOK is all-or-nothing. BOC and RETURN are not used for market entries. null = the feed
 * didn't say, so we pass nothing and the SDK default applies (all allowed, FOK preferred).
 */
import type { SymbolSpec } from "./types";

export type OrderFilling = "ORDER_FILLING_IOC" | "ORDER_FILLING_FOK";

export function fillingFor(spec: SymbolSpec): readonly OrderFilling[] | null {
  const m = spec.fillingModes;
  if (m === undefined || m.length === 0) return null;
  const out: OrderFilling[] = [];
  if (m.includes("SYMBOL_FILLING_IOC")) out.push("ORDER_FILLING_IOC");
  if (m.includes("SYMBOL_FILLING_FOK")) out.push("ORDER_FILLING_FOK");
  return out.length === 0 ? null : out;
}
