# Gold forward trial

[Dashboard](https://971jawad.github.io/gold-paper/) · [Runs](https://github.com/971jawad/971jawad.github.io/actions/workflows/gold-paper.yml) · [Current ledger](https://github.com/971jawad/971jawad.github.io/blob/gold-ledger/ledger.json)

Paper simulation only. The browser can be closed. The GitHub Actions workflow reads public market data and writes a separate versioned ledger on the gold-ledger branch. There are no broker credentials or broker orders. The trial starts December 18, 2026 at 00:00 UTC. Earlier data warm the indicators. Neither paper book inherits backtest gains.

## Interpreting the dashboard

* **Fresh quotes** measures execution under real sampling delays. After a signal is computed, a new Gold API XAU/USD spot observation must be dated strictly after detection, at least five minutes after the decision and less than 90 minutes after the decision. A quote over 90 seconds old at retrieval is rejected. The first qualifying sample sets the simulated entry. Stops use the first observed price through the level. The time exit uses the first sample at or beyond the deadline. Missing samples can cause late exits, missed stops and even overnight exposure. The extension test requires a sample in the last five minutes before the deadline. The displayed browser quote updates independently and never trades.
* **Delayed 5m replay** measures the same signals under the historical bar convention. It simulates the open five minutes after the decision. The entry bar is processed only once complete. Stored decision and detection times show when the signal could actually be computed. Bars triggering stops use the worse of the stop and open. Logged close times for intrabar stops represent the end of the bar. A missing bar after entry charges the active stop. Missing entry bars are skipped. This is a retrospective fill calculation on forward dates. It cannot prove that those prices were available when the program ran.

Each starts with its own simulated USD 100,000. Quantity in ounces is the smaller of equity divided by entry and 0.0025 times equity divided by stop distance. Costs are 0.0004 times entry plus exit notional, including for marks. Drawdown uses observations in each book. No explicit additional slippage, overnight financing, lot rounding, depth, margin or prop-firm limits. Net R divides net P&L by initial stop risk. Do not add the accounts.

## Frozen decisions

The exported 2026 models and analogue libraries use training timestamps before December 30, 2025. They stay fixed. Inputs now come from Dukascopy XAU/USD bid data instead of the historical OANDA series. Price and activity measures differ. Hourly tick archives arrive after the hour, so a half-hour window in particular must wait. The model receives bars with opening times strictly before the decision. Prior daily UUP, VIX, SPY and IWM observations from Yahoo Finance end before the decision date. The workflow skips unavailable decisions, and delayed retrieval can move the quote book outside its entry window.

Trend uses the first positive leading forecast of the day from the average of standardized ridge and extra trees. Windows are 01:00 UTC, 08:00 and 10:30 London, 08:30 New York and 15:00 London, using local daylight saving. Holding limits are 6, 7, 4.5, 7 and 4 hours respectively. The first lead consumes the trend opportunity even when filtered. It must beat the opposite side and cash after modeled costs across four path simulations of 10,000 draws from 64 similar prior sessions. Block lengths are 15, 30, 60 minutes and the full path. The seed uses the calendar ordinal for repeatability. Round-trip modeled cost at the decision quote cannot exceed 12% of two hourly ATR. The initial stop is two ATR. A winner up at least one initial risk unit five minutes before a deadline earlier than 20:00 UTC can extend to 20:00 UTC, moving to entry then trailing by two original ATR after completed observations.

Triple checks at 13:00 UTC (18:00 Pakistan). It requires an earlier first sell proposal, a bullish prior hour closing in the middle third of the preceding six traded hours, and an hourly model vote for sell. The stop is one ATR and deadline 16:00 UTC. One accepted signal per weekday, no stacking. A day without a trade is expected.

## Operations

GitHub Actions requests checks every five minutes from 00:02 to 21:57 UTC on weekdays plus 22:27 and 23:27 UTC. Queues and skipped schedules can interrupt polling. Check the latest successful run and checkpoint time. GitHub can disable scheduled workflows after 60 days without repository activity. The manual Run workflow button uses the same books. A policy digest mismatch or absent ledger fails closed. Only one writer is allowed and updates require a matching previous file SHA. Do not reset the ledger when restarting. A changed model needs its own forward trial.

The full JSON contains individual trades, equity marks by day, stored signals and per-window forecasts. The website can lag because of CDN caching. Read the run log and published file for diagnostics. A healthy workflow does not guarantee data availability or profitability.
