import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type Candle, CandleError } from "@/strategy/candle";
import {
  type ConfigVersion,
  type Engine,
  type SetupEvent,
  STRATEGY_CONFIGS,
  initialState,
  replay,
  step,
} from "@/strategy/setupTracker";

const MIN = 60_000;
const LITERAL = "restart-on-reversal-colour-v1";
const SWING = "restart-on-swing-back-v1";
const CONFIGS = Object.keys(STRATEGY_CONFIGS) as ConfigVersion[];
const VARIANTS = CONFIGS.flatMap((c) => (["A", "B"] as const).map((e) => [e, c] as const));

/** [open, close] rows, one per minute, with a 2-point wick each side. */
const candles = (...rows: [number, number][]): Candle[] =>
  rows.map(([open, close], i) => ({
    openTime: i * MIN,
    open,
    close,
    high: Math.max(open, close) + 2,
    low: Math.min(open, close) - 2,
  }));

const M = 10_000;
const mirror = (cs: Candle[]): Candle[] =>
  cs.map((c) => ({
    openTime: c.openTime,
    open: M - c.open,
    close: M - c.close,
    high: M - c.low,
    low: M - c.high,
  }));

/** Displacement extreme is 142 (last close 140 + wick). HA is bullish on the 4th candle. */
const FOUR_UP: [number, number][] = [
  [100, 110],
  [110, 120],
  [120, 130],
  [130, 140],
];

const run = (engine: Engine, config: ConfigVersion, rows: [number, number][]) =>
  replay(initialState(engine, config), candles(...rows));
/** "minute:EVENT" for each event. */
const log = (events: SetupEvent[]) => events.map((e) => `${e.candle.openTime / MIN}:${e.type}`);
const logOf = (engine: Engine, config: ConfigVersion, rows: [number, number][]) =>
  log(run(engine, config, rows).events);

describe("§2.2 displacement", () => {
  it.each(VARIANTS)("four same-colour candles qualify, three do not (%s, %s)", (e, c) => {
    expect(logOf(e, c, FOUR_UP.slice(0, 3))).toEqual([]);
    const { state, events } = run(e, c, FOUR_UP);
    expect(log(events)).toEqual(["3:DISPLACEMENT_QUALIFIED"]);
    expect(state.open).toEqual([
      {
        id: `${e}:${c}:bullish:0`,
        state: "DISPLACEMENT_QUALIFIED",
        displacement: { direction: "bullish", startTime: 0, endTime: 3 * MIN, extreme: 142 },
      },
    ]);
  });

  it("bearish extreme is the lowest low", () => {
    const { state } = replay(initialState("B", SWING), mirror(candles(...FOUR_UP)));
    expect(state.open[0]!.displacement).toMatchObject({ direction: "bearish", extreme: M - 142 });
  });

  it("the extreme is the highest high of the run, not the last high", () => {
    const cs = candles(...FOUR_UP);
    cs[1]!.high = 500;
    expect(replay(initialState("B", SWING), cs).state.open[0]!.displacement.extreme).toBe(500);
  });

  it("an opposite candle resets an incomplete count", () => {
    const rows: [number, number][] = [...FOUR_UP.slice(0, 3), [130, 125], [125, 135]];
    expect(logOf("B", SWING, rows)).toEqual([]);
  });

  it("a doji resets an incomplete count", () => {
    const rows: [number, number][] = [...FOUR_UP.slice(0, 3), [130, 130], [130, 140], [140, 150], [150, 160]];
    expect(logOf("B", SWING, rows)).toEqual([]);
    expect(logOf("B", SWING, [...rows, [160, 170]])).toEqual(["7:DISPLACEMENT_QUALIFIED"]);
  });
});

describe("U2 (provisional): a 5th same-colour candle extends the displacement", () => {
  it("one setup, the extreme and end move, the reversal event carries them", () => {
    const { events } = run("A", SWING, [...FOUR_UP, [140, 150], [150, 145]]);
    expect(log(events)).toEqual(["3:DISPLACEMENT_QUALIFIED", "5:REVERSAL_OBSERVED"]);
    expect(events[0]!.displacement).toMatchObject({ endTime: 3 * MIN, extreme: 142 });
    expect(events[1]!.displacement).toMatchObject({ startTime: 0, endTime: 4 * MIN, extreme: 152 });
  });

  it("a lower high never pulls the extreme back", () => {
    const { state } = run("A", SWING, [...FOUR_UP, [120, 125]]);
    expect(state.open[0]!.displacement).toMatchObject({ endTime: 4 * MIN, extreme: 142 });
  });
});

describe("U3 (provisional): a doji after a qualified displacement does nothing", () => {
  it("still waits for its reversal, and can still be extended", () => {
    expect(logOf("A", SWING, [...FOUR_UP, [140, 140], [140, 135]])).toEqual([
      "3:DISPLACEMENT_QUALIFIED",
      "5:REVERSAL_OBSERVED",
    ]);
    const { state, events } = run("A", SWING, [...FOUR_UP, [140, 140], [140, 150]]);
    expect(events).toHaveLength(1);
    expect(state.open[0]!.displacement.extreme).toBe(152);
  });

  it("four more same-colour candles after the doji extend it, they do not open a second setup", () => {
    const more = FOUR_UP.map(([o, c]): [number, number] => [o + 40, c + 40]);
    expect(logOf("B", SWING, [...FOUR_UP, [140, 140], ...more])).toEqual(["3:DISPLACEMENT_QUALIFIED"]);
  });
});

describe("§2.3 / §3 reversal and Engine A", () => {
  it("any size of opposite candle is a reversal, and is Engine A's signal", () => {
    const { state, events } = run("A", LITERAL, [...FOUR_UP, [140, 139]]);
    expect(log(events)).toEqual(["3:DISPLACEMENT_QUALIFIED", "4:REVERSAL_OBSERVED"]);
    expect(state.open[0]!.state).toBe("CONFIRMED");
  });

  it.each(CONFIGS)("the restart rule never touches Engine A (%s)", (c) => {
    expect(logOf("A", c, [...FOUR_UP, [140, 130], [130, 120], [120, 125]])).toEqual([
      "3:DISPLACEMENT_QUALIFIED",
      "4:REVERSAL_OBSERVED",
      "6:SETUP_INVALIDATED",
    ]);
  });
});

describe("U1: which candle restarts an attempt waiting for HA", () => {
  // Four up, then two down. HA only turns bearish on the second down candle.
  const TWO_DOWN: [number, number][] = [...FOUR_UP, [140, 130], [130, 120]];

  it("one reversal candle is not enough for HA here, so both readings are still waiting", () => {
    for (const c of CONFIGS) {
      const { state, events } = run("B", c, TWO_DOWN.slice(0, 5));
      expect(events.at(-1)).toMatchObject({ type: "REVERSAL_OBSERVED", ha: { direction: "bullish" } });
      expect(state.open[0]!.state).toBe("AWAITING_HA");
    }
  });

  it("literal: the second down candle restarts, even though HA turns bearish on that same candle", () => {
    const { state, events } = run("B", LITERAL, TWO_DOWN);
    expect(events.at(-1)).toMatchObject({ type: "SETUP_RESTARTED", ha: { direction: "bearish" } });
    expect(state.open).toEqual([]);
  });

  it("swing-back: the second down candle keeps the setup alive and HA confirms it", () => {
    const { state, events } = run("B", SWING, TWO_DOWN);
    expect(events.at(-1)).toMatchObject({ type: "HA_CONFIRMATION", ha: { direction: "bearish" } });
    expect(state.open[0]!.state).toBe("CONFIRMED");
  });

  // Small reversal, then an up candle that stays under the extreme while HA is still bullish.
  const SWING_BACK: [number, number][] = [...FOUR_UP, [140, 138], [138, 141]];

  it("literal: an up candle under the extreme changes nothing", () => {
    const { state } = run("B", LITERAL, SWING_BACK);
    expect(state.open).toMatchObject([{ state: "AWAITING_HA" }]);
  });

  it("swing-back: an up candle under the extreme restarts", () => {
    const { state, events } = run("B", SWING, SWING_BACK);
    expect(log(events).at(-1)).toBe("5:SETUP_RESTARTED");
    expect(state.open).toEqual([]);
  });

  it.each(CONFIGS)("after a restart, a new setup needs four fresh candles (%s)", (c) => {
    const restart: [number, number][] = c === LITERAL ? [...FOUR_UP, [140, 139], [139, 138]] : SWING_BACK;
    const at = restart.at(-1)![1];
    // In the swing-back case the restarting up candle is itself candle one of the fresh run.
    const need = c === LITERAL ? 4 : 3;
    const ups = Array.from({ length: need }, (_, i): [number, number] => [at + i * 10, at + i * 10 + 10]);
    const before = logOf("B", c, [...restart, ...ups.slice(0, -1)]);
    expect(before.at(-1)).toBe("5:SETUP_RESTARTED");
    expect(logOf("B", c, [...restart, ...ups]).at(-1)).toBe(`${5 + need}:DISPLACEMENT_QUALIFIED`);
  });
});

describe("§2.5 Engine B confirmation", () => {
  it("confirms on the reversal candle itself when HA already agrees", () => {
    for (const c of CONFIGS) {
      const { events } = run("B", c, [...FOUR_UP, [140, 60]]);
      expect(log(events).slice(1)).toEqual(["4:REVERSAL_OBSERVED", "4:HA_CONFIRMATION"]);
    }
  });

  it("neutral HA is ignored: no confirmation, restart or invalidation", () => {
    const cs = candles(...FOUR_UP, [140, 138], [138, 138]);
    const before = replay(initialState("B", SWING), cs.slice(0, 5)).state;
    // Pin the HA chain so the next HA open equals the doji's HA close exactly.
    const pinned = { ...before, ha: { ...before.ha!, open: 138 * 1024, close: 138 * 1024 } };
    const { state, events } = step(pinned, cs[5]!);
    expect(state.ha!.direction).toBe("neutral");
    expect(events).toEqual([]);
    expect(state.open).toEqual(before.open);
  });

  it("waits any number of candles, and a doji can be the one that confirms", () => {
    const dojis = (n: number) => Array.from({ length: n }, (): [number, number] => [138, 138]);
    for (const c of CONFIGS) {
      const { state, events } = run("B", c, [...FOUR_UP, [140, 138], ...dojis(3)]);
      expect(events).toHaveLength(2);
      expect(state.open[0]!.state).toBe("AWAITING_HA");
      const later = run("B", c, [...FOUR_UP, [140, 138], [120, 120], [110, 110]]);
      expect(later.events.at(-1)!.type).toBe("HA_CONFIRMATION");
    }
  });
});

describe("§2.6 invalidation", () => {
  const PENDING: [number, number][] = [...FOUR_UP, [140, 138]];

  it("pending: a close beyond the extreme invalidates, a close exactly on it does not", () => {
    expect(run("B", LITERAL, [...PENDING, [138, 142]]).state.open).toHaveLength(1);
    for (const c of CONFIGS) {
      expect(logOf("B", c, [...PENDING, [138, 143]]).at(-1)).toBe("5:SETUP_INVALIDATED");
    }
  });

  it("pending: a wick beyond the extreme is not enough", () => {
    const cs = candles(...PENDING, [138, 139]);
    cs[5]!.high = 999;
    expect(replay(initialState("B", LITERAL), cs).state.open).toHaveLength(1);
  });

  it("before the reversal: an opposite or doji candle that gaps and closes beyond the extreme invalidates", () => {
    for (const [e, c] of VARIANTS) {
      expect(logOf(e, c, [...FOUR_UP, [160, 150]]).slice(1)).toEqual(["4:SETUP_INVALIDATED"]);
      const doji = run(e, c, [...FOUR_UP, [150, 150], [150, 160]]);
      expect(log(doji.events).slice(1)).toEqual(["4:SETUP_INVALIDATED"]);
      expect(doji.state.run).toMatchObject({ count: 1 });
    }
  });

  it("confirmed: only an opposite standard candle invalidates; doji, same colour and HA colour do not", () => {
    const confirmed: [number, number][] = [...FOUR_UP, [140, 130], [130, 120]];
    const { state, events } = run("B", SWING, [...confirmed, [120, 120], [120, 110], [150, 145]]);
    expect(state.ha!.direction).toBe("bullish");
    expect(events.at(-1)!.type).toBe("HA_CONFIRMATION");
    expect(logOf("B", SWING, [...confirmed, [120, 121]]).at(-1)).toBe("6:SETUP_INVALIDATED");
  });
});

describe("§2.7 several setups at once", () => {
  it("a confirmed setup and a new opposite displacement live side by side", () => {
    const down: [number, number][] = [
      [140, 130],
      [130, 120],
      [120, 110],
      [110, 100],
    ];
    const { state } = run("B", SWING, [...FOUR_UP, ...down]);
    expect(state.open.map((s) => [s.displacement.direction, s.state])).toEqual([
      ["bullish", "CONFIRMED"],
      ["bearish", "DISPLACEMENT_QUALIFIED"],
    ]);
    // The next up candle ends the first and is the reversal for the second.
    const next = run("B", SWING, [...FOUR_UP, ...down, [100, 101]]).events.slice(-2);
    expect(next.map((e) => [e.displacement.direction, e.type])).toEqual([
      ["bullish", "SETUP_INVALIDATED"],
      ["bearish", "REVERSAL_OBSERVED"],
    ]);
  });
});

describe("input order", () => {
  const cs = candles(...FOUR_UP);
  const { state } = replay(initialState("B", SWING), cs);

  it("the last candle delivered twice is a no-op", () => {
    expect(step(state, { ...cs[3]! })).toEqual({ state, events: [] });
  });

  it("a changed or older candle is refused: corrections need a rebuild", () => {
    expect(() => step(state, { ...cs[3]!, close: 141 })).toThrow(CandleError);
    expect(() => step(state, cs[1]!)).toThrow(CandleError);
  });
});

describe("properties", () => {
  /** Random walk with small bodies, so runs, dojis, gaps and flips all happen often. */
  const walk = fc
    .array(
      fc.record({
        gap: fc.integer({ min: -2, max: 2 }),
        body: fc.integer({ min: -6, max: 6 }),
        up: fc.nat(4),
        down: fc.nat(4),
      }),
      { minLength: 1, maxLength: 120 },
    )
    .map((rows) => {
      let at = 5_000;
      return rows.map(({ gap, body, up, down }, i): Candle => {
        const open = at + gap;
        at = open + body;
        return {
          openTime: i * MIN,
          open,
          close: at,
          high: Math.max(open, at) + up,
          low: Math.min(open, at) - down,
        };
      });
    });
  const variant = fc.constantFrom(...VARIANTS);
  const TERMINAL = ["SETUP_RESTARTED", "SETUP_INVALIDATED"];

  it("resume from a JSON checkpoint equals a full replay, and earlier events never change (no lookahead)", () => {
    fc.assert(
      fc.property(walk, variant, fc.nat(), ([...cs], [e, c], k) => {
        const cut = k % (cs.length + 1);
        const full = replay(initialState(e, c), cs);
        const head = replay(initialState(e, c), cs.slice(0, cut));
        const tail = replay(JSON.parse(JSON.stringify(head.state)) as typeof head.state, cs.slice(cut));
        expect([...head.events, ...tail.events]).toEqual(full.events);
        expect(tail.state).toEqual(full.state);
      }),
      { numRuns: 300 },
    );
  });

  it("every candle delivered twice gives the same events", () => {
    fc.assert(
      fc.property(walk, variant, (cs, [e, c]) => {
        const twice = cs.flatMap((x) => [x, x]);
        expect(replay(initialState(e, c), twice)).toEqual(replay(initialState(e, c), cs));
      }),
    );
  });

  it("the ledger is unique, legal, and agrees with the open setups", () => {
    const LEGAL =
      /^DISPLACEMENT_QUALIFIED(,SETUP_INVALIDATED|,REVERSAL_OBSERVED(,HA_CONFIRMATION(,SETUP_INVALIDATED)?|,SETUP_RESTARTED|,SETUP_INVALIDATED)?)?$/;
    fc.assert(
      fc.property(walk, variant, (cs, [e, c]) => {
        const { state, events } = replay(initialState(e, c), cs);
        expect(new Set(events.map((x) => x.id)).size).toBe(events.length);
        const bySetup = new Map<string, string[]>();
        for (const x of events) bySetup.set(x.setupId, [...(bySetup.get(x.setupId) ?? []), x.type]);
        for (const types of bySetup.values()) expect(types.join()).toMatch(LEGAL);
        const live = [...bySetup].filter(([, t]) => !TERMINAL.includes(t.at(-1)!)).map(([id]) => id);
        expect(state.open.map((s) => s.id)).toEqual(live);
      }),
      { numRuns: 300 },
    );
  });

  it("Engines A and B, under both configs, see exactly the same displacements and reversals", () => {
    fc.assert(
      fc.property(walk, (cs) => {
        const shared = VARIANTS.map(([e, c]) =>
          replay(initialState(e, c), cs)
            .events.filter((x) => x.type === "DISPLACEMENT_QUALIFIED" || x.type === "REVERSAL_OBSERVED")
            .map((x) => [x.type, x.candle.openTime, x.displacement]),
        );
        for (const other of shared) expect(other).toEqual(shared[0]);
      }),
    );
  });

  it("bullish/bearish symmetry: mirrored prices give the same event sequence", () => {
    fc.assert(
      fc.property(walk, variant, (cs, [e, c]) => {
        expect(log(replay(initialState(e, c), mirror(cs)).events)).toEqual(
          log(replay(initialState(e, c), cs).events),
        );
      }),
    );
  });
});
