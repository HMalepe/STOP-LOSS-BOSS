/**
 * What the executor runs and what it reports (docs/04-API-SPEC SSE events).
 * Non-negotiable 6: partial failure is normal. Every item ends as done / failed / unknown / skipped, never "assumed done".
 */
import type { MarketOrderReq, PendingOrderReq } from "@/broker/BrokerProvider";
import type { BrokerOp } from "@/broker/retcodes";
import type { PlanItem } from "@/domain/types";

/** R9.11: where the fill was expected, and how far from it (in points) is too far. */
export interface FillDriftGuard {
  readonly expected: number;
  readonly point: number;
  readonly maxPoints: number;
}

/** Plan items (modify/close/cancel) plus entries (Order Desk, Phase 08). */
export type ExecItem =
  | PlanItem
  | { readonly op: "market"; readonly req: MarketOrderReq; readonly drift?: FillDriftGuard }
  | { readonly op: "pending"; readonly req: PendingOrderReq };

/**
 * done    - the broker confirmed it (or it's already in the wanted state)
 * failed  - definitely not done; reason in `message`
 * unknown - may or may not have happened (ADR-0009): check manually, never retried automatically
 * skipped - never sent (aborted, or re-validation said it no longer applies)
 */
export type Outcome = "done" | "failed" | "unknown" | "skipped";

export interface ItemResult {
  readonly index: number;
  readonly op: BrokerOp;
  /** positionId, orderId, or clientId for entries. */
  readonly targetId: string;
  readonly outcome: Outcome;
  /** Last broker code (null if nothing was sent). */
  readonly code: number | null;
  readonly stringCode: string;
  readonly message: string;
  readonly attempts: number;
  /** Total time spent in broker calls for this item. */
  readonly latencyMs: number;
  readonly positionId?: string;
  readonly orderId?: string;
  /** R6.7: an entry that filled only partly, and how much did fill (when it could be read). */
  readonly partial?: boolean;
  readonly filledVolume?: number;
  /** R9.11: how far (points) the market fill landed from the expected price, when it could be read. */
  readonly driftPoints?: number;
  /** R9.11: that distance was over the limit: the rest of the batch is halted. */
  readonly driftExceeded?: boolean;
}

export interface Progress {
  readonly total: number;
  readonly finished: number;
  readonly done: number;
  readonly failed: number;
  readonly unknown: number;
  readonly skipped: number;
}

export interface Summary extends Progress {
  readonly startedAt: number;
  readonly finishedAt: number;
  readonly retries: number;
  readonly aborted: boolean;
  /** R9.10: set when a systemic refusal (no money, trading disabled, order limits…) stopped the rest of the batch. */
  readonly haltedBy?: string;
}

export type ExecEvent =
  | { readonly type: "item"; readonly item: ItemResult; readonly progress: Progress }
  /** Item results are in the item events (not repeated here: halves memory per execution). */
  | { readonly type: "complete"; readonly summary: Summary };

/** All item results from a list of events, in plan order. */
export function resultsOf(events: readonly ExecEvent[]): ItemResult[] {
  return events.flatMap((e) => (e.type === "item" ? [e.item] : [])).sort((a, b) => a.index - b.index);
}

export function targetOf(item: ExecItem): string {
  switch (item.op) {
    case "modify":
    case "close":
      return item.positionId;
    case "cancel":
      return item.orderId;
    case "market":
    case "pending":
      return item.req.clientId;
  }
}
