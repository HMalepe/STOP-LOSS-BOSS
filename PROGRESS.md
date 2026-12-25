# PROGRESS

> The single source of truth for where the build is. Claude updates this at every checkpoint. Keep it short and current.

## Now
- Phase: 08 (Order Desk: bulk entries, ladders, presets) 🟨, M1 to M8 done, board review run, first must-fixes landed. Phase 07 ✅
- Current milestone: Phase 08 closed on mock. Next: connect the Exness demo (docs/13-DEMO-CONNECT.md), then Phase 10 hardening (docs/handoffs/2026-12-10-phase08.md)
- Blockers: **Q2** (Exness demo connected to MetaApi) for the live [T] tests in Phase 03. MockBroker and adapter code can start without it

## Phases
| # | Phase | Status | Notes |
|---|---|---|---|
| 00 | Kickoff and board review | ✅ | Spec reviewed, MetaApi facts verified, ADR-0004 to 0007. Owner delegated Q1, Q3 to Q5 to Claude |
| 01 | Foundation | ✅ | 81 tests, clean clone passes `pnpm verify`, E2E on 390×844, CI workflow |
| 02 | Domain core | ✅ | 294 tests, domain 100% lines / 99% branches, fuzzed. Safety review: 1 critical + 1 high found and fixed |
| 03 | Broker adapter | ✅ | 460 tests. SDK contract verified from the package. Board review (architect, trading systems, SRE): 1 critical, 8 high/must-fix fixed. Live demo contract run pending Q2 |
| 04 | Execution engine | ✅ | 554 tests + `pnpm load` (1,000 close-now 22 s, 0 duplicates). Board review (safety, SRE, QA): all critical/high fixed |
| 05 | Auth and security | ✅ | 722 tests + 5 e2e. Owner/TOTP/recovery, sessions, HMAC audit chain, kill switch, live gate, CSP. Security review: 3 high, 4 medium, 5 low, all fixed with attack-reproducing regression tests. Deps audit 70 → 3 |
| 06 | API routes | ✅ | M1 ✅ state + positions · M2 ✅ plans · M3 ✅ execute + SSE · M4 ✅ close-now, retry, history · M5 ✅ contract + OpenAPI. Reviews: 3 high + 4 QA must-fix + 6 medium fixed. 819 tests |
| 07 | UI | ✅ | "The Observatory" design system (docs/12), controls, sign-in, live desk, History, Settings/kill switch, palette, PWA + offline. 13 e2e + screenshot set (docs/screens/phone). Design review: real issues fixed, 2 were screenshot-timing artifacts |
| 08 | Order Desk (bulk orders, presets, ladders) | 🟨 | M1 ✅ §9 rules, reviewed by trading-systems (8 must-fix folded in) · M2 ✅ domain: bulk market entries, risk, margin, spread guard · M3 ✅ ladders · M4 ✅ entries on the server (plans, execute, R5.3b stop check, R9.10), presets CRUD + fire (R9.6) · M5 ✅ batch management: cancel-pending plans, `batch` filter, GET /api/batches, close-now re-sweep (R4.3) · M6 ✅ Orders tab (Market · Ladder · Cancel) with the risk/margin/spread confirm sheet, explicit No-stop switch, E2E · M7 ✅ Quick fire: pinned preset buttons + BUY/SELL toggle, save-from-Market-form, fires through the normal confirm sheet, E2E · M8 ✅ `pnpm load`: 100 market entries on MockBroker, clean 1.2 s / with faults 4.4 s, 0 duplicates, 0 naked (docs/09) · Board review (7 reviewers) ✅ run; fixed so far: stop check never calls an absent ticket verified (R5.3b), plan hash covers batch + expiry, kill switch re-checked right before the first order, past/empty pending expiry refused, preset fire 422 not 500, confirm button says Buy/Sell. Then: fresh TOTP for real-broker entries, sampler fed from state, execute-time risk re-check, close survives resync, magic-aware reconcile, 2-read sweep, tick-snapped points, repeated-reject halt, Batches card + preset edit on the desk, R9.12 expiry validation, R9.11 fill-drift breaker + explicit filling modes. Still open: real-demo verification, Phase 10 items in the handoff. 1045 tests, coverage domain 97.0 / execution 96.5 branches |
| HA-2 | HA Reversal engine: Heiken Ashi (docs/14) | ✅ | `src/strategy/`, paper-only by lint. Fixed-point HA (D-HA-1), golden + exact-reference + snapshot/symmetry/no-lookahead properties, 100% coverage. Owner wants it to trade later: V1 paper → exits learned from MFE/MAE → V2 via Order Desk plans. Phases 0–1 wait on MetaApi deploy |
| HA-3 | HA Reversal engine: setup tracker, Engines A/B (docs/14) | ✅ | `src/strategy/setupTracker.ts`. Pure step + replay, JSON checkpoint, deduplicated events. U1 built both ways as versioned configs; literal config: restart beats HA on the same candle (D-HA-3, owner). U2 to U6 are provisional picks in src/strategy/README.md. No DB persistence (needs Phase 1) and not run on real XAUUSDm candles yet |
| HA-4 | HA Reversal engine: replay on real candles (docs/14 §8, §9) | 🟨 | `pnpm ha:replay <MT5 export>`, `src/strategy/paper.ts`. Jan 2025 to Dec 2026: no edge for either restart rule ([report](docs/experiments/2026-12-25-ha-replay-xauusdm-m1-full.md)), same as the first three-month run. MetaApi on hold |
| HA-5 | HA rules on M5/M15 and rule search (docs/14 §9) | 🟨 | `pnpm ha:research <m1.csv> [--final]`. 1,152 versions, none held up; one lead (M15 pullback, opposite side) waits on candles from before 2025 ([results](docs/experiments/2026-12-25-ha-m5-m15-results.md)) |
| EDGE-1 | Other gold strategy types | 🟨 | `pnpm edge:search <m1.csv> [--final]`. 360 versions of 7 types, none held up. Three trend-following leads wait on candles from before 2025, versions fixed ([results](docs/experiments/2026-12-25-gold-edge-results.md)) |
| 08b | Cross-account pair (sell on A, buy on B) | ⬜ | [ADR-0011](docs/adr/0011-cross-account-pair.md). Needs two demos + Exness terms check |
| 09 | Realtime and performance | ⬜ | Streaming connection lands in Phase 03 instead (ADR-0007) |
| 10 | Hardening and go-live | ⬜ | |

Legend: ⬜ not started · 🟨 in progress · ✅ done · ⛔ blocked

## Decisions log (one line each; link the ADR)
- 2026-12-14 (owner): HA Reversal engine lives in this repo under src/strategy; V1 paper-only (lint-enforced), V2 trades through Order Desk plans once paper results justify exits
- 2026-11-23 (owner): UI uses the ORBIT pack's visual direction ("The Observatory", docs/12) but keeps live trading and stays phone-first; the pack's paper-only rules don't apply. Built in stages: identity + shell first
- 2026-11-23 (owner): Cross-account pair, same size, no stops: concurrent legs, failed leg → auto-close the filled one, survivor prompt, per-account gates ([ADR-0011](docs/adr/0011-cross-account-pair.md))
- 2026-11-23: Close-now ignores the kill switch (R4.2) and LIVE_NOT_ENABLED (risk-reducing) but refuses ACCOUNT_MODE_MISMATCH; typed confirm "CLOSE". Retry-failed = new plan of `failed` items only (never `unknown`), through the normal execute path
- 2026-11-23: Execute idempotency lives in the DB (plan status flip + executions insert, one tx). Drift guard: any invalid/frozen modify → PRICE_MOVED whole plan; R7.1 mismatches skipped up front and reported in the 202
- 2026-11-23: Plans store summary + exact items + items hash (0003); preview refuses a quote older than 3 s (PRICE_STALE, R7.2); market/ladder/cancel → 400 until Phase 08
- 2026-11-23: Broker factory fails closed: account type must match TRADING_MODE before first use; mock mode gets a seeded demo book
- 2026-11-23: Throttling is reserve-then-verify under an advisory lock; per network (IPv4 / IPv6 /64) + per account on the second factor only (never account-wide on the password)
- 2026-11-23: Client IP only from TRUSTED_IP_HEADER (required in demo/live); audit chain HMAC-keyed by an app-held key; owner rotation is in place
- 2026-11-23: Nested db.tx joins the outer transaction, so every change commits with its audit row
- 2026-11-21: Close-at defaults to raw X and states bid/ask timing in the preview ([ADR-0004](docs/adr/0004-close-at-bid-ask-asymmetry.md))
- 2026-11-21: Batches identified by magic number, comment is a label only ([ADR-0005](docs/adr/0005-batch-identity-magic.md))
- 2026-11-21: Reads come from streamed state during batches, to keep credits for trades ([ADR-0007](docs/adr/0007-streaming-reads-single-service.md))
- 2026-11-21: R5.3 rewritten: entry stops validated against the closing side (buy → bid, sell → ask)
- 2026-11-21: Entry timeouts reconcile before retry, never blind-retry (R6.5)
- 2026-11-21: Spec-load failure refuses the plan, no d = 0 fallback (R0.1)
- 2026-11-21 (owner delegated): Q1 raw X in v1, spreadAligned opt-in v1.1 (ADR-0004)
- 2026-11-21 (owner delegated): Q3 release slices accepted (ADR-0006)
- 2026-11-21 (owner delegated): Q4 caps 100 orders / 5 lots / 2% risk per action; adaptive spread guard ON (3× rolling median, R9.4b)
- 2026-11-21 (owner delegated): Q5 one always-on Node service on Railway/Fly holding the stream (ADR-0007)
- 2026-11-21: TypeScript pinned to 6.0.x: typescript-eslint 8.73 supports < 6.1, so TS 7 waits
- 2026-11-21: Stack versions: Next 16.4, React 19.3, ESLint 10, Vitest 5, Zod 4.6, Pino 10, Tailwind 4.3, Playwright 1.63 (matches the preinstalled browser)
- 2026-11-21: Architecture boundaries are lint rules with their own tests (eslint/boundaries.ts)
- 2026-11-21: Logger scrubs actual secret values, not just secret key names
- 2026-11-21: Bad env exits the process with code 1 at boot (Next would otherwise serve 500s forever)
- 2026-11-21: All rule maths in integer points; lint rule bans comparing Price values outside price.ts
- 2026-11-21: Freeze level checked on existing AND new levels (MQL5 docs ambiguous): R2.9 frozen = skip, not error
- 2026-11-21: Close-now never blocked by spec/quote/bad data/duplicates (R4.7, R0.3, R0.5): it closes by ticket
- 2026-11-21: Levels ≤ 0 points are plan errors (R0.4): 0 is "remove" on the MT5 wire
- 2026-11-21: Helper rounding never gives less than asked (R8.4); lock never locks a loss (R8.6)
- 2026-11-22: Broker wire policy: always send both levels, 0 = none; own timeouts; SDK never retries trades ([ADR-0008](docs/adr/0008-broker-wire-policy.md))
- 2026-11-22: Entry reconciliation protocol: wait on `settled`, reconcile by clientId incl. in-flight, else "check manually", never blind retry ([ADR-0009](docs/adr/0009-entry-reconciliation.md))
- 2026-11-22: Close-now never gives up early: book check after any failed close; transient refusals retryable for close (R6.6)
- 2026-11-22: Position profit = open part net of swap + commission, rounded to cents (my earlier reading of the SDK was wrong; fixed)
- 2026-11-22: R7.1 drift guard re-reads untouched levels; R7.2 quote age limit
- 2026-11-22: MetaApi connection: per-attempt timeout, overall deadline, jittered backoff, fail-fast on auth errors, watchdog reconnect
- 2026-11-22: Limiter is a sliding window (a token bucket allows 2× in a window), two lanes: close-now is urgent
- 2026-11-22: Close-now aborts other running executions on start
- 2026-11-22: Settle waits run off the workers; timed-out requests keep their in-flight slot; close/cancel never wait on settled
- 2026-11-22: R7.1: modify items carry `before`; either level changed → skipped
- 2026-11-22: Event stream: sequence numbers for resume, bounded subscriber buffers, history released after 1 h
- 2026-11-21: Deferred: R1.1 batch filter → Phase 08 with R9.1; stale-quote check → drift guard §7 (Phase 04/06)

## Carry-overs to Phase 08 (from the §9 rules review, 2026-11-25)
- ~~R4.3 re-sweep~~ done (M5): after the first close, ≤3 sweeps re-read the book; result in `executions.summary.sweep {passes, remaining, clean}` plus a `close_now.sweep` audit row. The UI (M6) must show "done" only when `clean`.
- **R5.3b** stop verification after every entry (repair SL or close the position), **R9.10** systemic-failure abort, **R9.11** fill-drift breaker, **R9.12** pending expiry: executor work in M2/M3/M6.
- **[T] on demo before live:** magic > 2^32 round-trips; comment + clientId come back; account default magic is 0; market order with SL/TP is atomic; calculateMargin vs real margin change and its credit cost; cancel-while-frozen; Exness count limits.
- Add retcodes 10013/10015/10017/10018/10019/10026/10027/10030/10033/10034/10040/10046 to src/broker/retcodes.ts after re-verifying on the MT5 page.
- `Quote` needs `lossTickValue` (price feed) and the adapter must subscribe to market data per symbol.

## Carry-overs to Phase 06 (from the Phase 03, 04 and 05 reviews)
- ~~Wire the gates~~ done on execute (M3); close-now in M4.
- **Restart recovery** still open: items are persisted as they finish, not before send ("sending"); needs an executor hook.
- Re-auth for caps changes (settings route).
- **Persistence and restart recovery**: execution row + per-item intent ("sending") before each send, result after; on boot mark running
  executions interrupted, items still "sending" → unknown, entries reconciled by clientId. DB unique constraint on executions.plan_id.
- **Graceful shutdown**: stop accepting work, abort all, drain in-flight and settling (~15 s), close the broker, flush audit.
- **Drift guard at execute** (R7.1 with `before`, R7.2 quote age, §7) on the execute route; items loaded from the stored plan only.
- **Circuit breaker**: after K consecutive NOT_CONNECTED/timeouts, probe health, fail the rest fast ("broker unavailable").
- **Observability**: typed event hook for limiter waits, pauses, settles, reconcile polls, revalidate, abort; item wall time; metrics + alerts
  (any unknown > 0, long executions, error rate, breaker open). SDK logger at info+.
- **createBroker() factory** failing closed: account tradeMode must match TRADING_MODE.
- Lenient close-now parse (one bad row must not block the panic button); health routes; history lookup by clientId (Phase 09).
- ADR-0010 one-request panic close: verify on demo first.

## Open questions for the owner
- **Q3** Require a fresh authenticator code before each EXECUTE in live mode? Safer against a stolen unlocked phone; costs one code per live batch. Close-now stays exempt either way.
- **Q2** (needed by Phase 03) Is your Exness demo **hedging**, which symbol(s) do you scalp, and is it connected to MetaApi yet? R0.2 detects netting at runtime anyway.

## Unverified facts (must be tested on Exness demo via MetaApi, Phase 3)
- ~~POSITION_MODIFY behaviour when one level is omitted~~ no longer matters: we always send both levels (ADR-0008)
- MetaApi accepts and returns `magic` and `clientId` on orders/positions: **types say yes**; the contract suite checks both on demo
- Sending 0 for a level removes it on MetaApi (ADR-0008 rests on it): contract suite checks it on demo
- Real codes for close-twice and cancel-twice (mock assumes 10036 / 10035): contract suite records them
- ~~Field name for account margin mode~~ `accountInformation.marginMode` (verified in SDK types)
- ~~Tick value / margin calc field names~~ `price.profitTickValue/lossTickValue`, `position.currentTickValue`, `calculateMargin()` (verified)
- Real trade latency (streaming vs REST), max in-flight trades, Exness stops/freeze levels, max open positions
- Whether MetaApi deduplicates on `clientId` (would make R6.5 simpler)
- Does MT5 re-check the preserved (unchanged) level against stopsLevel on TRADE_ACTION_SLTP? (R2.11: warn now, skip if yes)
- Freeze level: existing levels, new levels, or both? (R2.9 assumes both)
