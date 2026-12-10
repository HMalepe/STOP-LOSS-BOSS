/** R9.11: a market fill far from the quote stops the rest of the batch; the fill itself stays reported as it happened. */
import { describe, expect, it } from "vitest";
import { MockBroker } from "@/broker/MockBroker";
import { execute } from "@/execution/executor";
import { CreditLimiter } from "@/execution/rateLimiter";
import { VirtualScheduler } from "@/execution/scheduler";
import { resultsOf, type ExecEvent, type ExecItem } from "@/execution/types";
import type { SymbolSpec } from "@/domain/types";

const SPEC: SymbolSpec = {
  symbol: "EURUSD",
  digits: 5,
  point: 0.00001,
  tickSize: 0.00001,
  stopsLevel: 10,
  freezeLevel: 0,
  volumeMin: 0.01,
  volumeMax: 50,
  volumeStep: 0.01,
};
const items = (n: number, expected: number, maxPoints = 50): ExecItem[] =>
  Array.from({ length: n }, (_, i) => ({
    op: "market" as const,
    req: {
      symbol: "EURUSD",
      side: "BUY" as const,
      volume: 0.1,
      sl: 1.0845,
      tp: null,
      magic: 1,
      comment: "OD:t",
      clientId: `c${String(i)}`,
    },
    drift: { expected, point: SPEC.point, maxPoints },
  }));

async function run(list: ExecItem[]) {
  const s = new VirtualScheduler(1_763_769_600_000);
  const broker = new MockBroker({
    clock: s,
    sleep: (ms) => s.sleep(ms),
    symbols: [{ spec: SPEC, bid: 1.086, ask: 1.0861, tickValue: 1, contractSize: 100_000 }],
    rateLimit: null,
    latency: { p50: 50, p99: 100 },
    seed: 5,
  });
  const limiter = new CreditLimiter({ capacity: 5000, windowMs: 10_000, maxInFlight: 8, scheduler: s });
  const events: ExecEvent[] = [];
  await s.run(
    (async () => {
      for await (const e of execute(list, {
        broker,
        limiter,
        scheduler: s,
        concurrency: 1,
        random: () => 0.5,
      })) {
        events.push(e);
      }
    })(),
  );
  const complete = events.find((e) => e.type === "complete");
  return {
    results: resultsOf(events),
    summary: complete?.type === "complete" ? complete.summary : undefined,
  };
}

describe("R9.11 fill-drift breaker", () => {
  it("fills at the quote: nothing trips, drift is reported as 0", async () => {
    const { results, summary } = await run(items(3, 1.0861));
    expect(results.map((r) => r.outcome)).toEqual(["done", "done", "done"]);
    expect(results.every((r) => r.driftPoints === 0)).toBe(true);
    expect(summary?.haltedBy).toBeUndefined();
  });

  it("the first fill lands 100 points away (limit 50): it stays 'done' with the distance said, the rest is not sent", async () => {
    const { results, summary } = await run(items(5, 1.0851)); // fill 1.0861 vs expected 1.0851
    expect(results[0]).toMatchObject({ outcome: "done", driftPoints: 100, driftExceeded: true });
    expect(results[0]?.message).toMatch(/filled 100 points from the quoted price \(limit 50\)/);
    for (const r of results.slice(1)) {
      expect(r.outcome).toBe("skipped");
      expect(r.message).toBe(
        "not sent: the batch stopped because fills were landing too far from the quoted price",
      );
    }
    expect(summary).toMatchObject({ haltedBy: "FILL_DRIFT", done: 1, skipped: 4 });
  });

  it("exactly at the limit is fine (the limit is 'more than')", async () => {
    const { summary, results } = await run(items(2, 1.0856, 50)); // 50 points
    expect(results.every((r) => r.outcome === "done")).toBe(true);
    expect(summary?.haltedBy).toBeUndefined();
  });
});
