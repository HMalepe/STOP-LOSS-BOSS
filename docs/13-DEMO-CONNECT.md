# 13: Connect Order Desk to an Exness demo account (first real-broker test)

Goal: run the real MetaApi path on a demo account with fake money, and answer the questions MockBroker can't (owner Q2).
Order Desk stays in `TRADING_MODE=demo`. It refuses a real account in this mode, and no order can touch real money.

## 1. Exness (you, 5 min)
- [ ] Exness Personal Area → Trading → open a new account → **MT5 · Demo · Standard**. Use USD, leverage 1:500 or lower, a deposit of about 10,000.
- [ ] Write down three things from the account card: the **MT5 login number**, the **server name** (looks like `Exness-MT5Trial…`), and the **password** you set. The password is for the MetaApi form only. Do not paste it in chat, in a file, or in an env var of this app.

## 2. MetaApi (you, 10 min)
- [ ] Sign in at the MetaApi dashboard and add an account: platform MT5, the login and server from step 1, the password from step 1. Choose **hedging** if it asks. Pick the region closest to the broker server.
- [ ] Wait until the account shows **DEPLOYED / CONNECTED**.
- [ ] Copy the **account id**, and create an **API token** with access to that account. Keep the token private: it is the only secret this app holds for the broker.
- [ ] Note the **region** string the account lives in.

## 3. Database
`TRADING_MODE=demo` refuses the embedded PGlite database. Use a real Postgres (Supabase project is the plan, docs/08).
- [ ] Create the project, copy the **pooled connection string** (server-side only), and apply `supabase/migrations/*` (0001 to 0005).

## 4. Environment (host or local `.env`, never committed)
```
TRADING_MODE=demo
METAAPI_TOKEN=…            # from step 2
METAAPI_ACCOUNT_ID=…       # from step 2
METAAPI_REGION=…           # from step 2
DATABASE_URL=postgres://…  # step 3
SESSION_SECRET=…           # 32+ random chars: openssl rand -hex 32
APP_ORIGIN=https://…       # the exact URL you open on your phone
TRUSTED_IP_HEADER=x-forwarded-for   # whatever your host sets (required outside mock)
# Order Desk limits (defaults shown): MAX_TOTAL_LOTS=5  MAX_RISK_PCT_PER_ACTION=2  MAX_ORDERS_PER_ACTION=100
# COMMISSION_PER_LOT=0       # Exness Standard has no commission; set it for Pro/Zero
# APP_MAGIC_PREFIX=7731      # tags every order this app places
```
- [ ] `pnpm seed:owner` in a real terminal (creates your login and TOTP; it reads the keyboard directly).
- [ ] Deploy, or run `pnpm build && pnpm start` and open `APP_ORIGIN` on the phone.

## 5. First-contact checks (in this order, stop at the first surprise)
1. [ ] Sign in. The badge says **DEMO** (amber). The desk shows the demo balance and a live price.
2. [ ] **Hedging check.** Preview a 2-order market batch. If the account is netting, entries are refused with the reason. That is correct and is the Q2 answer.
3. [ ] **Symbol names.** Note whether Exness calls it `EURUSD`, `XAUUSD`, or adds a suffix. The symbol picker only lists what the broker returns.
4. [ ] **Stop levels.** Place 2 orders at 0.01 lot with a stop of 150 points. Confirm each one shows its SL in MT5 (mobile or desktop terminal), and that the batch reads back as "Batch #N" under Cancel.
5. [ ] **Risk and margin numbers.** Compare "At risk" and "Margin" on the confirm sheet with MT5's own margin and tick value for that lot. They should agree to the cent. If not, stop and tell me: money maths is the #1 thing to check.
6. [ ] **Ladder:** 3 buy limits below the price, expiry Today. Check they appear as pending in MT5 with the expiry set. Cancel them from the app.
7. [ ] **Close-now:** open 5 small positions, hit Close all now. All gone, and the result says "done" only after the re-sweep.
8. [ ] **Kill switch:** halt, try an entry (must be refused), try close-now (must work), resume.

## 6. Things this run must record (feed back into docs/03 and docs/09)
- Hedging or netting, symbol names, min and step lot, stops level, and the real latency (the app doesn't log broker call times yet; the SRE review flagged that, so time a 10-order batch by hand for now).
- Whether a very large magic number (this app's batch tag) is accepted and returned unchanged on positions. This is the open "magic > 2^32" question.
- Whether a market order with SL and TP lands atomically, or whether the app's post-fill stop repair had to run.
- Any retcode the app did not expect.

## 7. Before any LIVE money (not part of this test)
- Two weeks on demo with daily use and zero unexplained failures (docs/08).
- The Phase 08 board-review must-fix items closed, including a fresh TOTP before live entries (owner Q3).
- `TRADING_MODE=live` **and** the per-account live switch in Settings, on a real account you deliberately chose.
