# Experiment: both restart rules on real gold, January 2025 to 24 December 2026

**Question.** Does the first run's answer (`2026-12-25-ha-replay-xauusdm-m1.md`, Sep to Dec 2026) hold over two years?

**Answer.** Yes. Neither restart rule shows an edge, and neither beats taking every reversal. Average moves are close to
zero before the spread and negative after it at every checkpoint. No trend-removed result survives allowing for the 18
comparisons.

**The fresh part.** 1 Jan 2025 to 14 Sep 2026 had not been looked at when the first run was reported, so it is a fair
test of that run's one hopeful number: swing-back after 60 candles, -0.016 after spread. On the fresh part it was -0.290,
the worst of the 18.

## Method
Unchanged from the first run: same code, same measurements, same checkpoints. See that report for the definitions.

## Data
- MT5 "Export Bars", Exness demo, 701,376 M1 candles. It contains the first file's rows exactly.
- The recorded spread is a flat 0.160 from January 2025 to January 2026, then mostly 0.20 to 0.28. A year without
  movement suggests a stored typical value, not the spread actually quoted. The before-spread columns do not depend on it.
- 21 gaps are 30 minutes or shorter, plus one of 40 minutes on 28 Nov 2025; the rest are at least an hour. Nothing was
  filled in. The section that restarts at each gap reaches the same conclusion.

## Limits
- No exits exist in V1, so this is not profit. It measures price movement at fixed times after a signal.
- One spread per bar, no slippage, no commission, no swap. Real fills would be worse.
- All of this data has now been looked at. Tuning exits or filters on it needs newer candles as the sealed holdout.
- Counts and averages were matched by a separate Python implementation, on the full file and on the fresh part.

## Full period

- Data: 701376 M1 candles, 2025-01-01T23:05 to 2026-12-24T18:44 UTC, sha256 `473d72cf4ba871f4e3eed15dc15dbc935423bf3043b10e4ccecfef2eca3801df`
- Price: 2625.179 to 3636.682. Median spread 0.160. Gaps: 534
- Engine: setup-tracker-v1. Strict range level: 99.72%

### Continuous: setups carry over closed markets

#### What each rule did

| Engine | Reversals | Signals | Restarted | Died waiting | Same-candle signals | Median wait (candles) |
| --- | --- | --- | --- | --- | --- | --- |
| A: every reversal (baseline) | 42077 | 42077 (100.0%) | 0 | 0 | 42077 | 0 |
| B literal | 42077 | 9394 (22.3%) | 23867 | 8815 | 5570 | 0 |
| B swing-back | 42077 | 20905 (49.7%) | 14790 | 6381 | 5570 | 1 |

#### Average move after a signal, in dollars of gold price

| Engine | Candles later | n | Before spread | After spread | After spread, 95% range | Before spread, trend removed | Trend removed, 95% range | Trend removed, strict range | Up after spread | Median best | Median worst |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A: every reversal (baseline) | 1 | 42076 | -0.007 | -0.212 | -0.229 to -0.195 | -0.007 | -0.024 to 0.010 | -0.033 to 0.020 | 40.5% | 0.625 | 0.625 |
| A: every reversal (baseline) | 5 | 42076 | -0.009 | -0.213 | -0.250 to -0.178 | -0.009 | -0.045 to 0.026 | -0.070 to 0.047 | 45.8% | 1.434 | 1.479 |
| A: every reversal (baseline) | 10 | 42076 | 0.007 | -0.198 | -0.249 to -0.145 | 0.007 | -0.044 to 0.058 | -0.075 to 0.086 | 47.7% | 2.068 | 2.097 |
| A: every reversal (baseline) | 15 | 42076 | 0.012 | -0.192 | -0.254 to -0.131 | 0.013 | -0.049 to 0.073 | -0.089 to 0.113 | 48.3% | 2.552 | 2.595 |
| A: every reversal (baseline) | 30 | 42074 | 0.007 | -0.197 | -0.282 to -0.115 | 0.008 | -0.077 to 0.090 | -0.123 to 0.126 | 48.8% | 3.670 | 3.664 |
| A: every reversal (baseline) | 60 | 42073 | -0.043 | -0.248 | -0.370 to -0.128 | -0.043 | -0.166 to 0.076 | -0.237 to 0.126 | 49.1% | 5.305 | 5.303 |
| B literal | 1 | 9394 | -0.037 | -0.242 | -0.276 to -0.209 | -0.037 | -0.070 to -0.004 | -0.088 to 0.010 | 39.2% | 0.589 | 0.621 |
| B literal | 5 | 9394 | -0.034 | -0.239 | -0.314 to -0.160 | -0.034 | -0.108 to 0.045 | -0.152 to 0.087 | 44.7% | 1.356 | 1.443 |
| B literal | 10 | 9394 | -0.003 | -0.208 | -0.318 to -0.094 | -0.003 | -0.114 to 0.110 | -0.185 to 0.181 | 47.0% | 1.981 | 2.055 |
| B literal | 15 | 9394 | 0.003 | -0.202 | -0.343 to -0.053 | 0.002 | -0.139 to 0.151 | -0.231 to 0.227 | 47.7% | 2.470 | 2.547 |
| B literal | 30 | 9394 | 0.031 | -0.174 | -0.367 to 0.021 | 0.030 | -0.161 to 0.223 | -0.246 to 0.332 | 49.0% | 3.603 | 3.572 |
| B literal | 60 | 9394 | -0.025 | -0.229 | -0.483 to 0.016 | -0.027 | -0.280 to 0.218 | -0.390 to 0.363 | 49.1% | 5.228 | 5.246 |
| B swing-back | 1 | 20905 | -0.019 | -0.224 | -0.252 to -0.198 | -0.019 | -0.046 to 0.007 | -0.064 to 0.022 | 39.6% | 0.607 | 0.626 |
| B swing-back | 5 | 20905 | -0.013 | -0.217 | -0.274 to -0.163 | -0.013 | -0.069 to 0.042 | -0.103 to 0.066 | 45.1% | 1.405 | 1.459 |
| B swing-back | 10 | 20905 | -0.003 | -0.207 | -0.282 to -0.132 | -0.003 | -0.077 to 0.071 | -0.117 to 0.118 | 47.1% | 2.024 | 2.063 |
| B swing-back | 15 | 20905 | 0.031 | -0.174 | -0.256 to -0.081 | 0.031 | -0.052 to 0.123 | -0.094 to 0.171 | 47.2% | 2.488 | 2.558 |
| B swing-back | 30 | 20905 | 0.058 | -0.146 | -0.256 to -0.033 | 0.058 | -0.052 to 0.173 | -0.114 to 0.229 | 48.4% | 3.610 | 3.649 |
| B swing-back | 60 | 20904 | -0.048 | -0.252 | -0.408 to -0.092 | -0.048 | -0.204 to 0.110 | -0.297 to 0.188 | 48.8% | 5.302 | 5.333 |

#### Longs and shorts apart, 15 candles later

| Engine | Side | n | Before spread | After spread | Before spread, trend removed |
| --- | --- | --- | --- | --- | --- |
| A: every reversal (baseline) | long | 20880 | 0.019 | -0.186 | -0.000 |
| A: every reversal (baseline) | short | 21196 | 0.005 | -0.197 | 0.025 |
| B literal | long | 4835 | -0.018 | -0.225 | -0.038 |
| B literal | short | 4559 | 0.025 | -0.179 | 0.045 |
| B swing-back | long | 10518 | 0.020 | -0.186 | -0.000 |
| B swing-back | short | 10387 | 0.042 | -0.161 | 0.062 |

### Check: everything restarts at each gap

#### What each rule did

| Engine | Reversals | Signals | Restarted | Died waiting | Same-candle signals | Median wait (candles) |
| --- | --- | --- | --- | --- | --- | --- |
| A: every reversal (baseline) | 41950 | 41950 (100.0%) | 0 | 0 | 41950 | 0 |
| B literal | 41950 | 9336 (22.3%) | 23790 | 8789 | 5528 | 0 |
| B swing-back | 41950 | 20815 (49.6%) | 14741 | 6362 | 5528 | 1 |

#### Average move after a signal, in dollars of gold price

| Engine | Candles later | n | Before spread | After spread | After spread, 95% range | Before spread, trend removed | Trend removed, 95% range | Trend removed, strict range | Up after spread | Median best | Median worst |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A: every reversal (baseline) | 1 | 41918 | -0.009 | -0.213 | -0.231 to -0.196 | -0.009 | -0.026 to 0.008 | -0.035 to 0.017 | 40.5% | 0.625 | 0.625 |
| A: every reversal (baseline) | 5 | 41802 | -0.015 | -0.219 | -0.257 to -0.184 | -0.015 | -0.052 to 0.020 | -0.071 to 0.038 | 45.8% | 1.433 | 1.481 |
| A: every reversal (baseline) | 10 | 41670 | 0.005 | -0.199 | -0.250 to -0.146 | 0.005 | -0.045 to 0.057 | -0.068 to 0.081 | 47.7% | 2.067 | 2.098 |
| A: every reversal (baseline) | 15 | 41520 | 0.006 | -0.198 | -0.261 to -0.133 | 0.006 | -0.057 to 0.071 | -0.090 to 0.109 | 48.3% | 2.553 | 2.597 |
| A: every reversal (baseline) | 30 | 41072 | 0.013 | -0.191 | -0.273 to -0.108 | 0.013 | -0.069 to 0.095 | -0.116 to 0.133 | 48.7% | 3.680 | 3.679 |
| A: every reversal (baseline) | 60 | 40181 | -0.037 | -0.241 | -0.362 to -0.126 | -0.037 | -0.158 to 0.077 | -0.231 to 0.143 | 49.0% | 5.350 | 5.366 |
| B literal | 1 | 9331 | -0.039 | -0.243 | -0.277 to -0.209 | -0.039 | -0.071 to -0.005 | -0.092 to 0.012 | 39.1% | 0.589 | 0.622 |
| B literal | 5 | 9303 | -0.033 | -0.237 | -0.315 to -0.159 | -0.033 | -0.110 to 0.045 | -0.156 to 0.091 | 44.8% | 1.356 | 1.444 |
| B literal | 10 | 9273 | 0.007 | -0.197 | -0.317 to -0.081 | 0.007 | -0.114 to 0.122 | -0.178 to 0.183 | 47.1% | 1.979 | 2.057 |
| B literal | 15 | 9236 | -0.005 | -0.209 | -0.370 to -0.056 | -0.005 | -0.165 to 0.148 | -0.259 to 0.237 | 47.7% | 2.477 | 2.556 |
| B literal | 30 | 9130 | 0.033 | -0.171 | -0.378 to 0.036 | 0.033 | -0.174 to 0.241 | -0.276 to 0.373 | 48.9% | 3.619 | 3.591 |
| B literal | 60 | 8968 | -0.024 | -0.228 | -0.474 to 0.018 | -0.024 | -0.269 to 0.221 | -0.421 to 0.348 | 49.2% | 5.305 | 5.272 |
| B swing-back | 1 | 20804 | -0.022 | -0.226 | -0.253 to -0.199 | -0.022 | -0.048 to 0.004 | -0.065 to 0.017 | 39.6% | 0.607 | 0.627 |
| B swing-back | 5 | 20741 | -0.018 | -0.222 | -0.279 to -0.167 | -0.018 | -0.074 to 0.037 | -0.103 to 0.061 | 45.1% | 1.402 | 1.461 |
| B swing-back | 10 | 20687 | -0.002 | -0.206 | -0.275 to -0.133 | -0.002 | -0.071 to 0.071 | -0.114 to 0.108 | 47.0% | 2.022 | 2.066 |
| B swing-back | 15 | 20625 | 0.027 | -0.178 | -0.258 to -0.091 | 0.027 | -0.053 to 0.114 | -0.094 to 0.165 | 47.2% | 2.490 | 2.563 |
| B swing-back | 30 | 20385 | 0.058 | -0.147 | -0.257 to -0.032 | 0.058 | -0.053 to 0.173 | -0.105 to 0.224 | 48.3% | 3.616 | 3.664 |
| B swing-back | 60 | 19922 | -0.067 | -0.271 | -0.426 to -0.115 | -0.067 | -0.223 to 0.089 | -0.302 to 0.177 | 48.7% | 5.356 | 5.396 |

#### Longs and shorts apart, 15 candles later

| Engine | Side | n | Before spread | After spread | Before spread, trend removed |
| --- | --- | --- | --- | --- | --- |
| A: every reversal (baseline) | long | 20625 | 0.017 | -0.189 | 0.015 |
| A: every reversal (baseline) | short | 20895 | -0.004 | -0.206 | -0.002 |
| B literal | long | 4753 | -0.027 | -0.233 | -0.029 |
| B literal | short | 4483 | 0.019 | -0.184 | 0.021 |
| B swing-back | long | 10375 | 0.009 | -0.196 | 0.007 |
| B swing-back | short | 10250 | 0.045 | -0.159 | 0.047 |

## Fresh part only, to 14 Sep 2026

- Data: 601376 M1 candles, 2025-01-01T23:05 to 2026-09-14T23:38 UTC, sha256 `7f8855b20275df08fd18efbb46db6e28e863bfdadb22c9a6c484fd40caf8ac2f`
- Price: 2625.179 to 4290.207. Median spread 0.160. Gaps: 461
- Engine: setup-tracker-v1. Strict range level: 99.72%

### Continuous: setups carry over closed markets

#### What each rule did

| Engine | Reversals | Signals | Restarted | Died waiting | Same-candle signals | Median wait (candles) |
| --- | --- | --- | --- | --- | --- | --- |
| A: every reversal (baseline) | 36042 | 36042 (100.0%) | 0 | 0 | 36042 | 0 |
| B literal | 36042 | 8090 (22.4%) | 20404 | 7548 | 4760 | 0 |
| B swing-back | 36042 | 18000 (49.9%) | 12542 | 5500 | 4760 | 1 |

#### Average move after a signal, in dollars of gold price

| Engine | Candles later | n | Before spread | After spread | After spread, 95% range | Before spread, trend removed | Trend removed, 95% range | Trend removed, strict range | Up after spread | Median best | Median worst |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A: every reversal (baseline) | 1 | 36042 | -0.003 | -0.203 | -0.223 to -0.183 | -0.003 | -0.022 to 0.016 | -0.032 to 0.025 | 40.6% | 0.600 | 0.596 |
| A: every reversal (baseline) | 5 | 36042 | -0.002 | -0.202 | -0.242 to -0.163 | -0.001 | -0.041 to 0.036 | -0.063 to 0.053 | 45.9% | 1.385 | 1.425 |
| A: every reversal (baseline) | 10 | 36041 | 0.009 | -0.191 | -0.246 to -0.134 | 0.009 | -0.046 to 0.067 | -0.081 to 0.090 | 47.9% | 1.997 | 2.017 |
| A: every reversal (baseline) | 15 | 36041 | 0.002 | -0.198 | -0.265 to -0.131 | 0.002 | -0.064 to 0.069 | -0.097 to 0.100 | 48.4% | 2.469 | 2.491 |
| A: every reversal (baseline) | 30 | 36038 | -0.002 | -0.202 | -0.291 to -0.112 | -0.000 | -0.089 to 0.088 | -0.146 to 0.142 | 48.8% | 3.554 | 3.539 |
| A: every reversal (baseline) | 60 | 36037 | -0.061 | -0.261 | -0.390 to -0.132 | -0.059 | -0.187 to 0.071 | -0.280 to 0.146 | 49.0% | 5.125 | 5.141 |
| B literal | 1 | 8090 | -0.038 | -0.239 | -0.275 to -0.202 | -0.038 | -0.074 to -0.001 | -0.096 to 0.019 | 39.0% | 0.563 | 0.603 |
| B literal | 5 | 8090 | -0.028 | -0.229 | -0.314 to -0.142 | -0.028 | -0.113 to 0.058 | -0.161 to 0.104 | 45.1% | 1.314 | 1.384 |
| B literal | 10 | 8089 | -0.003 | -0.203 | -0.335 to -0.081 | -0.004 | -0.133 to 0.119 | -0.195 to 0.175 | 46.9% | 1.896 | 1.979 |
| B literal | 15 | 8089 | -0.019 | -0.219 | -0.387 to -0.056 | -0.020 | -0.188 to 0.144 | -0.296 to 0.213 | 47.5% | 2.386 | 2.456 |
| B literal | 30 | 8088 | 0.052 | -0.149 | -0.367 to 0.065 | 0.049 | -0.168 to 0.263 | -0.290 to 0.362 | 49.1% | 3.462 | 3.437 |
| B literal | 60 | 8088 | -0.001 | -0.202 | -0.483 to 0.087 | -0.006 | -0.288 to 0.281 | -0.444 to 0.420 | 49.0% | 5.008 | 5.066 |
| B swing-back | 1 | 18000 | -0.022 | -0.223 | -0.253 to -0.193 | -0.022 | -0.052 to 0.007 | -0.072 to 0.023 | 39.5% | 0.581 | 0.607 |
| B swing-back | 5 | 18000 | -0.017 | -0.217 | -0.279 to -0.160 | -0.017 | -0.078 to 0.040 | -0.110 to 0.069 | 45.1% | 1.356 | 1.406 |
| B swing-back | 10 | 17999 | -0.017 | -0.218 | -0.296 to -0.138 | -0.017 | -0.096 to 0.062 | -0.138 to 0.110 | 46.8% | 1.949 | 1.996 |
| B swing-back | 15 | 17999 | 0.014 | -0.186 | -0.275 to -0.090 | 0.014 | -0.074 to 0.110 | -0.120 to 0.165 | 47.1% | 2.401 | 2.470 |
| B swing-back | 30 | 17998 | 0.038 | -0.163 | -0.286 to -0.036 | 0.038 | -0.085 to 0.164 | -0.160 to 0.220 | 48.2% | 3.477 | 3.545 |
| B swing-back | 60 | 17998 | -0.090 | -0.290 | -0.463 to -0.121 | -0.090 | -0.262 to 0.079 | -0.351 to 0.161 | 48.4% | 5.084 | 5.195 |

#### Longs and shorts apart, 15 candles later

| Engine | Side | n | Before spread | After spread | Before spread, trend removed |
| --- | --- | --- | --- | --- | --- |
| A: every reversal (baseline) | long | 17724 | 0.018 | -0.184 | -0.022 |
| A: every reversal (baseline) | short | 18317 | -0.014 | -0.212 | 0.026 |
| B literal | long | 4165 | -0.021 | -0.223 | -0.060 |
| B literal | short | 3924 | -0.017 | -0.215 | 0.023 |
| B swing-back | long | 9007 | -0.001 | -0.203 | -0.041 |
| B swing-back | short | 8992 | 0.030 | -0.169 | 0.070 |

