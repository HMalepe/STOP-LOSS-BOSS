# Plan: does any well-known gold strategy have an edge?

Written and committed before any of these was run. Paper-only. The candle rules, fills and costs are those of
`2026-12-25-ha-m5-m15-plan.md`: walked on M1, stop first when a minute touches both, gaps fill at the open, recorded
spread.

## Strategy types: 360 versions
New York time (NY) follows US clock changes. A trading day runs from 18:00 NY to 17:00 NY. "Trend" is the side of the
average of the last 20 completed daily closes. Every type is also tried on the opposite side, so a strategy that loses
reliably would show up too.

| Type | Entry | Stop (1R) | Settings | Versions |
|---|---|---|---|---|
| Opening range breakout | first M1 close outside the range, within 3 hours | range height | open 08:00 London, 08:20 NY, 09:30 NY; range 15, 30, 60 min; target 1R, 2R, none; trend any, with; out by 16:00 NY | 108 |
| Channel breakout | close beyond the last 20 or 55 bars | 2 or 3 ATR | H1, H4; target none, 3R; out after 72 bars | 32 |
| Moving average cross | 20/100 or 50/200 | 2 or 4 ATR | M15, H1, H4; target none, 3R; out after 200 bars | 48 |
| RSI extremes | RSI(2) past 10/90 or RSI(14) past 30/70 | 2 or 4 ATR | M15, H1; 200-bar trend any, with; target 1R, none; all hours or 18:00 to 03:00 NY; out after 12 bars | 128 |
| Time of day | buy at 18:00, 03:00, 08:20 or 12:00 NY, sell at the next of those (last one 16:45) | none; R is the 14-day ATR | trend any, with | 16 |
| Daily range breakout | M1 close 0.3, 0.5 or 0.7 of yesterday's range from today's open | that distance | target 2R, none; trend any, with; out by 16:45 NY | 24 |
| First half hour | direction of 08:20 to 08:50 traded 13:00 to 13:30 NY; 09:30 to 10:00 traded 15:30 to 16:00 NY | none; R is the 14-day ATR | | 4 |

## Choosing
Same three periods. Indicators may look back up to 90 days before a period starts, but no trade enters before it.

1. Search 2025: at least 60 trades; top 20 by day-clustered t-statistic.
2. Check January to June 2026: at least 25 trades, positive mean; at most 3 finalists, each a different type.
3. Final, July to 24 December 2026, once. This is the second search to use the final period, so 6 finalists will have
   been tested on it in all. A finalist holds up only if its 99.17% range (95% shared across 6) is above zero.
