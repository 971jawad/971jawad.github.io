# Nasdaq breakout paper desk

[Public dashboard](https://971jawad.github.io/nq-paper/) · [Scheduled runs](https://github.com/971jawad/971jawad.github.io/actions/workflows/nq-paper.yml) · [Ledger commits](https://github.com/971jawad/971jawad.github.io/commits/nq-ledger/)

GitHub Actions updates the paper ledger independently of the browser and ChatGPT. GitHub Pages reads it every 30 seconds while visible. This is an experiment with indicative public data. No brokerage integration or real orders exist.

## Frozen experiment

Both simulated books begin December 18, 2026 with $100,000 each. Each holds fractional notional equal to 25% of closed equity at entry. Each uses its own candles. Cash earns zero. Returns are calculated on closed trades. No results from the prior study are added to either account.

- Use scheduled 390-minute XNYS sessions. At 10:00, 10:30 and every half hour through 15:30 New York time, compare the last completed one-minute close with the 09:30 open.
- The threshold is the mean absolute return from the open to that time over all 14 preceding full sessions, using completed half-hour candles. A strict breach in either direction consumes that day's single opportunity. Missing information blocks later decisions until resolved.
- **QQQ** is a separate ETF proxy. The signal has to be seen before the entry minute. Enter on the first sampled quote stamped in the minute beginning 60 seconds after the decision, received within that same minute and at most 30 seconds old. Skip late signals and entries. Exit at the first fresh sample from 15:58 until the close. If the worker missed the exit on an existing position, identify a recovered 15:58 or 15:59 open explicitly. Deduct 1.5 basis points per side. Quotes may be indicative, delayed or revised.
- **NQ** uses Yahoo Finance's delayed continuous futures series. After the bars arrive, replay the open of the minute starting 60 seconds after the signal and the 15:58 open, with the 15:59 open as fallback. Deduct 1.5 points round trip. Delay and roll effects make this unsuitable for live order routing.
- The net return is 0.25 times the signed price change less round-trip costs, divided by entry price. The dashboard shows incomplete results if an actual position is missing its exit. The CSV includes UTC observation and fill times, price-unit costs, fractional returns, USD gains and realized equity. Missing sessions, no signals and missed opportunities stay visible.
- The separate static historical series is compounded from the earlier NQ study and its lagged cash benchmark, January 4, 2021 through December 11, 2026. The earlier study used different historical feeds. The rule trailed cash over the sample and did not establish statistically significant positive alpha after correction for multiple testing.

## Automation and limitations

A scheduled job checks the session calendar in New York time. An early start up to 140 minutes before the open waits until 90 minutes before the open. Signals and trading hours stay fixed. If one- or five-day NQ minute data is unavailable, the same feed is queried for seven days. During the trading window it samples Yahoo Finance more frequently around decisions and exits. It writes checkpoints on changes and approximately every five minutes, handing the afternoon to another runner at 12:44 ET. The workflow queues recovery runs and uses a single writer and a file SHA check on the separate nq-ledger branch. Push and manual runs take one sample. The workflow only needs the repository's built-in GitHub token.

GitHub can delay or skip scheduled runs, cancel jobs or disable idle schedules. Feed access, market-data latency and GitHub caching can vary. The app reports feed lag at sampling separately from checkpoint age. An outage may cost opportunities. Delayed replay can recover only the recent history supplied by the feed. Orders and executions are simulations without queue position, spread modeling beyond the cost allowance, interest, dividends, borrowing fees or guarantees of liquidity. Public quotes do not include a licensed real-time CME feed.

The full-session calendar is derived from exchange_calendars XNYS through 2036. Unscheduled closures and calendar changes may require updates. Run the offline execution tests in this directory with Python 3.11 or newer using `python3 -m unittest -v`. Run `python3 feed.py` for a read-only connectivity check.

## Delayed paper accounts

The QQQ replay added December 31, 2026 uses the original QQQ breakout decisions, including late detections, without importing actual entry prices, exits, or P&L. Earlier sessions are retrospective simulations. For missing decisions the same chronological first-breakout rule can retry from available data. Only the previous 14 full sessions supply each threshold. No price later than the decision contributes to direction. After a full minute of waiting, use the entry minute's open. Use the 15:58 ET open for exit or 15:59 if the first bar is unavailable. Process each fill only after its minute completes. Exposure is 25%, with 1.5 basis points per side. Missing exact entries stay pending for up to 29 days, subject to data availability. The account lives under QQQ_replay next to the unchanged observed book. NQ replay also retries incomplete sessions. No invented bars or extra trades. Detection and observation timestamps in the CSV can be later than simulated fills. Vendor corrections can change historical data. Live execution at these prices is unproven.
