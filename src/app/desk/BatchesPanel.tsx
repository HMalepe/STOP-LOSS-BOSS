"use client";
import { ChevronDown, Layers } from "lucide-react";
import { useEffect, useState } from "react";
import { api, type BatchRow, type PlanSummary } from "@/ui/api";
import { ArmButton } from "@/ui/ArmButton";
import { Button } from "@/ui/Button";
import { batchBreakeven, batchCancel, batchLevels } from "@/ui/batchActions";
import { cx } from "@/ui/cx";
import type { Ask } from "@/ui/logic";
import { signedMoney } from "@/ui/logic";

const POLL_MS = 5_000;

/**
 * The batches on the book (R9.9): one card per batch you fired, newest first. Tap one to manage JUST that batch: SL/TP,
 * break-even, cancel its pending orders, close it. Everything except "Close batch" goes through preview and the confirm
 * sheet like any other action; close is the same two-tap arm as Close All.
 */
export function BatchesPanel({
  blocked,
  refreshKey,
  onPreview,
  onClosed,
  onProblem,
}: {
  readonly blocked: boolean;
  readonly refreshKey: number;
  readonly onPreview: (body: Record<string, unknown>, ask: Ask) => void;
  readonly onClosed: (executionId: string, total: number) => void;
  readonly onProblem: (code: string, message: string, status: number) => void;
}) {
  const [items, setItems] = useState<readonly BatchRow[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [sl, setSl] = useState("");
  const [tp, setTp] = useState("");
  const [be, setBe] = useState("");
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const load = () => {
      void api.batches().then((r) => {
        if (live && r.ok) setItems(r.data.items);
      });
    };
    load();
    const t = setInterval(load, POLL_MS);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [refreshKey]);

  if (items === null || items.length === 0) return null;

  const symbolOf = (b: BatchRow) => b.symbols[0] ?? "";
  const send = (built: ReturnType<typeof batchLevels>, ask: Ask) => {
    if (!built.ok) {
      setNote(built.message);
      return;
    }
    setNote(null);
    onPreview(built.body, ask);
  };
  const close = async (b: BatchRow) => {
    const r = await api.closeNow(symbolOf(b), b.batchSeq);
    if (!r.ok) {
      onProblem(r.code, r.message, r.status);
      return;
    }
    onClosed(r.data.executionId, b.positions.count + b.orders.count);
  };

  return (
    <section aria-label="Batches" className="panel flex flex-col">
      <h2 className="eyebrow flex items-center gap-1.5 px-4 pb-1 pt-4">
        <Layers aria-hidden className="size-3.5" />
        Batches
      </h2>
      <ul className="flex flex-col">
        {items.map((b) => {
          const isOpen = open === b.batchSeq;
          const pl = b.positions.profit;
          return (
            <li key={b.batchSeq} className="border-t border-line first:border-t-0">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => {
                  setOpen(isOpen ? null : b.batchSeq);
                  setNote(null);
                }}
                className="flex min-h-tap w-full items-center gap-3 px-4 py-3 text-left"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium text-text">
                    Batch #{b.batchSeq} · {b.symbols.join(", ")}
                  </span>
                  <span className="num text-xs text-muted">
                    {b.positions.count} open ({b.positions.buys}↑ {b.positions.sells}↓) · {b.orders.count}{" "}
                    pending · {(b.positions.lots + b.orders.lots).toFixed(2)} lots
                  </span>
                  {b.positions.withoutStop > 0 ? (
                    <span className="text-xs font-medium text-warn">
                      {b.positions.withoutStop} without a stop loss
                    </span>
                  ) : null}
                </span>
                <span className={cx("num text-sm", pl > 0 ? "text-up" : pl < 0 ? "text-down" : "text-muted")}>
                  {signedMoney(pl)}
                </span>
                <ChevronDown
                  aria-hidden
                  className={cx("size-4 text-muted transition-transform", isOpen && "rotate-180")}
                />
              </button>
              {isOpen ? (
                <div className="flex flex-col gap-3 px-4 pb-4">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1 text-xs text-muted">
                      Stop loss
                      <input
                        inputMode="decimal"
                        value={sl}
                        onChange={(e) => {
                          setSl(e.target.value);
                        }}
                        className="num min-h-tap rounded-md border border-line-strong bg-raised px-3 text-text"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-muted">
                      Take profit
                      <input
                        inputMode="decimal"
                        value={tp}
                        onChange={(e) => {
                          setTp(e.target.value);
                        }}
                        className="num min-h-tap rounded-md border border-line-strong bg-raised px-3 text-text"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="ghost"
                      disabled={blocked || b.positions.count === 0}
                      onClick={() => {
                        send(batchLevels(symbolOf(b), b.batchSeq, sl, tp), {
                          action: "levels",
                          ...(sl.trim() === "" ? {} : { stopLoss: sl }),
                          ...(tp.trim() === "" ? {} : { takeProfit: tp }),
                        });
                      }}
                    >
                      Preview SL / TP
                    </Button>
                    <div className="flex gap-2">
                      <input
                        aria-label="Break-even offset (points)"
                        inputMode="numeric"
                        placeholder="+pts"
                        value={be}
                        onChange={(e) => {
                          setBe(e.target.value);
                        }}
                        className="num min-h-tap w-16 rounded-md border border-line-strong bg-raised px-2 text-text"
                      />
                      <Button
                        variant="ghost"
                        block
                        disabled={blocked || b.positions.count === 0}
                        onClick={() => {
                          send(batchBreakeven(symbolOf(b), b.batchSeq, be), {
                            action: "breakeven",
                            offsetPoints: be.trim() === "" ? 0 : Number(be),
                          });
                        }}
                      >
                        Break-even
                      </Button>
                    </div>
                  </div>
                  {b.orders.count > 0 ? (
                    <Button
                      variant="ghost"
                      block
                      disabled={blocked}
                      onClick={() => {
                        onPreview(batchCancel(symbolOf(b), b.batchSeq), { action: "cancel" });
                      }}
                    >
                      Cancel {b.orders.count} pending
                    </Button>
                  ) : null}
                  {note === null ? null : (
                    <p role="alert" className="text-sm text-down">
                      {note}
                    </p>
                  )}
                  <ArmButton
                    label={`Close batch #${String(b.batchSeq)}`}
                    armedLabel={`Tap again: close batch #${String(b.batchSeq)} (${String(b.positions.count + b.orders.count)})`}
                    onFire={() => void close(b)}
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export type { PlanSummary };
