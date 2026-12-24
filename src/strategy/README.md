# src/strategy: HA Reversal engine (spec: docs/14-HA-REVERSAL-SPEC.md)
- Pure like `src/domain`, and **paper-only in V1**: only `./` and `@/strategy/` imports, no clocks, no I/O
  (lint-enforced in `eslint/boundaries.ts`, proven by `tests/unit/tooling/boundaries.test.ts`). It cannot reach the
  broker, executor or order routes. V2 (live) goes through Order Desk's preview → execute path, never around it.
- Prices are integer broker points. Coverage gate: 95% branches.

## Decisions
- **D-HA-1 fixed point.** HA values are integers in 1/1024 of a point. HA close and seed are exact; the recurrence
  `(prevOpen + prevClose) / 2` is rounded half-to-even (error < 1/1024 point, tested against an exact rational
  reference). "Neutral" means equal at that resolution. Version: `HA_CALC_VERSION`.

- **D-HA-2 setup tracker** (`setupTracker.ts`, version `SETUP_ENGINE_VERSION`). One tracker per engine and config. The
  state is plain JSON and is the checkpoint; events carry a deterministic `id` that is also the deduplication key.
  Engine A's signal is `REVERSAL_OBSERVED`, Engine B's is `HA_CONFIRMATION`. Finished setups live only in the events.
- **Gaps** are ingestion's job (spec §6.4). The tracker cannot tell a missing candle from a closed market, so it must
  only be fed reconciled candles.
- **D-HA-3 (owner, 24 Dec 2026):** under the literal config, a second reversal candle restarts even if HA flips on that
  same candle.

## Provisional (built, tested, owner can change; a change means a new config or engine version)
- **U1 restart rule (§2.3/§2.6): both readings are built**, as `STRATEGY_CONFIGS`:
  - `restart-on-reversal-colour-v1`, the literal one: any second reversal-coloured candle restarts.
  - `restart-on-swing-back-v1`: reversal-coloured candles keep the setup alive; a candle back in the displacement's
    colour restarts it.
- **U2 longer runs:** a 5th+ same-colour candle extends the displacement and moves the extreme.
- **U3 doji after qualification:** its colour does nothing. The setup keeps waiting, and can still be extended.
- **U4 other clashes on one candle:** a close beyond the extreme is checked first, then restart, then HA confirmation.
  D-HA-3 settles only the literal config's restart; the swing-back config follows the same order.
- **U5 HA on the reversal candle itself:** if HA already agrees when the reversal closes, Engine B confirms there.
- **U6 close beyond the extreme before any reversal** (an opposite or doji candle that gapped): §2.6 is applied as
  written, so the setup is invalidated and no reversal is recorded, for both engines.
