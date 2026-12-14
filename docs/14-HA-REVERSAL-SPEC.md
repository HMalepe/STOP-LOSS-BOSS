# HA Reversal Engine V1
## Engineering Build Specification and Governance Appendix

**Version:** 1.0.0 | **Date:** 14 December 2026 | **Instrument:** XAUUSDm | **Timeframe:** M1  
**Market data:** MetaApi | **Database:** PostgreSQL | **Execution:** PAPER ONLY

> **Absolute boundary:** V1 is an analytical and paper-trading platform. It must not place, modify or manage real broker orders. Do not integrate broker order-placement APIs or grant order permissions.

## How to use this specification
This is the authoritative V1 build baseline. Coding agents must implement confirmed requirements without silently changing strategy semantics. Distinguish confirmed requirements, implementation choices, deferred governance and unresolved provider-specific details. Verify MetaApi API details and broker symbol metadata against the actual account and current API contract. Never invent them.

### Non-negotiable invariants
1. PostgreSQL is the database. Supabase may be a hosting/deployment option, not a different database choice.
2. MetaApi is the primary and authoritative market-data source.
3. Standard OHLC is canonical. HA is calculated internally.
4. Only completed candles may confirm signals.
5. Missing candles are reconciled from MetaApi, never fabricated.
6. Processing is chronological, deterministic, idempotent and replayable.
7. Engine A/B share data, pattern definitions, evaluation periods, pricing assumptions and horizons. The HA filter is the intended difference.
8. Setup invalidation is distinct from completion of a paper observation.
9. Every signal, setup, paper record and experiment is traceable to exact data, engine and configuration versions.
10. AI agents cannot silently change strategy, weaken tests, bypass approval gates or introduce live trading.

# PART 1. V1 BUILD SPEC

## 1. Product definition and scope
HA Reversal Engine V1 analyses XAUUSDm on M1. It detects four consecutive same-colour standard candles, observes a subsequent opposite-colour standard candle, and evaluates confirmation. Engine A is the standard-candle baseline. Engine B adds one completed opposite-colour internally calculated Heiken Ashi candle as a confirmation filter.

V1 includes MetaApi streaming, historical REST retrieval and polling/reconciliation; canonical candle storage; internal HA; deterministic Engine A/B state machines; event history; Telegram alerts; theoretical paper simulation; historical backtesting; walk-forward evaluation; dashboards; monitoring; containerised deployment; backups and restore procedures.

Explicitly excluded: live broker execution, real position management, inferred TP/SL, unapproved multi-instrument or multi-timeframe expansion, ML-based signal decisions and unapproved strategy optimisation.

## 2. Exact strategy rules

### 2.1 Standard candle direction
- Bullish: `close > open`.
- Bearish: `close < open`.
- Doji: `close == open`; neutral, never directional.
- Use broker instrument metadata for price precision. Do not assume digits, tick size or contract size.

### 2.2 Displacement
- A displacement is **four consecutive completed standard M1 candles of the same colour**.
- Four bullish candles form bullish displacement; four bearish candles form bearish displacement.
- An opposite-colour candle breaks/resets the consecutive count.
- A standard doji during displacement resets the count.
- Bullish displacement extreme is the highest high; bearish displacement extreme is the lowest low.
- After qualifying displacement, continue watching for an opposite-colour standard candle.
- No body-size, wick-size, ATR, volume or minimum-range filter exists in V1.

### 2.3 Reversal observation
- A reversal is a completed standard candle of the opposite colour to the displacement.
- Observe developing candles, but register reversal only after candle closure is confirmed.
- Reversal candle may be any size.
- Another opposing standard candle before HA confirmation restarts the attempt; record restart and require a fresh four-candle displacement before a new attempt in that direction.
- Doji is not a reversal and resets an incomplete displacement count.

### 2.4 Heiken Ashi
For candle `t`:
```text
HA_Close[t] = (O[t] + H[t] + L[t] + C[t]) / 4
HA_Open[t]  = (HA_Open[t-1] + HA_Close[t-1]) / 2
HA_High[t]  = max(H[t], HA_Open[t], HA_Close[t])
HA_Low[t]   = min(L[t], HA_Open[t], HA_Close[t])
```
Seed:
```text
HA_Open[first] = (Standard_Open[first] + Standard_Close[first]) / 2
HA_Close[first] = (O + H + L + C) / 4
HA_High[first] = max(H, HA_Open[first], HA_Close[first])
HA_Low[first] = min(L, HA_Open[first], HA_Close[first])
```
Direction is bullish when HA close > HA open, bearish when lower, neutral when equal. Colour only; no wick/body filter.

### 2.5 Engine B confirmation
After reversal observation, wait for **one completed HA candle opposite in colour to the original displacement**. Bullish displacement requires bearish HA; bearish displacement requires bullish HA. HA neutral/doji is ignored: it neither confirms, invalidates nor restarts. Confirmation may occur after any number of M1 candles provided setup has not been invalidated/restarted. A standard reversal candle while HA disagrees does not create early confirmation.

### 2.6 Pending and confirmed invalidation
Before confirmation, a completed standard candle close beyond the original displacement extreme invalidates the setup. Intrabar movement does not. A further opposing standard candle before HA confirmation restarts the attempt and requires fresh displacement. HA colour change alone does not invalidate a pending setup.

After confirmation, a completed opposite-colour **standard candle** invalidates the setup. HA colour change alone is insufficient. Archive the setup with full event history. Require fresh four-candle displacement before another setup in that direction.

### 2.7 Multiple setups and lifecycle
Multiple independent setups may coexist, each with its own ID, state and event history. Pending expiry is unlimited until reset/invalidation.

```text
IDLE -> DISPLACEMENT_QUALIFIED -> REVERSAL_OBSERVED -> AWAITING_HA
AWAITING_HA -> CONFIRMED -> INVALIDATED/ARCHIVED
AWAITING_HA -> RESTARTED (fresh displacement required)
AWAITING_HA -> INVALIDATED (fresh displacement required)
```
Persist every transition as an immutable event. Materialised current state must be rebuildable by replay.

A confirmed signal is a directional analytical setup for observation, not an execution instruction. No TP, SL or guaranteed outcome is implied.

## 3. Engine A versus Engine B
**Engine A:** same standard-candle displacement and reversal definitions; baseline signal occurs on completed reversal observation, subject to setup rules.  
**Engine B:** identical definitions, then waits for one completed opposite-colour HA candle.

Paired comparisons use identical canonical candles, metadata, periods, pattern definitions, spread/pricing assumptions, observation horizons and metrics. The HA filter is the intended difference. Document timing consequences rather than hiding them. Version engine code and configuration separately. Never overwrite historical experiment results.

## 4. Architecture

### 4.1 Components
1. **MetaApi adapter:** streaming, historical REST, polling/reconciliation, instrument/session metadata; market-data permissions only.
2. **Ingestion/normalisation:** canonical candle contract, immutable raw evidence, validation, quarantine, deduplication.
3. **Candle store/reconciler:** gap repair, corrected-candle revisions, chronological rebuild.
4. **HA engine:** deterministic pure calculation, snapshots, forward recalculation.
5. **Strategy core:** independent Engine A/B, per-setup lifecycle, immutable domain events; no Telegram/provider/UI dependency.
6. **Event manager:** transactionally persisted events, deduplication and materialised state.
7. **Paper simulator:** theoretical next-M1-open entry, bid/ask pricing, six checkpoints.
8. **Research/backtest:** certified datasets, paired comparison, walk-forward and metrics.
9. **Notification worker:** Telegram outbox, retries and dead-letter handling.
10. **API/dashboard:** charts, setups, paper, research, data quality and operations.
11. **Monitoring:** MetaApi, candle freshness, processing lag, DB, queues, Telegram and runtime health.

### 4.2 Topology
Begin with a modular monolith and independently runnable worker processes, not premature microservices.
```text
MetaApi stream / REST / polling
             -> canonical ingestion -> PostgreSQL
             -> HA calculation
             -> Engine A + Engine B
             -> event/state store
                -> Telegram outbox
                -> paper simulator -> research metrics
             -> API/dashboard
```
Suggested processes: `api`, `market-data-worker`, `strategy-worker`, `notification-worker`, `paper-worker`, `research-worker`, `scheduler`. Use PostgreSQL leases and monotonically increasing fencing tokens so only one active processor owns a given instrument/timeframe stream.

## 5. PostgreSQL schema
Use relational tables for authoritative entities and JSONB for flexible payloads/snapshots. UTC internally. Preserve provider timestamps and receipt/processing times separately. Use `NUMERIC` or documented fixed-point price representation, not binary floating-point for precision-sensitive comparisons. All migrations are version-controlled.

### 5.1 Tables and keys

| Table | Essential columns and constraints |
|---|---|
| `instruments` | `id UUID PK`, `symbol`, `provider`, `digits`, `point`, `tick_size`, `contract_size`, `metadata JSONB`, `valid_from`, `valid_to`; version metadata, do not overwrite history. |
| `timeframes` | `code TEXT PK` (V1 `M1`), `duration_seconds`. |
| `candles` | `id UUID PK`, `instrument_id FK`, `timeframe_code FK`, `open_time`, `close_time`, OHLC `NUMERIC`, volume/spread nullable, source/revision, `is_closed`, `quality_status`, dataset version; unique `(instrument_id,timeframe_code,open_time)`; OHLC checks. |
| `candle_raw_records` | `id UUID PK`, provider/account/symbol/timeframe, provider timestamp, received time, raw `payload JSONB`, `payload_hash`, ingestion run; indexes on `(symbol,timeframe,provider_timestamp)` and `received_at`. Immutable. |
| `candle_revisions` | `id UUID PK`, `candle_id FK`, revision number, prior/new values JSONB, reason, raw-record FK, detected time; unique `(candle_id,revision_number)`. |
| `data_quality_events` | `id UUID PK`, instrument/timeframe, type, severity, candle time, details JSONB, status, created/resolved times; index `(status,severity,created_at DESC)`. |
| `ha_candles` | `id UUID PK`, instrument/timeframe/open time, HA OHLC, direction, calculation version, source revision; unique `(instrument,timeframe,open_time,calculation_version)`; chronological index. |
| `ha_snapshots` | `id UUID PK`, instrument/timeframe, last open time, last HA open/close, calculation version, source dataset fingerprint, created time; index latest snapshot. |
| `engine_versions` | `id UUID PK`, engine key A/B, semantic version, Git commit, strategy spec version; unique `(engine_key,semantic_version,git_commit)`. |
| `strategy_configs` | `id UUID PK`, engine key, version, config JSONB, fingerprint, status, approver, created time; unique `(engine_key,version)`. |
| `setups` | `id UUID PK`, engine/config FKs, instrument/timeframe, direction, state, displacement start/end/extreme, reversal/confirmation/invalidation times, last processed candle, timestamps; indexes by engine/instrument/state and chronology. |
| `setup_events` | `id UUID PK`, setup FK, event type/time, candle time, standard/HA OHLC JSONB, payload JSONB, unique deduplication key; indexes `(setup_id,event_time)` and `(event_type,event_time DESC)`. |
| `paper_observations` | `id UUID PK`, setup FK, engine FK, direction, signal time, entry candle time, bid/ask/mid, side price, pricing method, spread model FK, status; unique setup ID. |
| `paper_checkpoints` | `id UUID PK`, paper FK, horizon, checkpoint time, bid/ask/mid, gross and spread-adjusted movement, MFE/MAE, quality; unique `(paper_observation_id,horizon_candles)`. Horizons: 1,5,10,15,30,60. |
| `spread_models` | `id UUID PK`, name/version, method, parameters JSONB; unique `(name,version)`. |
| `dataset_versions` | `id UUID PK`, instrument FK, timeframe, start/end, candle count, unique fingerprint, quality status, provenance JSONB, created time. |
| `experiments` | `id UUID PK`, name/type, dataset FK, Engine A/B version FKs, analysis plan and assumptions JSONB, status and timestamps. |
| `experiment_results` | `id UUID PK`, experiment FK, engine FK, metric key/value, sample size, CI JSONB, result payload; index `(experiment_id,engine_version_id,metric_key)`. |
| `notification_outbox` | `id UUID PK`, event FK, channel, payload JSONB, status, attempt count, next attempt, provider message ID, error, timestamps; unique `(event_id,channel)`; index `(status,next_attempt_at)`. |
| `processing_checkpoints` | `id UUID PK`, processor key, instrument/timeframe, last processed candle, engine FK, updated time; unique `(processor_key,instrument_id,timeframe_code)`. |
| `worker_leases` | `lease_key TEXT PK`, owner ID, fencing token, expiry and update time. |

### 5.2 Database behaviour
- Transactions for candle acceptance, HA writes, setup transitions, event/outbox writes and checkpoint advancement.
- Enforce uniqueness and idempotency in PostgreSQL, not only in application code.
- Use row locking or equivalent concurrency control for transitions.
- Outbox record is written in the same transaction as its source event.
- Stale leaders are rejected using fencing tokens.
- Partition high-volume time-series tables only after workload measurement.
- Keep raw provider evidence immutable; corrections create revisions.
- Apply least-privilege roles for ingestion, strategy, API, notification, research and administration.

## 6. MetaApi XAUUSDm M1 ingestion

### 6.1 Unified pipeline
MetaApi streaming is the primary live path. REST historical retrieval handles initial history and gap repair. Polling/reconciliation is fallback and consistency verification. All paths feed the same normalisation, validation and persistence pipeline.

### 6.2 Initial history
- Load at least **50,000 historical M1 candles** for XAUUSDm.
- Paginate according to current MetaApi limits.
- Preserve raw evidence, normalized candles, source timestamps, receipt times and metadata versions.
- Archive historical data indefinitely for reproducibility, subject to later formal retention/legal controls.
- Validate chronology and quality; create dataset fingerprint.

### 6.3 Live stream and candle closure
- Subscribe to XAUUSDm M1 updates through the currently supported MetaApi market-data interface.
- Treat updates as developing until provider completion status and timestamp/clock validation agree.
- Developing candles may be displayed/observed but never confirm a signal.
- On confirmed close, validate and commit final candle.
- If closure status and timestamp disagree, keep unconfirmed, pause closed-candle processing and reconcile/retry. Repeated disagreement creates a data-quality event and Telegram operational alert.

### 6.4 Gaps, duplicates and corrections
A missing M1 candle is never synthetically filled. On a gap: mark affected stream degraded; pause affected confirmation; request MetaApi history; preserve raw response; validate; insert chronologically; recalculate HA from earliest affected point; rebuild affected setup state/events; reconcile paper/outbox idempotently; resume only after quality checks.

Natural key is `(instrument_id,timeframe_code,open_time)`. Duplicate updates cannot create duplicate candles, HA rows, setup events, notifications or paper records. Out-of-order records wait for chronological prerequisites. Corrections create revision records and trigger deterministic rebuild while preserving original and corrected dataset fingerprints.

### 6.5 Disconnect recovery
Record outage and degraded state; reconnect with bounded backoff; retrieve history from last trusted checkpoint through current time; reconcile; restore HA from verified snapshot and recalculate forward; rebuild strategy state; verify no duplicate events; resume only after integrity checks.

### 6.6 Sessions, metadata and time
Use broker/MetaApi session metadata to distinguish market closure, maintenance, feed interruption and unexplained gap. UTC internally; default display timezone `Africa/Johannesburg`. Preserve broker/source timestamps. Do not hardcode symbol digits, tick size, contract size, server offset or session times.

## 7. Strategy processing and event semantics
Event types: `DISPLACEMENT_QUALIFIED`, `REVERSAL_OBSERVED`, `HA_CONFIRMATION`, `SETUP_RESTARTED`, `SETUP_INVALIDATED`, `PAPER_ENTRY_CREATED`, `PAPER_CHECKPOINT_COMPLETED`, `DATA_QUALITY_INCIDENT`, `RECONCILIATION_COMPLETED`.

For each newly accepted closed M1 candle, chronologically: validate eligibility; calculate/retrieve HA; load engine-specific active setups; update displacement counters/extremes; register reversal only after close; Engine A emits baseline signal on completed reversal; Engine B waits for HA; apply neutral, restart and invalidation rules; persist transitions/events transactionally; create outbox and paper records idempotently; advance checkpoint only after commit.

Do not add filters. If an edge case is genuinely unspecified, record an unresolved decision and a test demonstrating the ambiguity rather than inventing a rule.

## 8. Paper-trading simulator
- Theoretical entry is the opening price of the **first M1 candle after that engine's signal event**. Engine A's event is completed reversal observation; Engine B's event is completed HA confirmation.
- Do not enter at signal candle close or use future information.
- Use historical bid/ask where available and directionally appropriate executable-side pricing.
- If unavailable, use a documented, versioned fallback spread model. Never silently mix observed and modelled spread.
- Report mid-price movement, gross movement and spread-adjusted movement separately.
- Checkpoints: 1, 5, 10, 15, 30 and 60 M1 candles. These are observation points, not TP/SL or exits.
- A completed opposite-colour standard candle invalidates the confirmed setup but does not terminate its paper observation. Preserve the observation through the 60-candle checkpoint and record invalidation separately.
- Record entry, pricing method, bid/ask, spread model, checkpoints, MFE, MAE, data quality and source candle lineage.

## 9. Backtesting and walk-forward research
- Use certified historical data and exact dataset fingerprints.
- Closed candles only; chronological processing; HA uses only current/prior standard candles; no lookahead.
- Paired Engine A/B use identical datasets, periods, metadata, pattern definitions, pricing/spread assumptions, horizons and metrics. HA confirmation is the intended difference.
- Use chronological walk-forward splits: development, validation and later sealed holdout. Never shuffle time-series candles. Do not tune on sealed holdout.
- Required metrics: signal frequency, reversal-to-confirmation delay, rejected/restarted/invalidated counts, false confirmations under a predeclared definition, follow-through, MFE, MAE, gross/spread-adjusted movement, six horizons, supported volatility/time-of-day regimes, sample sizes and confidence intervals.
- Define metrics mathematically before use. Account for temporal dependence, overlapping observations, repeated testing and multiple comparisons. Distinguish statistical from practical significance.
- Preserve all outcomes, including negative and failed experiments.
- Every experiment records question, plan, dataset fingerprint, source provenance, engines, commits, config fingerprints, spread model, assumptions, partitions, dependencies, results, sample sizes, CIs and limitations.

## 10. Telegram
Read-only; no trading buttons. Configurable events: reversal, HA confirmation, restart, invalidation, theoretical paper entry, each checkpoint, data-quality incident, reconciliation and critical operational incident.

Alerts include instrument/timeframe, engine/version, setup ID, event/direction, UTC and Johannesburg times, standard OHLC, HA OHLC, displacement details, confirmation/restart/invalidation details, paper pricing/checkpoint and data-quality provenance as applicable.

Persist outbox atomically with event. Unique event/channel key. Retry transient failures with bounded exponential backoff. Mark delivered only after provider acknowledgement. Dead-letter repeated failures and preserve payload, ID, attempts and errors. Telegram outage must not indefinitely block strategy processing.

## 11. Configuration and secrets
Separate strategy, operational, provider, security, research and presentation configuration. Strategy config is versioned and immutable once used by a signal or experiment. Validate schemas, required fields, ranges and cross-field constraints at startup. Unknown/invalid strategy keys fail closed. Bind every signal/setup/paper/experiment to exact config fingerprint.

Example strategy config:
```yaml
instrument: XAUUSDm
timeframe: M1
displacement:
  consecutive_standard_candles: 4
  doji_resets_count: true
reversal:
  requires_completed_standard_candle: true
  minimum_body_size: null
ha:
  enabled_for_engine_b: true
  confirmation_opposite_completed_candles: 1
  neutral_candle_action: ignore
pending_setup:
  expiry: unlimited_until_reset_or_invalidation
  invalidation: completed_standard_close_beyond_displacement_extreme
  additional_opposing_candle: restart_and_require_fresh_displacement
confirmed_setup:
  invalidation: completed_opposite_colour_standard_candle
paper:
  entry: first_m1_open_after_engine_signal
  horizons: [1, 5, 10, 15, 30, 60]
  observation_continues_after_setup_invalidation: true
execution:
  live_orders_enabled: false
```
Production secrets use a dedicated secrets manager. Local development uses protected environment variables and ignored `.env` files. Never commit MetaApi, Telegram, DB or signing credentials. Separate identities by environment/service. MetaApi credentials must not have order permissions. AI agents do not receive unrestricted production secrets.

## 12. API and dashboard
Suggested read-only resources:
- `GET /health`, `/health/dependencies`
- `GET /instruments`
- `GET /candles?instrument=XAUUSDm&timeframe=M1&from=...&to=...`
- `GET /ha-candles?...`
- `GET /setups?engine=A|B&state=...`
- `GET /setups/{id}`, `/setups/{id}/events`
- `GET /paper-observations`, `/paper-observations/{id}`
- `GET /experiments`, `/experiments/{id}`
- `GET /data-quality/events`, `/operations/status`

Admin/config endpoints must be authenticated, role-restricted and audited. No broker order endpoint.

Dashboard views: live standard/HA chart with closed/developing status; strategy lifecycle annotations; setup explorer; paper checkpoints and bid/ask; Engine A/B research and walk-forward; data quality/reconciliation; operations and health. Do not rely on colour alone. Display paper-only status persistently.

## 13. Logging, monitoring and recovery
Structured logs include UTC timestamp, service/environment, correlation/causation IDs, instrument/timeframe, candle/setup/event/experiment IDs, engine/config/dataset versions, severity, outcome and error context.

Monitor MetaApi connectivity/freshness, last accepted closed candle, gaps/corrections, reconciliation backlog, HA checkpoint, strategy lease/fencing token, setup/event lag, DB health, outbox age/retries/dead letters, paper checkpoint backlog, API latency/errors, resource use and clock drift.

On restart: restore checkpoints/setup state/HA snapshot/outbox; verify leader lease; reconcile MetaApi from last trusted checkpoint; rebuild derived state if needed; replay idempotently; resume only after integrity checks.

## 14. Testing strategy
**Unit:** direction/doji, HA seed/recurrence/high/low, displacement, reset, reversal, neutral HA, confirmation, pending/confirmed invalidation, restart, A/B, paper timing, bid/ask/spread, horizons, MFE/MAE.  
**Property/differential:** bullish/bearish symmetry, independent HA reference, deterministic replay, no lookahead, duplicate idempotency, correction rebuild, snapshot equivalence, restart invariants.  
**Integration:** MetaApi stream/REST/poll, DB transactions, leases/fencing, outbox/retries, paper scheduling, API/dashboard.  
**Failure:** disconnect, missing/duplicate/out-of-order/corrected candles, closure disagreement, DB outage, worker crash/stale lease, Telegram outage, corrupt HA snapshot, interrupted backfill, restart during event/outbox transaction.  
**Research:** no lookahead, chronological partitions, fair A/B, spread binding, dataset fingerprints, deterministic rerun, metric/CI checks, sealed holdout protection.

## 15. Deployment
Containerised application/workers; managed or equivalently operated PostgreSQL; Supabase optional as hosting/deployment; secrets manager; TLS; independent encrypted backups and PITR; separate development, test/staging and production; GitHub protected main and PRs; CI for formatting, lint, types, tests, security/dependency scans and builds; human approval before production.

Environment separation:
- Development: synthetic fixtures and test connectivity.
- Test: deterministic fixtures and simulated provider responses.
- Staging: production-like but isolated credentials/database.
- Production: restricted identities, protected secrets, approved build and monitoring.
- Research: immutable certified datasets and isolated compute; no production strategy mutation.

Every release records semantic version, Git commit, build fingerprint, SBOM/dependencies, migration version, strategy config fingerprint, tests, approvals and rollback plan.

## 16. Suggested repository structure
```text
ha-reversal-engine/
├── README.md
├── SPEC/ (master spec, strategy rules, architecture, data dictionary, decisions, acceptance matrix)
├── apps/api/  apps/dashboard/  apps/workers/{market-data,strategy,notifications,paper,research}
├── packages/{domain,market-data-contracts,candle-engine,heiken-ashi,strategy-core,paper-simulation,research-metrics,observability}
├── adapters/{metaapi,telegram,postgres}
├── database/{migrations,seeds,queries}
├── configs/{schemas,development,staging,production-examples}
├── tests/{unit,property,integration,e2e,fixtures,golden,recovery}
├── research/{experiment-protocols,metric-definitions}
├── infra/{containers,deployment,monitoring,backup-restore}
├── runbooks/
└── .github/workflows/
```
This is a recommended starting structure, not a mandate to discard an existing repository. If one exists, inspect history, branches, working tree, dependencies, tests, architecture, secrets, CI/CD and deployment first. Produce a reuse/refactor/rebuild assessment and preserve functioning components and history.

## 17. Phased build plan and acceptance tests

### Phase 0: Repository/provider reconnaissance
**Build:** inspect repo/history; confirm language/framework; verify MetaApi API, account, symbol, permissions, history and metadata; architecture decisions; CI skeleton.  
**Accept:** clean documented build; no leaked secrets; MetaApi test retrieves XAUUSDm metadata and sample M1 candles; no order permissions/API; unknown provider details documented.

### Phase 1: PostgreSQL and canonical data pipeline
**Build:** migrations; stream adapter; REST backfill; polling/reconciliation; raw evidence; canonical candles; quality events; initial 50,000 candles.  
**Accept:** DB uniqueness; duplicates/out-of-order do not duplicate candles; gaps backfilled, never synthesised; corrections create revisions; raw evidence preserved; fingerprint reproducible; quarantined data cannot confirm signals.

### Phase 2: HA engine
**Build:** deterministic HA, seed, persistence, snapshots and recalculation.  
**Accept:** golden fixtures; independent reference match; neutral classification; deterministic replay; corrected candle rebuild; snapshot restart equals full recalculation.

### Phase 3: Strategy core and A/B
**Build:** state machine, Engine A/B, event ledger, materialised state and checkpoints.  
**Accept:** four same-colour candles qualify; opposite/doji resets incomplete count; reversal only after close; any-size reversal; Engine B waits for one opposite completed HA; neutral HA ignored; pending close beyond extreme invalidates; extra opposing candle restarts; confirmed invalidation requires opposite standard candle; HA colour alone insufficient; multiple setups coexist; replay/restart no duplicate events; no lookahead.

### Phase 4: Telegram
**Build:** adapter, durable outbox, retry/backoff, dead letter, templates.  
**Accept:** logical exactly-once event/channel delivery; restart no duplicate delivered alerts; transient retry; persistent failure dead-letter; alert content complete; no trading controls.

### Phase 5: Paper simulator
**Build:** next-open entries, bid/ask, versioned spread fallback, six checkpoints, MFE/MAE and invalidation separation.  
**Accept:** entry first M1 open after engine signal; no signal-close/future price; correct bid/ask side; observed/modelled spread distinct; six checkpoints once; invalidation does not end observation; 60-candle completion; no order calls/dependencies.

### Phase 6: Backtesting and walk-forward
**Build:** deterministic replay, paired A/B, chronological walk-forward, sealed holdout, metrics and experiment ledger.  
**Accept:** identical rerun; fair A/B; no time shuffle; holdout not tuned; sample size/CI; negative results retained; dataset/spread assumptions visible.

### Phase 7: API, dashboard and monitoring
**Build:** read-only API; charts; lifecycle explorer; paper/research/data-quality/operations views.  
**Accept:** dashboard reconciles to DB; candle alignment correct; developing/closed explicit; event evidence visible; paper-only visible; degraded data unambiguous; admin access protected.

### Phase 8: Production hardening and V1 certification
**Build:** containers; environment isolation; secrets; CI/CD; backup/PITR; restore exercise; security/dependency review; runbooks; handover dossier.  
**Accept:** clean tagged deployment; migration/rollback rehearsed; restore independently demonstrated; disconnect/reconciliation tested; Telegram outage tested; no critical defects/security findings; operator independently builds/deploys/monitors/recovers; no live order capability; technical, QA, security and operational human sign-offs.

# PART 2. GOVERNANCE APPENDIX
## Later-phase institutional-grade controls
These controls are long-term targets. Implement progressively according to risk and maturity. They must not block core V1 engineering where proportionate controls are sufficient.

### G1. Governance and decision authority
Authoritative decision register with IDs, rationale, evidence, owner, reviewer, approval, status and affected requirements. Distinguish confirmed, approved, provisional, inferred, proposed, unresolved, rejected, superseded and deprecated. Immutable V1 rules. Formal change requests and human approval. Risk, issue, assumption, dependency and exception registers. AI cannot approve strategy, architecture, risk, production or legal exceptions.

### G2. Requirements and scope
Stable IDs and bidirectional traceability to architecture, ADRs, schemas, APIs, config, code, tasks, tests, defects, evidence and releases. Immutable V1 baseline. Classify defect/clarification/compliance/enhancement/deferred. Direct/transitive impact analysis. Orphan and scope-drift detection.

### G3. Architecture and engineering
Versioned architecture and diagrams; ADRs; explicit component boundaries and single ownership; automated conformance/drift detection; technology register, SBOM, compatibility and EOL; technical-debt register; deterministic strategy core and provider independence.

### G4. Security
Asset inventory, threat models, trust boundaries, attack surface; least privilege, MFA, separation, short-lived credentials; encryption and key rotation; SAST/DAST/SCA/container/IaC/secret scans; independent penetration tests; signed artefacts/SBOM; AI prompt-injection, malicious-repo and data-exfiltration controls; incident forensics. Critical vulnerabilities block release.

### G5. Privacy, legal and regulatory
Obligations register and applicability by jurisdiction/activity/data/location/purpose. Assess South African privacy obligations including POPIA where applicable. Assess financial regulation based on actual activities; do not assume every financial regulation applies to a paper-only analytical tool. Information-flow maps, privacy/security impact assessments, lawful processing, minimisation, retention/deletion, data-subject rights and cross-border transfer review. Supplier/processor and AI-provider agreements. IP/licence clearance. Qualified human legal review; AI cannot issue definitive legal opinions or certify compliance.

### G6. Data and research integrity
Data ownership/stewardship; MetaApi source authority; immutable raw and versioned normalized/corrected/derived records; dataset certification, lineage and fingerprints; measurable quality; quarantine unverified data. Pre-register confirmatory experiments; control leakage, lookahead, selection bias, repeated testing, multiple comparisons and overfitting. Preserve unsuccessful experiments; independent quantitative review.

### G7. QA and certification
Independent QA; test catalogue; golden fixtures with independently verified expected results; unit/property/differential/contract/integration/E2E/concurrency/security/performance/recovery/mutation testing. Distinguish implemented/tested/independently verified/accepted/certified. Critical defects and missing evidence block certification.

### G8. Release and change
Protected Git branches, mandatory PRs, CODEOWNERS, independent reviews; signed commits/tags; immutable artefacts; reproducible builds, pinned dependencies and SBOM; versioned migrations; staged promotion; human production approval; rollback; audited emergency changes. No AI self-approval or production authority.

### G9. Operations and continuity
Service catalogue, owners, RACI and escalation; evidence-based SLIs/SLOs distinct from contractual SLAs; incident/problem/change/release/capacity/maintenance management; BIA and asset-specific RTO/RPO; independent encrypted backups, PITR, clean-room recovery, tested provider exit; full-platform restore including data, HA, setups, events, paper, research, config and audit. AI cannot override incident command or declare recovery complete.

### G10. FinOps and commercial sustainability
Approved budget, supplier register and TCO; separate actuals/commitments/estimates/forecasts/budgets; cost attribution for hosting, PostgreSQL, MetaApi, storage, networking, monitoring, AI, messaging, security, support and DR; forecasts, FX, anomaly detection, unit economics; vendor lock-in/exit costs; protected maintenance funding; human spending/contract approval. Paper research is not revenue.

### G11. IP, licensing and ownership
IP register for code, strategy, architecture, docs, datasets, research, brands, domains and AI contributions; contributor rights/assignment subject to law; SBOM and OSS licence compliance; third-party data/API/image/font rights; AI-provider terms/provenance; trade-secret controls; owner-controlled repos/domains/cloud/keys/backups; independent transferability and handover; qualified legal review.

### G12. AI coding-agent governance
Agent registry, roles, permissions, model/provider versions and approved uses. Requirement-linked tasks, acceptance criteria, dependency-aware schedule, isolated branches/worktrees, repo inspection, contract-first development, explicit task states, evidence packages and audit trails. Agents cannot invent requirements, change strategy, weaken tests, bypass branch protections, self-approve, access unauthorised secrets or place live orders. Human authority reserved for strategy, architecture, security, privacy, legal, finance, production and release.

### G13. Audit and evidence
Immutable/tamper-evident records; attribute actions to human/service/AI; preserve timestamps, correlation/causation IDs, versions, config and approvals; reconstruct candle-to-HA-to-setup-to-alert-to-paper-to-experiment lineage; preserve failures, incidents, corrections and release dossiers. AI cannot rewrite, suppress, delete or fabricate authoritative evidence.

### G14. Risk and exceptions
Unified risk taxonomy/register with cause, consequence, likelihood, impact, inherent/residual risk, controls, owners, treatment, deadlines and evidence. Define appetite and acceptance authority. Exceptions need scope, rationale, compensating controls, independent approval, expiry and reassessment. Critical security, data integrity, paper-only and recovery controls are non-waivable. AI cannot accept risk or downgrade severity.

### G15. Programme and delivery
Requirement-linked WBS and dependency graph; workstream owners and backups; milestones, budgets, risks and acceptance evidence; critical-path/capacity planning; evidence-based progress; formal phase gates and scope control. AI cannot approve milestones, commit spend or redefine V1.

## Appendix A. MetaApi details requiring verification
Verify current SDK/API version, stream subscription, history endpoint/pagination/rate limits, XAUUSDm symbol metadata, timestamp/closure semantics, historical bid/ask/spread availability, broker session calendar and correction behaviour. Record verified values in an integration decision record. Never hardcode guesses.

## Appendix B. Domain invariants
1. One accepted canonical candle per instrument/timeframe/open time.
2. Raw provider evidence immutable.
3. Corrections create revisions and deterministic downstream rebuilds.
4. HA derives only from canonical standard candles.
5. HA and strategy are chronological and reproducible.
6. Confirmation uses closed candles only.
7. Setup transitions are immutable events.
8. Duplicate input creates no duplicate transitions, alerts or paper observations.
9. Stale worker cannot write after losing lease/fencing token.
10. Data-quality incident pauses affected confirmation until reconciliation.
11. A/B share data and evaluation assumptions.
12. Paper entry is first M1 open after engine-specific signal.
13. Checkpoints are 1,5,10,15,30,60 candles.
14. Setup invalidation does not end paper observation.
15. No broker order capability exists.
16. Every result is reproducible from exact data, code, config and assumptions.

## Appendix C. V1 definition of done
V1 may enter controlled paper-only production only when all Phase 0-8 acceptance tests pass; strategy has deterministic golden/regression coverage; A/B comparison is reproducible; 50,000-candle history is loaded and certified; stream/backfill/reconciliation/recovery work; no-lookahead is independently verified; paper pricing/checkpoints are verified; Telegram outbox is durable/idempotent; dashboards reconcile to evidence; no unresolved critical security findings; backup restoration is demonstrated; deployment/rollback rehearsed; runbooks and owners exist; human technical/QA/security/operations sign-offs recorded; and absence of live order capability is verified.

**Final boundary:** this specification authorises an analytical and paper-trading platform only. Any future live execution capability requires a separate product, legal, risk, security and architecture approval process and is not part of V1.
