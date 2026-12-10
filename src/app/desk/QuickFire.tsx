"use client";
import { Zap } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, type PlanSummary, type PresetRow } from "@/ui/api";
import { cx } from "@/ui/cx";
import type { Ask } from "@/ui/logic";

type Side = "BUY" | "SELL";

/** The sheet's sentence for a fired preset: a market batch, or a ladder read back from the levels the server resolved. */
export function askFor(p: PresetRow, plan: PlanSummary): Ask {
  if (p.recipe.kind === "market") return { action: "market" };
  const prices = plan.breakdown.prices ?? [];
  return {
    action: "ladder",
    type: p.recipe.type,
    from: String(prices[0] ?? "?"),
    to: String(prices[prices.length - 1] ?? "?"),
  };
}

/**
 * Quick-fire (07-UI-SPEC): the owner's pinned presets as big buttons for the symbol on screen, plus a BUY/SELL toggle that
 * flips market presets. Tapping one builds a FRESH plan from the live quote (R9.6) and opens the normal confirm sheet.
 * It never sends anything by itself: preview, confirm, execute, same as every other path.
 */
export function QuickFire({
  symbol,
  blocked,
  refreshKey,
  onPlan,
  onProblem,
}: {
  readonly symbol: string;
  readonly blocked: boolean;
  /** Bumped when a preset was saved, so the strip reloads. */
  readonly refreshKey: number;
  readonly onPlan: (plan: PlanSummary, ask: Ask) => void;
  readonly onProblem: (code: string, message: string, status: number) => void;
}) {
  const [items, setItems] = useState<readonly PresetRow[] | null>(null);
  const [side, setSide] = useState<Side>("BUY");
  const [firing, setFiring] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [sure, setSure] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let live = true;
    void api.presets().then((r) => {
      if (live) setItems(r.ok ? r.data.items : []);
    });
    return () => {
      live = false;
    };
  }, [refreshKey, reload]);

  const fire = useCallback(
    async (p: PresetRow) => {
      setFiring(p.id);
      const r = await api.firePreset(p.id, p.recipe.kind === "market" ? side : undefined);
      setFiring(null);
      if (r.ok) onPlan(r.data, askFor(p, r.data));
      else onProblem(r.code, r.message, r.status);
    },
    [side, onPlan, onProblem],
  );

  const unpin = async (p: PresetRow) => {
    const r = await api.updatePreset(p.id, { pinned: false });
    if (r.ok) setReload((n) => n + 1);
    else onProblem(r.code, r.message, r.status);
  };
  const remove = async (p: PresetRow) => {
    if (sure !== p.id) {
      setSure(p.id); // two taps: a slip can't delete a preset
      return;
    }
    setSure(null);
    const r = await api.deletePreset(p.id);
    if (r.ok) setReload((n) => n + 1);
    else onProblem(r.code, r.message, r.status);
  };

  const mine = (items ?? []).filter((p) => p.pinned && p.recipe.symbol === symbol);
  if (items !== null && mine.length === 0) return null;

  return (
    <section aria-label="Quick fire" className="panel flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="eyebrow flex items-center gap-1.5">
          <Zap aria-hidden className="size-3.5" />
          Quick fire
        </h2>
        <div className="flex items-center gap-2">
          <div role="group" aria-label="Quick fire side" className="grid w-44 grid-cols-2 gap-1">
            {(["BUY", "SELL"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={side === v}
                onClick={() => {
                  setSide(v);
                }}
                className={cx(
                  "min-h-tap rounded-md border text-sm font-semibold transition-colors",
                  side === v
                    ? v === "BUY"
                      ? "border-up bg-up/20 text-up"
                      : "border-down bg-down/20 text-down"
                    : "border-line-strong text-muted",
                )}
              >
                {v === "BUY" ? "Buy" : "Sell"}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-pressed={editing}
            onClick={() => {
              setEditing(!editing);
              setSure(null);
            }}
            className="min-h-tap rounded-md px-3 text-sm text-muted"
          >
            {editing ? "Done" : "Edit"}
          </button>
        </div>
      </div>
      {items === null ? (
        <div className="skeleton h-14" />
      ) : (
        <ul className="grid grid-cols-2 gap-2">
          {mine.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                disabled={blocked || firing !== null}
                onClick={() => void fire(p)}
                aria-label={`Fire ${p.name}`}
                className={cx(
                  "flex min-h-tap w-full flex-col items-start justify-center rounded-md border px-3 py-2 text-left transition-colors",
                  "border-line-strong bg-raised hover:border-accent disabled:text-faint",
                  firing === p.id && "border-accent",
                )}
              >
                <span className="truncate text-sm font-medium text-text">{p.name}</span>
                <span className="num text-xs text-muted">
                  {p.recipe.kind === "market" ? (
                    <>
                      <span className={side === "BUY" ? "text-up" : "text-down"}>
                        {side === "BUY" ? "Buy" : "Sell"}
                      </span>{" "}
                      {String(p.recipe.count)} × {String(p.recipe.volume)}
                    </>
                  ) : (
                    `Ladder ${p.recipe.type.replace("_", " ").toLowerCase()}`
                  )}
                  {p.absolute ? " · fixed price" : ""}
                </span>
              </button>
              {editing ? (
                <div className="mt-1 grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => void unpin(p)}
                    aria-label={`Unpin ${p.name}`}
                    className="min-h-tap rounded-md border border-line-strong text-xs text-muted"
                  >
                    Unpin
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(p)}
                    aria-label={`Delete ${p.name}`}
                    className={cx(
                      "min-h-tap rounded-md border text-xs",
                      sure === p.id ? "border-down bg-down/20 text-down" : "border-line-strong text-muted",
                    )}
                  >
                    {sure === p.id ? "Tap again" : "Delete"}
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
