"use client";
import { Crosshair } from "lucide-react";
import { useEffect, useState } from "react";
import { api, type BatchRow } from "@/ui/api";
import { Button } from "@/ui/Button";
import { cx } from "@/ui/cx";
import type { Ask } from "@/ui/logic";
import {
  cancelBody,
  isBuy,
  marketPreset,
  ladderBody,
  marketBody,
  type Built,
  type EntrySide,
  type LadderForm,
  type LadderType,
  type MarketForm,
} from "@/ui/orderForms";
import { PriceInput } from "@/ui/PriceInput";
import { Segmented } from "@/ui/Segmented";
import { EmptyState } from "@/ui/States";

type Kind = "market" | "ladder" | "cancel";

const MARKET0: MarketForm = {
  side: "BUY",
  count: "10",
  volume: "",
  slPoints: "",
  tpPoints: "",
  noStop: false,
};
const LADDER0: LadderForm = {
  type: "BUY_LIMIT",
  from: "",
  to: "",
  spacing: "levels",
  levels: "10",
  stepPoints: "",
  lots: "flat",
  volume: "",
  start: "",
  end: "",
  slPoints: "",
  tpPoints: "",
  noStop: false,
  expiry: "DAY",
  expiryAt: "",
};

const INPUT =
  "num min-h-tap w-full rounded-md border border-line-strong bg-surface px-3 text-lg text-text placeholder:text-faint focus:border-accent focus:outline-none";

function Field({
  label,
  value,
  onChange,
  unit,
  mode = "numeric",
  placeholder,
  optional = false,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (v: string) => void;
  readonly unit?: string;
  readonly mode?: "numeric" | "decimal";
  readonly placeholder?: string;
  readonly optional?: boolean;
}) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1.5">
      <span className="eyebrow">
        {label}
        {optional ? <span className="ml-1 normal-case tracking-normal text-faint">optional</span> : null}
      </span>
      <span className="relative">
        <input
          inputMode={mode}
          autoComplete="off"
          spellCheck={false}
          value={value}
          placeholder={placeholder}
          onChange={(e) => {
            onChange(mode === "numeric" ? e.target.value.replace(/\D/g, "") : e.target.value);
          }}
          className={cx(INPUT, unit !== undefined && "pr-12")}
        />
        {unit === undefined ? null : (
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">
            {unit}
          </span>
        )}
      </span>
    </label>
  );
}

/** "No stop" is a deliberate switch, never the absence of a value (non-negotiable 9). */
function NoStop({
  on,
  hasStop,
  onChange,
}: {
  readonly on: boolean;
  readonly hasStop: boolean;
  readonly onChange: (v: boolean) => void;
}) {
  return (
    <label
      className={cx(
        "flex min-h-tap items-center gap-3 rounded-md border px-3 text-sm",
        on && !hasStop ? "border-warn/50 bg-warn/8 text-text" : "border-line text-subtle",
      )}
    >
      <input
        type="checkbox"
        checked={on && !hasStop}
        disabled={hasStop}
        onChange={(e) => {
          onChange(e.target.checked);
        }}
        className="size-5 accent-[var(--color-warn)]"
      />
      <span>
        No stop loss
        <span className="block text-xs text-muted">
          {hasStop ? "Off while a stop is set." : "Only if you really mean it. Risk shows as unlimited."}
        </span>
      </span>
    </label>
  );
}

const money = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

/**
 * The Orders tab (07-UI-SPEC #5): Market · Ladder · Cancel. It collects what was typed and hands a request to `onPreview`;
 * the server decides whether it is valid and returns the plan the confirm sheet shows (risk, margin, spread). Nothing is sent from here.
 */
export function OrdersTab({
  symbol,
  digits,
  bid,
  ask,
  blocked,
  busy,
  onPreview,
  onInvalid,
  onSaved,
}: {
  readonly symbol: string;
  readonly digits: number;
  readonly bid?: number;
  readonly ask?: number;
  readonly blocked: boolean;
  readonly busy: boolean;
  readonly onPreview: (body: Record<string, unknown>, ask: Ask) => void;
  readonly onInvalid: (message: string) => void;
  /** A preset was saved and pinned: the Quick-fire strip should reload. */
  readonly onSaved: (name: string) => void;
}) {
  const [presetName, setPresetName] = useState("");
  const [saving, setSaving] = useState(false);
  const [kind, setKind] = useState<Kind>("market");
  const [m, setM] = useState<MarketForm>(MARKET0);
  const [l, setL] = useState<LadderForm>(LADDER0);
  const [cancelSide, setCancelSide] = useState<"ALL" | "BUY" | "SELL">("ALL");
  const [batch, setBatch] = useState<number | null>(null);
  const [batches, setBatches] = useState<readonly BatchRow[] | null>(null);
  const setMk = (p: Partial<MarketForm>) => {
    setM((x) => ({ ...x, ...p }));
  };
  const setLd = (p: Partial<LadderForm>) => {
    setL((x) => ({ ...x, ...p }));
  };

  useEffect(() => {
    if (kind !== "cancel") return;
    let live = true;
    void api.batches().then((r) => {
      if (live) setBatches(r.ok ? r.data.items : []);
    });
    return () => {
      live = false;
    };
  }, [kind, symbol]);
  // A pick that vanished (cancelled elsewhere) falls back to "everything pending".
  const mine = (batches ?? []).filter((b) => b.symbols.includes(symbol) && b.orders.count > 0);
  const picked = batch !== null && mine.some((b) => b.batchSeq === batch) ? batch : null;

  const savePreset = async () => {
    const built = marketPreset(symbol, presetName, m);
    if (!built.ok) {
      onInvalid(built.message);
      return;
    }
    setSaving(true);
    const r = await api.savePreset(built.body);
    setSaving(false);
    if (r.ok) {
      setPresetName("");
      onSaved(r.data.name);
    } else onInvalid(r.message);
  };

  const go = (built: Built, askFor: Ask) => {
    if (built.ok) onPreview(built.body, askFor);
    else onInvalid(built.message);
  };

  return (
    <div className="flex flex-col gap-5">
      <Segmented
        label="Order type"
        value={kind}
        onChange={setKind}
        options={[
          { value: "market", label: "Market" },
          { value: "ladder", label: "Ladder" },
          { value: "cancel", label: "Cancel" },
        ]}
      />

      {kind === "market" ? (
        <div className="flex flex-col gap-4">
          <Segmented<EntrySide>
            label="Side"
            value={m.side}
            onChange={(side) => {
              setMk({ side });
            }}
            options={[
              { value: "BUY", label: "Buy" },
              { value: "SELL", label: "Sell" },
            ]}
          />
          <div className="flex gap-3">
            <Field
              label="Orders"
              value={m.count}
              onChange={(count) => {
                setMk({ count });
              }}
            />
            <Field
              label="Lots each"
              value={m.volume}
              mode="decimal"
              placeholder="0.05"
              onChange={(volume) => {
                setMk({ volume });
              }}
            />
          </div>
          <div className="flex gap-3">
            <Field
              label="Stop loss"
              unit="pts"
              value={m.slPoints}
              onChange={(slPoints) => {
                setMk({ slPoints });
              }}
            />
            <Field
              label="Take profit"
              unit="pts"
              optional
              value={m.tpPoints}
              onChange={(tpPoints) => {
                setMk({ tpPoints });
              }}
            />
          </div>
          <NoStop
            on={m.noStop}
            hasStop={m.slPoints !== ""}
            onChange={(noStop) => {
              setMk({ noStop });
            }}
          />
          <Button
            variant="primary"
            block
            loading={busy}
            disabled={blocked}
            icon={<Crosshair aria-hidden className="size-4" />}
            onClick={() => {
              go(marketBody(symbol, m), { action: "market" });
            }}
          >
            Preview {m.side === "BUY" ? "buys" : "sells"}
          </Button>
          <div className="flex items-end gap-2 border-t border-line pt-4">
            <label className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="eyebrow">Save as quick-fire preset</span>
              <input
                value={presetName}
                maxLength={40}
                placeholder="e.g. Scalp 10 × 0.05"
                onChange={(e) => {
                  setPresetName(e.target.value);
                }}
                className={INPUT}
              />
            </label>
            <Button loading={saving} onClick={() => void savePreset()}>
              Save
            </Button>
          </div>
        </div>
      ) : kind === "ladder" ? (
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="eyebrow">Order type</span>
            <select
              value={l.type}
              onChange={(e) => {
                setLd({ type: e.target.value as LadderType });
              }}
              className={cx(INPUT, "appearance-none")}
            >
              <option value="BUY_LIMIT">Buy limit (below price)</option>
              <option value="BUY_STOP">Buy stop (above price)</option>
              <option value="SELL_LIMIT">Sell limit (above price)</option>
              <option value="SELL_STOP">Sell stop (below price)</option>
            </select>
          </label>
          <PriceInput
            label="From"
            value={l.from}
            onChange={(from) => {
              setLd({ from });
            }}
            digits={digits}
            {...(isBuy(l.type) && ask !== undefined ? { ask } : {})}
            {...(bid === undefined ? {} : { bid })}
          />
          <PriceInput
            label="To"
            value={l.to}
            onChange={(to) => {
              setLd({ to });
            }}
            digits={digits}
            {...(bid === undefined ? {} : { bid })}
            {...(ask === undefined ? {} : { ask })}
          />
          <Segmented<"levels" | "step">
            label="Spacing"
            value={l.spacing}
            onChange={(spacing) => {
              setLd({ spacing });
            }}
            options={[
              { value: "levels", label: "Number of levels" },
              { value: "step", label: "Step in points" },
            ]}
          />
          {l.spacing === "levels" ? (
            <Field
              label="Levels"
              value={l.levels}
              onChange={(levels) => {
                setLd({ levels });
              }}
            />
          ) : (
            <Field
              label="Step"
              unit="pts"
              value={l.stepPoints}
              onChange={(stepPoints) => {
                setLd({ stepPoints });
              }}
            />
          )}
          <Segmented<"flat" | "scaled">
            label="Lot sizing"
            value={l.lots}
            onChange={(lots) => {
              setLd({ lots });
            }}
            options={[
              { value: "flat", label: "Same lots" },
              { value: "scaled", label: "Scaled" },
            ]}
          />
          {l.lots === "flat" ? (
            <Field
              label="Lots each"
              mode="decimal"
              placeholder="0.05"
              value={l.volume}
              onChange={(volume) => {
                setLd({ volume });
              }}
            />
          ) : (
            <div className="flex gap-3">
              <Field
                label="First lot"
                mode="decimal"
                value={l.start}
                onChange={(start) => {
                  setLd({ start });
                }}
              />
              <Field
                label="Last lot"
                mode="decimal"
                value={l.end}
                onChange={(end) => {
                  setLd({ end });
                }}
              />
            </div>
          )}
          <div className="flex gap-3">
            <Field
              label="Stop loss"
              unit="pts"
              value={l.slPoints}
              onChange={(slPoints) => {
                setLd({ slPoints });
              }}
            />
            <Field
              label="Take profit"
              unit="pts"
              optional
              value={l.tpPoints}
              onChange={(tpPoints) => {
                setLd({ tpPoints });
              }}
            />
          </div>
          <NoStop
            on={l.noStop}
            hasStop={l.slPoints !== ""}
            onChange={(noStop) => {
              setLd({ noStop });
            }}
          />
          <Segmented<"DAY" | "GTC" | "SPECIFIED">
            label="Expiry"
            value={l.expiry}
            onChange={(expiry) => {
              setLd({ expiry });
            }}
            options={[
              { value: "DAY", label: "Today" },
              { value: "SPECIFIED", label: "Date" },
              { value: "GTC", label: "Never" },
            ]}
          />
          {l.expiry === "SPECIFIED" ? (
            <label className="flex flex-col gap-1.5">
              <span className="eyebrow">Expires at</span>
              <input
                type="datetime-local"
                value={l.expiryAt}
                onChange={(e) => {
                  setLd({ expiryAt: e.target.value });
                }}
                className={INPUT}
              />
            </label>
          ) : null}
          <Button
            variant="primary"
            block
            loading={busy}
            disabled={blocked}
            icon={<Crosshair aria-hidden className="size-4" />}
            onClick={() => {
              go(ladderBody(symbol, l), { action: "ladder", type: l.type, from: l.from, to: l.to });
            }}
          >
            Preview ladder
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <Segmented<"ALL" | "BUY" | "SELL">
            label="Which orders"
            value={cancelSide}
            onChange={setCancelSide}
            options={[
              { value: "ALL", label: "All" },
              { value: "BUY", label: "Buys" },
              { value: "SELL", label: "Sells" },
            ]}
          />
          {batches === null ? (
            <div className="skeleton h-14" />
          ) : mine.length === 0 ? (
            <EmptyState
              title="No batches with pending orders"
              body={`Cancelling will take every pending ${symbol} order that matches.`}
            />
          ) : (
            <fieldset className="flex flex-col gap-2">
              <legend className="eyebrow mb-1">Batch</legend>
              <BatchChoice
                title="Every pending order"
                meta={`all ${symbol}`}
                selected={picked === null}
                onPick={() => {
                  setBatch(null);
                }}
              />
              {mine.map((b) => (
                <BatchChoice
                  key={b.batchSeq}
                  title={`Batch #${String(b.batchSeq)}`}
                  meta={`${String(b.orders.count)} pending · ${String(b.orders.lots)} lots · ${String(b.positions.count)} open (${money(b.positions.profit)})`}
                  selected={picked === b.batchSeq}
                  onPick={() => {
                    setBatch(b.batchSeq);
                  }}
                />
              ))}
            </fieldset>
          )}
          <p className="text-xs text-muted">
            Open positions are never touched here. Only pending orders are cancelled.
          </p>
          <Button
            variant="danger"
            block
            loading={busy}
            disabled={blocked}
            onClick={() => {
              go(cancelBody(symbol, cancelSide, picked), { action: "cancel" });
            }}
          >
            Preview cancel
          </Button>
        </div>
      )}
    </div>
  );
}

function BatchChoice({
  title,
  meta,
  selected,
  onPick,
}: {
  readonly title: string;
  readonly meta: string;
  readonly selected: boolean;
  readonly onPick: () => void;
}) {
  return (
    <label
      className={cx(
        "flex min-h-tap cursor-pointer items-center gap-3 rounded-md border px-3 py-2",
        selected ? "border-accent bg-accent/8" : "border-line",
      )}
    >
      <input
        type="radio"
        name="batch"
        checked={selected}
        onChange={onPick}
        className="size-4 accent-[var(--color-accent)]"
      />
      <span className="flex min-w-0 flex-col">
        <span className="text-sm text-text">{title}</span>
        <span className="num truncate text-xs text-muted">{meta}</span>
      </span>
    </label>
  );
}
