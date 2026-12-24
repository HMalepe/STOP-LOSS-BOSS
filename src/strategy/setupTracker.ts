/**
 * Engine A/B setup tracker, spec §2.2, §2.3, §2.5 to §2.7 and §3. Pure and paper-only: closed candles in, events out.
 *
 * `TrackerState` is plain JSON, so it doubles as the checkpoint: store it, load it, keep stepping. It holds only
 * the setups still open; finished ones live in the event ledger. Rule decisions and provisional picks: README.md.
 */
import { type Candle, CandleError, type Direction, direction } from "./candle";
import { type HaCandle, haNext, haSeed } from "./heikinAshi";

/** Bump when the behaviour changes; persisted with every setup (spec §5.1 engine_versions). */
export const SETUP_ENGINE_VERSION = "setup-tracker-v1";

export type Engine = "A" | "B";
type Colour = Exclude<Direction, "neutral">;

/**
 * U1: which candle restarts a setup that is waiting for HA. Never edit an entry once a signal or experiment has used
 * it (spec §11): add a new version.
 */
export const STRATEGY_CONFIGS = {
  /** Literal reading of §2.3: any second reversal-coloured candle. */
  "restart-on-reversal-colour-v1": { restartOn: "reversal" },
  /** Reversal-coloured candles keep it alive; a candle back in the displacement's colour restarts it. */
  "restart-on-swing-back-v1": { restartOn: "displacement" },
} as const;
export type ConfigVersion = keyof typeof STRATEGY_CONFIGS;

export interface Displacement {
  direction: Colour;
  /** Open times of the first and last candle. */
  startTime: number;
  endTime: number;
  /** Highest high (bullish) or lowest low (bearish), in points. */
  extreme: number;
}

export interface Setup {
  id: string;
  state: "DISPLACEMENT_QUALIFIED" | "AWAITING_HA" | "CONFIRMED";
  displacement: Displacement;
}

export type SetupEventType =
  | "DISPLACEMENT_QUALIFIED"
  /** Engine A's signal. */
  | "REVERSAL_OBSERVED"
  /** Engine B's signal. */
  | "HA_CONFIRMATION"
  | "SETUP_RESTARTED"
  | "SETUP_INVALIDATED";

export interface SetupEvent {
  /** `setupId:type`. Each type happens at most once per setup, so this is the deduplication key. */
  id: string;
  setupId: string;
  type: SetupEventType;
  displacement: Displacement;
  /** The closed candle that caused the event, and its HA candle. */
  candle: Candle;
  ha: HaCandle;
}

export interface TrackerState {
  engine: Engine;
  config: ConfigVersion;
  last: Candle | null;
  ha: HaCandle | null;
  /** Current run of same-colour candles. */
  run: { count: number; displacement: Displacement } | null;
  open: Setup[];
}

export interface TrackerResult {
  state: TrackerState;
  events: SetupEvent[];
}

const DISPLACEMENT_CANDLES = 4;

export function initialState(engine: Engine, config: ConfigVersion): TrackerState {
  return { engine, config, last: null, ha: null, run: null, open: [] };
}

function extend(d: Displacement, c: Candle): Displacement {
  const extreme = d.direction === "bullish" ? Math.max(d.extreme, c.high) : Math.min(d.extreme, c.low);
  return { ...d, endTime: c.openTime, extreme };
}

function closesBeyond(d: Displacement, c: Candle): boolean {
  return d.direction === "bullish" ? c.close > d.extreme : c.close < d.extreme;
}

/** What one closed candle does to one open setup. `setup: null` means it is finished. */
function advance(
  s: Setup,
  c: Candle,
  ha: HaCandle,
  { engine, config }: TrackerState,
): { setup: Setup | null; types: SetupEventType[] } {
  const d = s.displacement;
  const colour = direction(c.open, c.close);
  const isReversal = colour !== "neutral" && colour !== d.direction;
  const haAgrees = ha.direction !== "neutral" && ha.direction !== d.direction;

  if (s.state === "CONFIRMED") {
    return colour === d.direction ? { setup: null, types: ["SETUP_INVALIDATED"] } : { setup: s, types: [] };
  }
  if (s.state === "DISPLACEMENT_QUALIFIED" && colour === d.direction) {
    return { setup: { ...s, displacement: extend(d, c) }, types: [] };
  }
  if (closesBeyond(d, c)) return { setup: null, types: ["SETUP_INVALIDATED"] };

  if (s.state === "DISPLACEMENT_QUALIFIED") {
    if (!isReversal) return { setup: s, types: [] };
    if (engine === "A") return { setup: { ...s, state: "CONFIRMED" }, types: ["REVERSAL_OBSERVED"] };
    return haAgrees
      ? { setup: { ...s, state: "CONFIRMED" }, types: ["REVERSAL_OBSERVED", "HA_CONFIRMATION"] }
      : { setup: { ...s, state: "AWAITING_HA" }, types: ["REVERSAL_OBSERVED"] };
  }

  const restarts = STRATEGY_CONFIGS[config].restartOn === "reversal" ? isReversal : colour === d.direction;
  if (restarts) return { setup: null, types: ["SETUP_RESTARTED"] };
  return haAgrees
    ? { setup: { ...s, state: "CONFIRMED" }, types: ["HA_CONFIRMATION"] }
    : { setup: s, types: [] };
}

/**
 * Feed one CLOSED candle. The last candle delivered twice is a no-op; anything else that is not newer throws, because
 * a correction needs a rebuild from the affected point (spec §6.4). Gaps are ingestion's job: this cannot see them.
 */
export function step(state: TrackerState, c: Candle): TrackerResult {
  const { last } = state;
  if (c.openTime === last?.openTime) {
    const same = c.open === last.open && c.high === last.high && c.low === last.low && c.close === last.close;
    if (same) return { state, events: [] };
    throw new CandleError(`candle ${c.openTime} was already processed with different prices`);
  }
  const ha = state.ha ? haNext(state.ha, c) : haSeed(c);

  const events: SetupEvent[] = [];
  const emit = (setupId: string, type: SetupEventType, displacement: Displacement) =>
    events.push({ id: `${setupId}:${type}`, setupId, type, displacement, candle: c, ha });

  const open: Setup[] = [];
  for (const s of state.open) {
    const { setup, types } = advance(s, c, ha, state);
    for (const type of types) emit(s.id, type, s.displacement);
    if (setup) open.push(setup);
  }

  const colour = direction(c.open, c.close);
  let run: TrackerState["run"];
  if (colour === "neutral") {
    // A doji breaks a run unless that run already qualified and its setup is still waiting for a reversal (U3).
    run = open.some((s) => s.state === "DISPLACEMENT_QUALIFIED") ? state.run : null;
  } else if (state.run?.displacement.direction === colour) {
    run = { count: state.run.count + 1, displacement: extend(state.run.displacement, c) };
  } else {
    const extreme = colour === "bullish" ? c.high : c.low;
    run = {
      count: 1,
      displacement: { direction: colour, startTime: c.openTime, endTime: c.openTime, extreme },
    };
  }
  if (run?.count === DISPLACEMENT_CANDLES && run !== state.run) {
    const { displacement } = run;
    const id = `${state.engine}:${state.config}:${displacement.direction}:${displacement.startTime}`;
    open.push({ id, state: "DISPLACEMENT_QUALIFIED", displacement });
    emit(id, "DISPLACEMENT_QUALIFIED", displacement);
  }

  return { state: { ...state, last: c, ha, run, open }, events };
}

/** Feed closed candles in order. Rebuilding state is `replay(initialState(...), everyCandle)`. */
export function replay(state: TrackerState, candles: readonly Candle[]): TrackerResult {
  const events: SetupEvent[] = [];
  for (const c of candles) {
    const r = step(state, c);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}
