"""Execution transport for the existing forward ledger. No order endpoints."""
import concurrent.futures as cf
import copy
from datetime import datetime
import hashlib
import json
import math
import os
from pathlib import Path
import time
from urllib.request import Request, urlopen

import trader as f
import lagged

MAX_AGE = 90
GRACE = 60
FROZEN = 'a22c4eb879861cffd42c9002c943f7d743ccc12320895e0a6f3524b1bf4872c3'
VERSION = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
BAR = f.Q

def public(url):
    with urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=7) as r:
        return json.load(r)

def quote(name):
    if name == 'Bitcoin':
        tick = public('https://api.exchange.coinbase.com/products/BTC-USD/ticker')
        dt = datetime.fromisoformat(tick['time'].replace('Z','+00:00'))
        if not dt.tzinfo: raise ValueError('untimed tick')
        return int(dt.timestamp()),float(tick['price']),'Coinbase BTC-USD'
    symbol = f.MARKETS[name][0]
    best = None
    for server in ['query1','query2']:
        try:
            obj=public(f'https://{server}.finance.yahoo.com/v8/finance/chart/{symbol}?interval=1m&range=1d&includePrePost=true')
            meta=obj['chart']['result'][0]['meta']
            if meta['symbol'] != symbol: raise ValueError('symbol')
            ts=int(meta['regularMarketTime'])
            px=float(meta['regularMarketPrice'])
            if not (0<ts<=time.time() and 0<px and math.isfinite(px)):
                raise ValueError('invalid tick')
            if not best or ts>best[0]:
                best=(ts,px,'Yahoo '+symbol)
            if time.time()-ts<=(MAX_AGE if name=='EUR/USD' else lagged.LIMIT):
                return best
        except Exception as exc: error=exc
    if best:return best
    raise error

def annotate(m, field, tick, now):
    """Retain contemporaneous evidence. Never manufacture details for old signals."""
    if not tick or not m['signals']:
        return
    q=m['signals'][-1]
    if q.get(field) not in ('invalid price','filled') or field+'_check' in q:
        return
    ts,px,source=tick
    if not math.isfinite(px) or not (q['detected']<ts<=now):
        return
    d=q['side']*(px-q['stop'])
    q[field+'_check']=dict(source=source,price=px,market_time=ts,received=now,
        result='entry through stop' if d<=0 else 'invalid target' if px+3*q['side']*d<=0 else 'filled')

def consume(m,name,tick,now):
    # Marking and both entries and exits use only strictly advancing observations.
    f.sample(m,name,None,now)
    m['attempt']=now
    if tick is None:
        m['quality']='Unavailable'
        return
    ts,price,source=tick
    if ts<=0 or ts>now or not math.isfinite(price) or price<=0:
        m['quality']='Invalid timestamp or price'
        return
    prev=m['quote']
    if prev and ts<=prev['time']:
        m['quality']='No new quote' if now-prev['time']<=MAX_AGE else 'Delayed or closed'
        return
    m['source']=source
    if now-ts>MAX_AGE:
        m['quality']='Delayed or closed'
        m['quote']=dict(time=ts,price=price)
        return
    m['quality']='Fresh'
    m['samples']=m.get('samples',0)+1
    m['received']=now
    b=m['book']
    old=b['position']
    f.sample(m,name,(ts,price),now)
    if not old and b['position']:
        b['position'].update(observed=now,entry_source=source)
    elif old and not b['position']:
        b['trades'][-1].update(exit_observed=now,exit_source=source)

def bars(m,name,data,now,start):
    rows,last=data
    # An early bar requires independent evidence in this same chart response
    # that provider time is already past its close. Otherwise retain v1's delay.
    watermark=now-1200
    if last and 0<last[0]<=now:
        watermark=max(watermark,min(now,last[0])-GRACE)
    safe={t:v for t,v in rows.items() if t+BAR<=watermark}
    if m.get('through') and (not safe or max(safe)+BAR<m['through']):
        raise ValueError('regressed history')
    # Single-threaded state updates. The original strategy and verification
    # functions remain unchanged. This adapter supplies the publication buffer.
    original=f.LAG
    try:
        f.LAG=GRACE
        f.process(m,name,safe,None,now,start)
    finally:
        f.LAG=original
    m['bars_checked']=now
    m['chart_time']=last[0] if last else None

def due(m,now):
    if not m.get('bars_checked'):return True
    boundary=(now-GRACE)//BAR*BAR
    if (m.get('through') or 0)>=boundary:return False
    wait=300 if now-(m.get('through') or 0)>2*f.H else 55
    return now-m['bars_checked']>=wait

def event(state):
    return [(len(m['signals']),m['counts']['tests'],m['counts']['gaps'],
             tuple((len(m[k]['trades']),bool(m[k]['position'])) for k in ('book','replay','lagged') if k in m),
             (m['signals'][-1]['live'],m['signals'][-1].get('lagged')) if m['signals'] else None) for m in state['markets'].values()]

def cycle(path,force=False):
    state=json.loads(path.read_text())
    f.verify(state)
    now=int(time.time())
    if f.RULE!=FROZEN or state['asof']>now:raise ValueError('policy or clock mismatch')
    if state.get('transport',{}).get('digest')!=VERSION:
        if 'transport' in state:
            state.setdefault('transport_history',[]).append(state['transport'])
        state['transport']=dict(since=now,digest=VERSION,quote_age_limit=MAX_AGE,bar_grace=GRACE)
    lagged.initialize(state,now)
    before=event(state)
    markets=state['markets']
    with cf.ThreadPoolExecutor(8) as pool:
        requests={n:pool.submit(f.fetch,n) for n,m in markets.items() if force or due(m,now)}
        prices={n:pool.submit(quote,n) for n in markets}
        # Get quotes first to minimize latency for already open positions.
        for job in cf.as_completed(prices.values()):
            name=next(n for n,v in prices.items() if v is job)
            try:tick=job.result()
            except Exception as exc:
                print(name,'quote',type(exc).__name__);tick=None
            received=int(time.time())
            signals=markets[name]['signals']
            pending=[key for key in ('live','lagged') if signals and signals[-1].get(key)=='pending']
            consume(markets[name],name,tick,received)
            lagged.observe(markets[name],name,tick,received,state['lagged_since'])
            for key in pending:
                annotate(markets[name],key,tick,received)
        for name,job in requests.items():
            m=copy.deepcopy(markets[name])
            try:data=job.result()
            except Exception as exc:
                markets[name]['status']='Feed unavailable • '+type(exc).__name__
                continue
            try:
                bars(m,name,data,int(time.time()),state['start'])
                if name in lagged.NAMES:
                    lagged.register(m,state['lagged_since'],int(time.time()))
                markets[name]=m
            except ValueError as exc:
                markets[name]['status']='Feed unavailable • '+str(exc)[:45]
    if force:
        state['worker_start']=now
        state['prior_checkpoint']=state.get('asof')
    state['runs']+=1
    state['asof']=int(time.time())
    f.verify(state)
    lagged.verify(state)
    tmp=path.with_suffix('.tmp')
    tmp.write_text(json.dumps(state,separators=(',',':'),allow_nan=False)+'\n')
    os.replace(tmp,path)
    for n,m in markets.items():
        print(n,m['quality'],m['quote']['time'] if m['quote'] else '-',m['status'],m['counts']['signals'])
    return before!=event(state)

if __name__=='__main__':
    import sys
    changed=cycle(Path('ledger.json'),'--initial' in sys.argv)
    if changed:Path('activity.flag').touch()
