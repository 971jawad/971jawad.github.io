"""One deterministic forward book per feed. No broker interface."""
import datetime as dt
import json
from pathlib import Path
from bisect import bisect_left
from feed import NY, local

START = '2026-12-18'
DATES = json.loads(Path(__file__).with_name('sessions.json').read_text())
SYMBOLS = {'QQQ': 'QQQ', 'NQ': 'NQ=F'}
CHECKS = range(30, 361, 30)
FINAL = {'closed', 'flat', 'missed', 'unavailable'}

def opening(day):
    return int(dt.datetime.fromisoformat(day+'T09:30').replace(tzinfo=NY).timestamp())

def empty():
    return dict(version=1, start=START, capital=100000, allocation=.25, updated=0,
                books={s:dict(rows=[]) for s in SYMBOLS})

def previous(day):
    idx = bisect_left(DATES, day)
    return DATES[idx-14:idx]

def band(hist, day, minute):
    # Only prior scheduled full sessions. 30m candles are indexed by start.
    moves = []
    for date in previous(day):
        bars = hist.get(date, {})
        if 0 in bars and minute-30 in bars:
            moves.append(abs(bars[minute-30][1]/bars[0][0]-1))
    return len(moves), sum(moves)/14 if len(moves)==14 else None

def session(row, name, hist, quote, now):
    if row['state'] in FINAL:
        return
    live = name == 'QQQ'
    date = row['date']
    start = opening(date)
    data = quote['days'].get(date, {})
    stamp = quote['time']
    observed = min(now, stamp)
    fresh = 0 <= now-stamp <= 30
    elapsed = (observed-start)//60
    # Give the delayed feed and reconnections time to supply missing data.
    expired = now >= start+(430*60 if live else 29*86400)
    row.pop('issue', None)
    if row['state']=='watching':
        for m in CHECKS:
            if m <= row.get('checked', 0):
                continue
            if m > elapsed:
                break
            n, limit = band(hist, date, m)
            if n<14 or 0 not in data or m-1 not in data:
                row['issue'] = 'History incomplete' if n<14 else 'Candle missing'
                break  # A later signal can never replace an unknown first breach.
            move = data[m-1][1]/data[0][0]-1
            row.update(checked=m, move=round(move,10), band=round(limit,10))
            if abs(move)>limit:
                row.update(state='pending', signal=start+m*60, side=1 if move>0 else -1,
                           detected=now, target=start+(m+1)*60)
                if live and (now>=row['target'] or not fresh):
                    row.update(state='missed', issue='Signal late or stale')
                break
        if row['state']=='watching':
            if row.get('checked')==360:
                row.update(state='flat')
            elif not live and not expired and now>=start+430*60:
                row.setdefault('issue','Awaiting delayed bars')
            elif expired:
                row.update(state='unavailable', issue=row.get('issue','Feed stalled'))
            return
    if row['state']=='pending':
        target = row['target']
        minute = (target-start)//60
        if live:
            if now >= target+60:
                row.update(state='missed', issue='No timely entry quote')
            elif fresh and target<=stamp<=now and row['detected']<target:
                row.update(state='open', entry=quote['price'], entryTime=stamp, entrySeen=now)
        elif elapsed >= minute+1 and minute in data:
            row.update(state='open', entry=round(data[minute][0],6), entryTime=target, entrySeen=now)
        elif expired:
            row.update(state='missed', issue='No entry candle')
        elif not live and now>=target+60:
            row['issue']='Awaiting entry bar'
    if row['state'] in ('open','unpriced'):
        due = start + 388*60
        if live and fresh and due<=stamp<=now<start+390*60:
            row.update(exit=quote['price'], exitTime=stamp, method='observed' if stamp<due+60 else 'late quote')
        elif not live or now>=start+390*60:
            # For an existing position only. Never infer a QQQ entry retrospectively.
            for i in (388,389):
                if elapsed>=i+1 and i in data:
                    row.update(exit=round(data[i][0],6), exitTime=start+i*60,
                               method=('recovered exit' if live else 'delayed replay')+(' +1m' if i==389 else ''))
                    break
        if 'exit' in row:
            p, q = row['entry'], row['exit']
            cost = (p+q)*.00015 if name in ('QQQ','QQQ_replay') else 1.5
            row.update(state='closed', exitSeen=now, cost=round(cost,8),
                       net=round(.25*(row['side']*(q-p)-cost)/p,12))
        elif now>=start+430*60:
            row.update(state='unpriced', issue='Missing exit price')

def update(book, name, hist, quote, now):
    today = str(local(now).date())
    if today>DATES[-1]:
        raise ValueError('Session calendar expired')
    today_idx = bisect_left(DATES, max(START,today))
    next_day = DATES[today_idx]
    if next_day==today and now>=opening(today)+390*60 and today_idx+1<len(DATES):
        next_day = DATES[today_idx+1]
    count, first = band(hist, next_day, 30)
    book.update(sampled=now, quoteTime=quote['time'], lag=now-quote['time'],
                ready=count, firstBand=round(first,10) if first is not None else None, nextDay=next_day)
    book.pop('error',None)
    rows=book['rows']
    last=rows[-1]['date'] if rows else ''
    days=DATES[bisect_left(DATES, last or START):today_idx+1]
    for d in days:
        if d>last and opening(d)<=now:
            rows.append(dict(date=d, state='watching'))
    for r in rows:
        if r['state'] not in FINAL:
            session(r, name, hist, quote, now)
