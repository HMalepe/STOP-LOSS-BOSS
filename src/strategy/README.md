# src/strategy: HA Reversal engine (spec: docs/14-HA-REVERSAL-SPEC.md)
- Pure like `src/domain`, and **paper-only in V1**: only `./` and `@/strategy/` imports, no clocks, no I/O
  (lint-enforced in `eslint/boundaries.ts`, proven by `tests/unit/tooling/boundaries.test.ts`). It cannot reach the
  broker, executor or order routes. V2 (live) goes through Order Desk's preview → execute path, never around it.
- Prices are integer broker points. Coverage gate: 95% branches.

## Decisions
- **D-HA-1 fixed point.** HA values are integers in 1/1024 of a point. HA close and seed are exact; the recurrence
  `(prevOpen + prevClose) / 2` is rounded half-to-even (error < 1/1024 point, tested against an exact rational
  reference). "Neutral" means equal at that resolution. Version: `HA_CALC_VERSION`.

## Unresolved (owner to decide before Phase 3 locks behaviour; spec §7 says record, don't invent)
- **U1 restart rule (§2.3/§2.6).** "Another opposing standard candle before HA confirmation restarts the attempt."
  If that means a second reversal-coloured candle, Engine B will rarely confirm: after a 4-candle run HA usually needs
  2+ opposite candles to flip. Phase 3 will ship a test showing this.
- **U2 longer runs.** A 5th+ same-colour candle: extend the displacement (new extreme) or start an overlapping setup?
- **U3 doji after qualification.** §2.2 says a doji resets an *incomplete* count; effect on a qualified displacement
  waiting for its reversal is unstated.
