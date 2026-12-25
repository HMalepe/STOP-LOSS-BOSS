# Results: well-known gold strategies

Plan, committed before any result: `2026-12-25-gold-edge-plan.md`. The code was committed before the final period was
opened, and the final period was tested once.

**No strategy held up.** 360 versions of seven types were tried, 3 reached the final period, and every final range
includes zero. With the HA search that makes 1,512 versions and 6 finalists.

**What repeats.** Three finalists across the two searches were positive in all three periods and trade in the direction
price is already moving. Mean R after spread, with trades in brackets:

| Lead | 2025 | Jan to Jun 2026 | Jul to Dec 2026 |
|---|---|---|---|
| M15 pullback: 5+ big run with the trend, first opposite candle, trade with the run, 1R stop, 3R target | 0.123 (327) | 0.280 (149) | 0.210 (162) |
| H1 RSI(14) crosses above 70 or below 30 with the 200-bar trend, follow it, 2 ATR stop, 1R target | 0.134 (125) | 0.167 (69) | 0.146 (60) |
| H1 close beyond the last 55 bars, follow it, 3 ATR stop, 3R target | 0.321 (94) | 0.541 (44) | 0.067 (49) |

The first two columns helped choose these, so they flatter them. Only the last column is a test, and it proves nothing
alone. The leads also overlap: they are three ways of following the same trends, not three independent confirmations.

The other finalists failed: M5 HA with the trend, and the 08:20 NY opening range, were negative in the final period. M5 B
literal was positive in all three but had 59 final trades and trades against the trend; it is not carried forward.

## Next test, fixed now
These three versions, unchanged, on XAUUSDm M1 candles from before January 2025. A lead holds up if its 98.3%
day-bootstrap range (95% shared across 3) is above zero. No further versions are tried on 2025 or 2026 data first.

## Limits
- One spread per bar, no slippage, commission or swap. The H1 leads can be held for days, so swap matters for them.
- Before the final run, a bug was found by the Python cross-check and fixed: the RSI trend filter counted a missing
  200-bar average as a downtrend. The fix changed one finalist, chosen by the same rule.
- A separate Python implementation matched the trades, means and t-statistics of all three finalists in all periods.

Reproduce: `pnpm edge:search <m1.csv> --final`.

## Search output

- Versions: 360, of which 284 had 60+ trades in the search period
- Versions with a positive average in the search period: 161
- Best search t-statistic: 2.80. Luck alone: median best 2.61, 95th percentile 3.45

### Top 20 from the search period, then the check period (R per trade after spread)

| Version | Search n | mean R | t | Check n | mean R | t |
| --- | --- | --- | --- | --- | --- | --- |
| Channel breakout, H1, 20 bars, stop 3 ATR, no target, normal side | 104 | 0.547 | 2.80 | 49 | 0.454 | 1.76 |
| Time of day, 18:00-03:00 NY, any trend, buy | 231 | 0.054 | 2.24 | 123 | 0.004 | 0.12 |
| Channel breakout, H1, 55 bars, stop 3 ATR, no target, normal side | 82 | 0.455 | 2.19 | 36 | 0.652 | 1.64 |
| Opening range, 08:00 London, 30 min, target 1R, any trend, normal side | 229 | 0.140 | 2.15 | 124 | -0.129 | -1.44 |
| Channel breakout, H1, 55 bars, stop 2 ATR, no target, normal side | 91 | 0.561 | 2.14 | 43 | 0.566 | 1.14 |
| Channel breakout, H1, 20 bars, stop 3 ATR, target 3R, normal side | 121 | 0.297 | 2.12 | 58 | 0.488 | 2.11 |
| Channel breakout, H1, 55 bars, stop 3 ATR, target 3R, normal side | 94 | 0.321 | 1.98 | 44 | 0.541 | 2.18 |
| Channel breakout, H1, 20 bars, stop 2 ATR, no target, normal side | 132 | 0.408 | 1.81 | 60 | 0.447 | 1.46 |
| RSI extreme, M60, RSI(14) 30/70, with trend, stop 2 ATR, target 1R, all hours, opposite side | 125 | 0.134 | 1.76 | 69 | 0.167 | 1.53 |
| RSI extreme, M15, RSI(2) 10/90, with trend, stop 2 ATR, target 1R, 18:00-03:00 NY, opposite side | 584 | 0.067 | 1.73 | 282 | 0.017 | 0.30 |
| Time of day, 12:00-16:45 NY, with trend, buy | 185 | 0.026 | 1.64 | 58 | 0.019 | 0.42 |
| RSI extreme, M60, RSI(2) 10/90, with trend, stop 2 ATR, target 1R, all hours, normal side | 228 | 0.093 | 1.63 | 114 | -0.063 | -0.83 |
| Opening range, 08:00 London, 30 min, target 1R, with trend, normal side | 129 | 0.141 | 1.62 | 66 | -0.061 | -0.49 |
| Time of day, 18:00-03:00 NY, with trend, buy | 178 | 0.045 | 1.59 | 54 | 0.030 | 0.49 |
| Time of day, 12:00-16:45 NY, any trend, buy | 238 | 0.021 | 1.57 | 127 | -0.009 | -0.33 |
| Opening range, 08:00 London, 15 min, target 2R, with trend, normal side | 126 | 0.205 | 1.57 | 70 | -0.186 | -1.16 |
| Average cross, M15, 50/200, stop 2 ATR, no target, normal side | 124 | 0.465 | 1.56 | 67 | -0.516 | -2.34 |
| Opening range, 08:20 NY, 30 min, target 2R, any trend, normal side | 236 | 0.134 | 1.55 | 126 | 0.032 | 0.27 |
| Opening range, 08:20 NY, 30 min, no target, with trend, normal side | 133 | 0.248 | 1.54 | 68 | 0.141 | 0.63 |
| Channel breakout, H1, 55 bars, stop 2 ATR, target 3R, normal side | 121 | 0.247 | 1.52 | 60 | 0.224 | 0.98 |

### Finalists

- Channel breakout, H1, 55 bars, stop 3 ATR, target 3R, normal side
- RSI extreme, M60, RSI(14) 30/70, with trend, stop 2 ATR, target 1R, all hours, opposite side
- Opening range, 08:20 NY, 30 min, no target, with trend, normal side

### Final period, tested once

| Version | n | mean R | t | 99.2% range | mean R at double spread |
| --- | --- | --- | --- | --- | --- |
| Channel breakout, H1, 55 bars, stop 3 ATR, target 3R, normal side | 49 | 0.067 | 0.31 | -0.471 to 0.669 | 0.066 |
| RSI extreme, M60, RSI(14) 30/70, with trend, stop 2 ATR, target 1R, all hours, opposite side | 60 | 0.146 | 1.35 | -0.154 to 0.426 | 0.144 |
| Opening range, 08:20 NY, 30 min, no target, with trend, normal side | 72 | -0.201 | -1.40 | -0.565 to 0.193 | -0.210 |
