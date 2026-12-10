import { describe, expect, it } from "vitest";
import { entryRows, money, planSentence } from "@/ui/logic";
import {
  cancelBody,
  ladderBody,
  marketBody,
  marketPreset,
  parseDecimal,
  parseWhole,
  type Built,
  type LadderForm,
  type MarketForm,
} from "@/ui/orderForms";

const market: MarketForm = {
  side: "BUY",
  count: "20",
  volume: "0,05",
  slPoints: "150",
  tpPoints: "",
  noStop: false,
};
const ladder: LadderForm = {
  type: "BUY_LIMIT",
  from: "1.0800",
  to: "1.0700",
  spacing: "levels",
  levels: "10",
  stepPoints: "",
  lots: "flat",
  volume: "0.05",
  start: "",
  end: "",
  slPoints: "200",
  tpPoints: "400",
  noStop: false,
  expiry: "DAY",
  expiryAt: "",
};
const msg = (b: Built) => (b.ok ? "" : b.message);

describe("parsing", () => {
  it("decimals accept a comma, whole numbers refuse everything else", () => {
    expect(parseDecimal("0,05")).toBe(0.05);
    expect(parseDecimal(" 1.5 ")).toBe(1.5);
    for (const t of ["", "0", "-1", "1e3", "abc", "1.2.3"]) expect(parseDecimal(t)).toBeNull();
    expect(parseWhole("12")).toBe(12);
    for (const t of ["", "0", "1.5", "-2", "1e3", "x"]) expect(parseWhole(t)).toBeNull();
  });
});

describe("market form", () => {
  it("builds the request with points stops; the comma lot is read as a decimal", () => {
    expect(marketBody("EURUSD", market)).toEqual({
      ok: true,
      body: {
        action: "market",
        symbol: "EURUSD",
        side: "BUY",
        count: 20,
        volume: 0.05,
        sl: { mode: "points", points: 150 },
      },
    });
  });
  it("an empty stop is refused unless No stop was switched on on purpose; then (and only then) noStop is sent", () => {
    expect(msg(marketBody("EURUSD", { ...market, slPoints: "" }))).toMatch(/No stop/);
    const r = marketBody("EURUSD", { ...market, slPoints: "", noStop: true });
    expect(r.ok && r.body).toMatchObject({ noStop: true });
    expect(r.ok && "sl" in r.body).toBe(false);
  });
  it("a typed stop wins over a stale No-stop switch (noStop is never sent with a stop)", () => {
    const r = marketBody("EURUSD", { ...market, noStop: true });
    expect(r.ok && "noStop" in r.body).toBe(false);
  });
  it("includes TP when given; rejects junk fields with a plain message", () => {
    const r = marketBody("EURUSD", { ...market, tpPoints: "300" });
    expect(r.ok && r.body).toMatchObject({ tp: { mode: "points", points: 300 } });
    expect(msg(marketBody("X", { ...market, count: "0" }))).toMatch(/How many/);
    expect(msg(marketBody("X", { ...market, volume: "" }))).toMatch(/lot size/);
    expect(msg(marketBody("X", { ...market, slPoints: "1.5" }))).toMatch(/Stop loss/);
    expect(msg(marketBody("X", { ...market, tpPoints: "-3" }))).toMatch(/Take profit/);
  });
});

describe("ladder form", () => {
  it("builds levels + flat lots + DAY expiry", () => {
    expect(ladderBody("EURUSD", ladder)).toEqual({
      ok: true,
      body: {
        action: "ladder",
        symbol: "EURUSD",
        type: "BUY_LIMIT",
        from: 1.08,
        to: 1.07,
        spacing: { kind: "levels", levels: 10 },
        lots: { kind: "flat", volume: 0.05 },
        expiry: { type: "DAY" },
        slPoints: 200,
        tpPoints: 400,
      },
    });
  });
  it("step spacing, scaled lots, GTC", () => {
    const r = ladderBody("EURUSD", {
      ...ladder,
      spacing: "step",
      stepPoints: "25",
      lots: "scaled",
      start: "0.01",
      end: "0.1",
      expiry: "GTC",
    });
    expect(r.ok && r.body).toMatchObject({
      spacing: { kind: "step", stepPoints: 25 },
      lots: { kind: "scaled", start: 0.01, end: 0.1 },
      expiry: { type: "GTC" },
    });
  });
  it("a specific expiry is sent as an ISO instant; a blank or bad date is refused", () => {
    const r = ladderBody("EURUSD", { ...ladder, expiry: "SPECIFIED", expiryAt: "2030-01-02T03:04" });
    expect(r.ok && (r.body.expiry as { time: string }).time).toBe(new Date("2030-01-02T03:04").toISOString());
    expect(msg(ladderBody("X", { ...ladder, expiry: "SPECIFIED", expiryAt: "" }))).toMatch(/expire/);
    expect(msg(ladderBody("X", { ...ladder, expiry: "SPECIFIED", expiryAt: "nope" }))).toMatch(/expire/);
  });
  it("needs a stop or an explicit No stop, and valid prices, levels, step and lots", () => {
    expect(msg(ladderBody("X", { ...ladder, slPoints: "" }))).toMatch(/No stop/);
    const r = ladderBody("X", { ...ladder, slPoints: "", noStop: true });
    expect(r.ok && r.body).toMatchObject({ noStop: true });
    expect(msg(ladderBody("X", { ...ladder, from: "" }))).toMatch(/both prices/);
    expect(msg(ladderBody("X", { ...ladder, levels: "0" }))).toMatch(/levels/);
    expect(msg(ladderBody("X", { ...ladder, spacing: "step", stepPoints: "" }))).toMatch(/Step/);
    expect(msg(ladderBody("X", { ...ladder, volume: "" }))).toMatch(/lot size/);
    expect(msg(ladderBody("X", { ...ladder, lots: "scaled", start: "0.01", end: "" }))).toMatch(
      /first and last/,
    );
    expect(msg(ladderBody("X", { ...ladder, slPoints: "x" }))).toMatch(/Stop loss/);
    expect(msg(ladderBody("X", { ...ladder, tpPoints: "x" }))).toMatch(/Take profit/);
  });
});

describe("cancel form", () => {
  it("a batch, or everything pending on the symbol", () => {
    expect(cancelBody("EURUSD", "ALL", 12)).toEqual({
      ok: true,
      body: { action: "cancel", filter: { symbol: "EURUSD", side: "ALL", batch: 12 } },
    });
    expect(cancelBody("EURUSD", "BUY", null)).toEqual({
      ok: true,
      body: { action: "cancel", filter: { symbol: "EURUSD", side: "BUY" } },
    });
  });
});

describe("sentences and sheet rows", () => {
  const base = { symbol: "EURUSD", breakdown: { buys: 0, sells: 0 } };
  it("market, ladder, cancel read as plain English", () => {
    expect(
      planSentence(
        { ...base, action: "market", count: 20, entry: { side: "SELL", totalLots: 1 } },
        { action: "market" },
      ),
    ).toBe("Sell 20 EURUSD orders at market, 1 lots in total.");
    expect(
      planSentence(
        { ...base, action: "ladder", count: 1, entry: { side: "BUY", totalLots: 0.05 } },
        { action: "ladder", type: "BUY_LIMIT", from: "1.08", to: "1.07" },
      ),
    ).toBe("Place 1 BUY LIMIT order on EURUSD, 1.08 to 1.07, 0.05 lots in total.");
    expect(planSentence({ ...base, action: "cancel", count: 8 }, { action: "cancel" })).toBe(
      "8 pending EURUSD orders will be cancelled. Open positions are not touched.",
    );
    expect(planSentence({ ...base, action: "market", count: 2 }, { action: "market" })).toBe(
      "Buy 2 EURUSD orders at market.",
    );
  });
  const e = {
    side: "BUY" as const,
    totalLots: 1.0000001,
    risk: { total: 125.5, pctOfEquity: 1.234 },
    margin: { required: 300, freeMargin: 1000 },
    spread: { nowPoints: 12, normalPoints: 10 },
    expiry: { type: "DAY" as const },
    batchSeq: 7,
  };
  it("rows: money at risk, margin vs free, spread, expiry, batch", () => {
    const rows = entryRows({ ...base, action: "market", count: 5, entry: e }, "USD");
    expect(rows).toEqual([
      { label: "Orders", value: "5" },
      { label: "Total lots", value: "1" },
      { label: "At risk", value: "125.50 USD · 1.2%", tone: "down" },
      { label: "Margin", value: "300.00 USD of 1,000.00 USD free" },
      { label: "Spread", value: "12 pts (normal 10)" },
      { label: "Expires", value: "End of day" },
      { label: "Batch", value: "#7" },
    ]);
  });
  it("unknown risk is Unlimited in amber; margin over free and GTC are amber; no history means no 'normal'", () => {
    const rows = entryRows(
      {
        ...base,
        action: "ladder",
        count: 2,
        entry: {
          ...e,
          risk: { total: null, pctOfEquity: null },
          margin: { required: 2000, freeMargin: 1000 },
          spread: { nowPoints: 9, normalPoints: null },
          expiry: { type: "GTC" },
        },
      },
      "USD",
    );
    expect(rows.find((r) => r.label === "At risk")).toEqual({
      label: "At risk",
      value: "Unlimited",
      tone: "warn",
    });
    expect(rows.find((r) => r.label === "Margin")?.tone).toBe("warn");
    expect(rows.find((r) => r.label === "Spread")?.value).toBe("9 pts");
    expect(rows.find((r) => r.label === "Expires")).toEqual({
      label: "Expires",
      value: "Never (GTC)",
      tone: "warn",
    });
  });
  it("risk without a percentage and a specified expiry; no entry → no rows", () => {
    const rows = entryRows(
      {
        ...base,
        action: "ladder",
        count: 1,
        entry: {
          ...e,
          risk: { total: 10, pctOfEquity: null },
          expiry: { type: "SPECIFIED", time: "2030-01-01T00:00:00.000Z" },
        },
      },
      "EUR",
    );
    expect(rows.find((r) => r.label === "At risk")?.value).toBe("10.00 EUR");
    expect(rows.find((r) => r.label === "Expires")?.value).toBe("2030-01-01T00:00:00.000Z");
    expect(entryRows({ ...base, action: "cancel", count: 1 }, "USD")).toEqual([]);
    expect(money(1234.5, "USD")).toBe("1,234.50 USD");
  });
});

describe("market preset (R9.6)", () => {
  it("saves exactly what would be previewed, as a pinned market recipe with no action key", () => {
    const r = marketPreset("EURUSD", "  Scalp  ", market);
    expect(r).toEqual({
      ok: true,
      body: {
        name: "Scalp",
        pinned: true,
        recipe: {
          kind: "market",
          symbol: "EURUSD",
          side: "BUY",
          count: 20,
          volume: 0.05,
          sl: { mode: "points", points: 150 },
        },
      },
    });
  });
  it("needs a name, and refuses whatever a preview would refuse (no silent stop-less preset)", () => {
    expect(msg(marketPreset("EURUSD", "  ", market))).toMatch(/name/);
    expect(msg(marketPreset("EURUSD", "x", { ...market, slPoints: "" }))).toMatch(/No stop/);
    const noStop = marketPreset("EURUSD", "x", { ...market, slPoints: "", noStop: true });
    expect(noStop.ok && (noStop.body.recipe as { noStop: boolean }).noStop).toBe(true);
  });
});
