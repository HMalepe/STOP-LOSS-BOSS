/**
 * Typed fetch wrappers for the desk (docs/04, docs/openapi.json). src/ui can't import server code, so the shapes are
 * mirrored here; the contract tests on the server keep them honest.
 */
export interface Quote {
  readonly bid: number;
  readonly ask: number;
  readonly time: number;
}
export interface Spec {
  readonly digits: number;
  readonly point: number;
}
export interface SideSummary {
  readonly count: number;
  readonly lots: number;
  readonly profit: number;
}
export interface StateView {
  readonly mode: "mock" | "demo" | "live";
  readonly killSwitch: { readonly halted: boolean; readonly byEnv: boolean; readonly byDb: boolean };
  readonly account: {
    readonly currency: string;
    readonly equity: number;
    readonly marginLevel: number | null;
  };
  readonly symbols: readonly {
    readonly symbol: string;
    readonly buy: SideSummary;
    readonly sell: SideSummary;
    readonly orders: number;
  }[];
  readonly focus?: { readonly symbol: string; readonly quote: Quote; readonly spec: Spec };
}
export interface Position {
  readonly id: string;
  readonly symbol: string;
  readonly side: "BUY" | "SELL";
  readonly volume: number;
  readonly openPrice: number;
  readonly sl: number | null;
  readonly tp: number | null;
  readonly profit: number;
}
/** Market batches and ladders (R9): what the confirm sheet must show before anything is sent. */
export interface EntrySummary {
  readonly kind: "market" | "ladder";
  readonly side: "BUY" | "SELL";
  readonly totalLots: number;
  readonly risk: {
    readonly total: number | null;
    readonly unlimited: boolean;
    readonly pctOfEquity: number | null;
  };
  readonly margin: { readonly required: number; readonly freeMargin: number };
  readonly spread: { readonly nowPoints: number; readonly normalPoints: number | null };
  readonly expiry?: { readonly type: "DAY" | "GTC" | "SPECIFIED"; readonly time?: string };
  readonly requestedLevels?: number;
  readonly duplicatesRemoved?: number;
  readonly batchSeq?: number;
}
/** A saved recipe (R9.6). Offsets, never stale prices; `absolute` flags a recipe holding a typed price. */
export interface PresetRow {
  readonly id: string;
  readonly name: string;
  readonly pinned: boolean;
  readonly sort: number;
  readonly absolute: boolean;
  readonly recipe:
    | {
        readonly kind: "market";
        readonly symbol: string;
        readonly side: "BUY" | "SELL";
        readonly count: number;
        readonly volume: number;
      }
    | { readonly kind: "ladder"; readonly symbol: string; readonly type: string };
}
export interface BatchRow {
  readonly batchSeq: number;
  readonly magic: number;
  readonly symbols: readonly string[];
  readonly positions: {
    readonly count: number;
    readonly buys: number;
    readonly sells: number;
    readonly lots: number;
    readonly profit: number;
    readonly withoutStop: number;
  };
  readonly orders: {
    readonly count: number;
    readonly buys: number;
    readonly sells: number;
    readonly lots: number;
  };
}
export interface PlanSummary {
  readonly id: string;
  readonly action: "levels" | "closeAt" | "close" | "breakeven" | "lock" | "cancel" | "market" | "ladder";
  readonly entry?: EntrySummary;
  readonly symbol: string;
  readonly expiresAt: string;
  readonly count: number;
  readonly skipped: readonly { readonly id: string; readonly reason: string }[];
  readonly breakdown: {
    readonly buys: number;
    readonly sells: number;
    readonly asSL?: number;
    readonly asTP?: number;
    readonly cancels?: number;
    readonly totalLots?: number;
    readonly prices?: readonly number[];
  };
  readonly warnings: readonly string[];
}
export interface ApiError {
  readonly status: number;
  readonly code: string;
  readonly message: string;
  readonly details?: unknown;
}
export interface KillSwitch {
  readonly halted: boolean;
  readonly byEnv: boolean;
  readonly byDb: boolean;
}
export interface HistoryRow {
  readonly executionId: string;
  readonly planId: string;
  readonly action: string;
  readonly symbol: string;
  readonly status: string;
  readonly startedAt: string;
  readonly finishedAt: string | null;
  readonly summary: {
    readonly total?: number;
    readonly done?: number;
    readonly failed?: number;
    readonly unknown?: number;
    readonly skipped?: number;
    readonly aborted?: boolean;
    readonly outcome?: string;
  } | null;
}
export type Result<T> = { readonly ok: true; readonly data: T } | ({ readonly ok: false } & ApiError);

async function call<T>(path: string, init?: RequestInit): Promise<Result<T>> {
  try {
    const res = await fetch(path, { credentials: "same-origin", cache: "no-store", ...init });
    const body = (await res.json().catch(() => null)) as unknown;
    if (res.ok) return { ok: true, data: body as T };
    const e = (body as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
    return {
      ok: false,
      status: res.status,
      code: e?.code ?? "INTERNAL",
      message: e?.message ?? "Something went wrong. Nothing was sent.",
      ...(e?.details === undefined ? {} : { details: e.details }),
    };
  } catch {
    return { ok: false, status: 0, code: "OFFLINE", message: "Can't reach the server. Nothing was sent." };
  }
}

const post = <T>(path: string, body: unknown) =>
  call<T>(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

export const api = {
  history: (cursor?: string) =>
    call<{ items: HistoryRow[]; nextCursor: string | null }>(
      cursor === undefined ? "/api/history" : `/api/history?cursor=${encodeURIComponent(cursor)}`,
    ),
  killSwitch: () => call<KillSwitch>("/api/admin/kill-switch"),
  setKillSwitch: (halted: boolean) => post<KillSwitch>("/api/admin/kill-switch", { halted }),
  reauth: (code: string) => post<{ ok: true }>("/api/auth/reauth", { code }),
  logout: () => post<null>("/api/auth/logout", {}),
  revokeAll: () => post<{ revoked: number }>("/api/auth/sessions/revoke-all", {}),
  state: (symbol: string) => call<StateView>(`/api/state?symbol=${encodeURIComponent(symbol)}`),
  positions: (symbol: string) =>
    call<{ items: Position[]; total: number; nextCursor: string | null }>(
      `/api/positions?symbol=${encodeURIComponent(symbol)}`,
    ),
  preview: (body: unknown) => post<PlanSummary>("/api/plans", body),
  execute: (planId: string) =>
    post<{ executionId: string; count: number; skipped: PlanSummary["skipped"] }>(
      `/api/plans/${planId}/execute`,
      {},
    ),
  presets: () => call<{ items: PresetRow[] }>("/api/presets"),
  savePreset: (body: unknown) => post<PresetRow>("/api/presets", body),
  firePreset: (id: string, side?: "BUY" | "SELL") =>
    post<PlanSummary>(`/api/presets/${id}/fire`, side === undefined ? {} : { side }),
  batches: () => call<{ items: BatchRow[] }>("/api/batches"),
  retryFailed: (executionId: string) => post<PlanSummary>(`/api/executions/${executionId}/retry-failed`, {}),
  updatePreset: (id: string, body: { pinned?: boolean }) =>
    call<PresetRow>(`/api/presets/${id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  deletePreset: (id: string) => call<{ deleted: true }>(`/api/presets/${id}`, { method: "DELETE" }),
  closeNow: (symbol: string, batch?: number) =>
    post<{ executionId: string }>("/api/close-now", {
      filter: batch === undefined ? { symbol, side: "ALL" } : { symbol, side: "ALL", batch },
      cancelPending: true,
      confirm: "CLOSE",
    }),
};
