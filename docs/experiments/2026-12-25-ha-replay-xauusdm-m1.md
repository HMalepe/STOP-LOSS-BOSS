# Experiment: both restart rules on real gold, 14 Sep to 24 Dec 2026

**Question.** On real XAUUSDm M1 candles, how do the two restart rules behave, and does price move the signalled way?

**Answer.** They filter very differently, but neither shows an edge in this data. After the spread, the average move is
negative at every checkpoint for both rules and for the baseline. With the market's trend removed, no result is
distinguishable from zero once all 18 comparisons are allowed for.

## What was measured (fixed before the first run)
- Spec §8: enter at the open of the candle after the signal, read the close 1, 5, 10, 15, 30 and 60 candles in.
- MT5 bars are bid prices. The ask is bid plus the bar's own `<SPREAD>`: longs pay it at entry, shorts at the checkpoint.
- "Trend removed" subtracts the average move from every candle in the file. Gold fell about 15% over the period, which
  flatters shorts and hurts longs.
- Ranges come from resampling whole UTC days. The strict range shares 95% across all 18 comparisons.
- "Best" and "worst" are the furthest price went for and against the signal, before spread.

## Data
- MT5 "Export Bars", Exness demo. The file is not in the repo; the sha256 below identifies it.
- Times are UTC: the daily close moves from 21:00 to 22:00 when US clocks change on 1 November.
- 72 of the 73 gaps are daily, weekend or Thanksgiving closes. One is unexplained: 8 Dec, 19:19 to 19:24, six candles.
  Spec §6.4 says to backfill such a gap, which this file cannot do; nothing was filled in. The second section
  restarts everything at each gap, and the conclusion does not change.

## Limits
- No exits exist in V1, so this is not profit. It measures price movement at fixed times after a signal.
- About three months of one falling market. It cannot say how the rules do in a rising or quiet year.
- One spread per bar, no slippage, no commission, no swap. Real fills would be worse.
- This data has now been looked at, so it can't serve as the sealed holdout (spec §9) for tuning exits later.
- Counts and averages were matched by a separate Python implementation written from the rules.

Reproduce: `pnpm ha:replay <file.csv>`. Output:

## HA Reversal replay

- Data: 100000 M1 candles, 2026-09-14T23:39 to 2026-12-24T18:44 UTC, sha256 `8f0bb523b0cbbd4ee5e8b09bdfa05f8a0b5fae1a8eabeb6f688161bf091f6e87`
- Price: 4289.965 to 3636.682. Median spread 0.240. Gaps: 73
- Engine: setup-tracker-v1. Strict range level: 99.72%

### Continuous: setups carry over closed markets

#### What each rule did

| Engine | Reversals | Signals | Restarted | Died waiting | Same-candle signals | Median wait (candles) |
| --- | --- | --- | --- | --- | --- | --- |
| A: every reversal (baseline) | 6035 | 6035 (100.0%) | 0 | 0 | 6035 | 0 |
| B literal | 6035 | 1304 (21.6%) | 3463 | 1267 | 810 | 0 |
| B swing-back | 6035 | 2905 (48.1%) | 2248 | 881 | 810 | 1 |

#### Average move after a signal, in dollars of gold price

| Engine | Candles later | n | Before spread | After spread | After spread, 95% range | Before spread, trend removed | Trend removed, 95% range | Trend removed, strict range | Up after spread | Median best | Median worst |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A: every reversal (baseline) | 1 | 6034 | -0.034 | -0.264 | -0.297 to -0.231 | -0.033 | -0.067 to -0.000 | -0.086 to 0.019 | 40.1% | 0.771 | 0.796 |
| A: every reversal (baseline) | 5 | 6034 | -0.052 | -0.282 | -0.368 to -0.198 | -0.051 | -0.137 to 0.034 | -0.179 to 0.077 | 45.5% | 1.740 | 1.819 |
| A: every reversal (baseline) | 10 | 6034 | -0.006 | -0.236 | -0.354 to -0.121 | -0.003 | -0.119 to 0.111 | -0.180 to 0.174 | 46.6% | 2.495 | 2.569 |
| A: every reversal (baseline) | 15 | 6034 | 0.076 | -0.154 | -0.298 to -0.004 | 0.081 | -0.063 to 0.229 | -0.139 to 0.297 | 48.0% | 3.062 | 3.156 |
| A: every reversal (baseline) | 30 | 6032 | 0.063 | -0.167 | -0.356 to 0.024 | 0.072 | -0.117 to 0.262 | -0.212 to 0.363 | 48.9% | 4.416 | 4.464 |
| A: every reversal (baseline) | 60 | 6031 | 0.067 | -0.162 | -0.423 to 0.093 | 0.086 | -0.177 to 0.342 | -0.313 to 0.436 | 49.7% | 6.448 | 6.273 |
| B literal | 1 | 1304 | -0.035 | -0.266 | -0.345 to -0.186 | -0.035 | -0.114 to 0.045 | -0.164 to 0.078 | 40.0% | 0.745 | 0.730 |
| B literal | 5 | 1304 | -0.072 | -0.302 | -0.467 to -0.141 | -0.071 | -0.234 to 0.091 | -0.331 to 0.170 | 42.5% | 1.669 | 1.819 |
| B literal | 10 | 1304 | -0.003 | -0.234 | -0.471 to -0.009 | -0.002 | -0.237 to 0.221 | -0.357 to 0.342 | 48.0% | 2.421 | 2.586 |
| B literal | 15 | 1304 | 0.134 | -0.096 | -0.382 to 0.180 | 0.137 | -0.149 to 0.411 | -0.298 to 0.540 | 48.7% | 2.991 | 3.129 |
| B literal | 30 | 1304 | -0.096 | -0.326 | -0.693 to 0.046 | -0.090 | -0.455 to 0.280 | -0.638 to 0.500 | 48.5% | 4.350 | 4.361 |
| B literal | 60 | 1304 | -0.168 | -0.398 | -0.957 to 0.120 | -0.157 | -0.715 to 0.362 | -0.968 to 0.662 | 49.8% | 6.415 | 6.376 |
| B swing-back | 1 | 2905 | -0.002 | -0.232 | -0.278 to -0.184 | -0.002 | -0.048 to 0.047 | -0.072 to 0.076 | 40.6% | 0.770 | 0.773 |
| B swing-back | 5 | 2905 | 0.012 | -0.218 | -0.347 to -0.087 | 0.014 | -0.116 to 0.144 | -0.193 to 0.208 | 45.3% | 1.741 | 1.759 |
| B swing-back | 10 | 2905 | 0.085 | -0.145 | -0.288 to 0.005 | 0.088 | -0.056 to 0.238 | -0.121 to 0.327 | 48.7% | 2.520 | 2.514 |
| B swing-back | 15 | 2905 | 0.133 | -0.097 | -0.281 to 0.091 | 0.137 | -0.045 to 0.324 | -0.140 to 0.438 | 48.1% | 3.081 | 3.078 |
| B swing-back | 30 | 2905 | 0.185 | -0.045 | -0.271 to 0.188 | 0.193 | -0.032 to 0.426 | -0.161 to 0.550 | 49.6% | 4.442 | 4.443 |
| B swing-back | 60 | 2904 | 0.214 | -0.016 | -0.375 to 0.332 | 0.230 | -0.128 to 0.576 | -0.309 to 0.745 | 51.5% | 6.637 | 6.193 |

#### Longs and shorts apart, 15 candles later

| Engine | Side | n | Before spread | After spread | Before spread, trend removed |
| --- | --- | --- | --- | --- | --- |
| A: every reversal (baseline) | long | 3156 | 0.029 | -0.201 | 0.127 |
| A: every reversal (baseline) | short | 2878 | 0.128 | -0.103 | 0.030 |
| B literal | long | 670 | -0.003 | -0.233 | 0.094 |
| B literal | short | 634 | 0.279 | 0.048 | 0.182 |
| B swing-back | long | 1511 | 0.146 | -0.084 | 0.243 |
| B swing-back | short | 1394 | 0.118 | -0.112 | 0.021 |

### Check: everything restarts at each gap

#### What each rule did

| Engine | Reversals | Signals | Restarted | Died waiting | Same-candle signals | Median wait (candles) |
| --- | --- | --- | --- | --- | --- | --- |
| A: every reversal (baseline) | 6019 | 6019 (100.0%) | 0 | 0 | 6019 | 0 |
| B literal | 6019 | 1299 (21.6%) | 3451 | 1261 | 807 | 0 |
| B swing-back | 6019 | 2898 (48.1%) | 2238 | 875 | 807 | 1 |

#### Average move after a signal, in dollars of gold price

| Engine | Candles later | n | Before spread | After spread | After spread, 95% range | Before spread, trend removed | Trend removed, 95% range | Trend removed, strict range | Up after spread | Median best | Median worst |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A: every reversal (baseline) | 1 | 6011 | -0.034 | -0.264 | -0.297 to -0.232 | -0.034 | -0.067 to -0.001 | -0.087 to 0.018 | 40.0% | 0.772 | 0.795 |
| A: every reversal (baseline) | 5 | 5992 | -0.053 | -0.283 | -0.371 to -0.198 | -0.052 | -0.139 to 0.034 | -0.182 to 0.079 | 45.5% | 1.740 | 1.816 |
| A: every reversal (baseline) | 10 | 5973 | -0.008 | -0.238 | -0.355 to -0.125 | -0.004 | -0.121 to 0.110 | -0.180 to 0.175 | 46.5% | 2.497 | 2.582 |
| A: every reversal (baseline) | 15 | 5955 | 0.071 | -0.159 | -0.303 to -0.010 | 0.077 | -0.068 to 0.225 | -0.142 to 0.296 | 47.9% | 3.067 | 3.168 |
| A: every reversal (baseline) | 30 | 5886 | 0.057 | -0.173 | -0.368 to 0.022 | 0.070 | -0.124 to 0.265 | -0.216 to 0.378 | 48.8% | 4.419 | 4.486 |
| A: every reversal (baseline) | 60 | 5759 | 0.063 | -0.167 | -0.431 to 0.087 | 0.088 | -0.179 to 0.344 | -0.296 to 0.460 | 49.6% | 6.509 | 6.360 |
| B literal | 1 | 1298 | -0.038 | -0.268 | -0.347 to -0.190 | -0.038 | -0.116 to 0.042 | -0.166 to 0.074 | 39.8% | 0.745 | 0.732 |
| B literal | 5 | 1289 | -0.060 | -0.291 | -0.456 to -0.126 | -0.059 | -0.225 to 0.104 | -0.324 to 0.185 | 42.5% | 1.663 | 1.816 |
| B literal | 10 | 1282 | 0.025 | -0.206 | -0.441 to 0.022 | 0.027 | -0.204 to 0.255 | -0.325 to 0.368 | 48.0% | 2.421 | 2.586 |
| B literal | 15 | 1277 | 0.156 | -0.074 | -0.358 to 0.202 | 0.161 | -0.123 to 0.436 | -0.273 to 0.578 | 48.8% | 3.026 | 3.145 |
| B literal | 30 | 1264 | -0.076 | -0.307 | -0.675 to 0.069 | -0.067 | -0.437 to 0.308 | -0.612 to 0.531 | 48.6% | 4.365 | 4.365 |
| B literal | 60 | 1241 | -0.151 | -0.381 | -0.971 to 0.173 | -0.130 | -0.723 to 0.425 | -0.995 to 0.748 | 50.0% | 6.474 | 6.388 |
| B swing-back | 1 | 2897 | -0.003 | -0.233 | -0.279 to -0.185 | -0.002 | -0.049 to 0.046 | -0.072 to 0.076 | 40.6% | 0.771 | 0.775 |
| B swing-back | 5 | 2886 | 0.011 | -0.219 | -0.348 to -0.090 | 0.012 | -0.116 to 0.142 | -0.192 to 0.203 | 45.3% | 1.741 | 1.761 |
| B swing-back | 10 | 2881 | 0.085 | -0.145 | -0.287 to 0.003 | 0.088 | -0.054 to 0.239 | -0.116 to 0.326 | 48.7% | 2.525 | 2.514 |
| B swing-back | 15 | 2874 | 0.126 | -0.104 | -0.286 to 0.081 | 0.131 | -0.051 to 0.317 | -0.144 to 0.430 | 48.0% | 3.093 | 3.086 |
| B swing-back | 30 | 2833 | 0.182 | -0.047 | -0.282 to 0.189 | 0.193 | -0.039 to 0.429 | -0.164 to 0.558 | 49.6% | 4.452 | 4.459 |
| B swing-back | 60 | 2773 | 0.148 | -0.082 | -0.476 to 0.293 | 0.169 | -0.222 to 0.542 | -0.442 to 0.723 | 51.2% | 6.709 | 6.287 |

#### Longs and shorts apart, 15 candles later

| Engine | Side | n | Before spread | After spread | Before spread, trend removed |
| --- | --- | --- | --- | --- | --- |
| A: every reversal (baseline) | long | 3130 | 0.017 | -0.213 | 0.139 |
| A: every reversal (baseline) | short | 2825 | 0.130 | -0.100 | 0.008 |
| B literal | long | 662 | -0.033 | -0.263 | 0.089 |
| B literal | short | 615 | 0.360 | 0.129 | 0.238 |
| B swing-back | long | 1497 | 0.134 | -0.095 | 0.256 |
| B swing-back | short | 1377 | 0.116 | -0.114 | -0.006 |
