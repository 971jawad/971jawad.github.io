"""Standalone FVG v1 paper trial. No broker connectivity. All times are UTC."""
import concurrent.futures as cf
import copy
from datetime import datetime, timezone
import hashlib
import json
import math
from pathlib import Path
import sys
import time
from urllib.request import Request, urlopen

Q, H = 900, 3600
LAG = 1200  # Wait after bar close for delayed data.
# name -> provider, tick, friction in basis points per side, long only
MARKETS = {'EUR/USD': ('EURUSD=X', .00001, 1, False),
           'Gold': ('GC=F', .10, 4, False),
           'Nasdaq': ('NQ=F', .25, 2, False),
           'Bitcoin': ('BTC-USD', .01, 10, True)}
RULE = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
def day(t):
    return str(datetime.fromtimestamp(t, timezone.utc).date())

def account():
    return dict(balance=10000.,equity=10000.,peak=10000.,dd=0.,position=None,trades=[],daily={})

def initial(start):
    return dict(version=1,policy=RULE,start=start,asof=0,runs=0,real_orders=False,
        markets={m:dict(status='Awaiting first poll',cursor=None,quote=None,through=None,last_ok=None,
                       zones=[],events=[],signals=[],counts={'gaps':0,'tests':0,'signals':0},book=account(),replay=account()) for m in MARKETS})

def fetch(name):
    symbol=MARKETS[name][0]
    for server in ('query1','query2'):
        try:
            url=f'https://{server}.finance.yahoo.com/v8/finance/chart/{symbol}?interval=15m&range=1mo&includePrePost=true'
            with urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=18) as r:
                obj=json.load(r)['chart']['result'][0]
            meta=obj['meta']
            if meta['symbol']!=symbol:raise ValueError('wrong symbol')
            cols=obj['indicators']['quote'][0]
            data={}
            for i,t in enumerate(obj['timestamp']):
                if t%Q: continue
                row=tuple(cols[key][i] for key in ('open','high','low','close'))
                if any(x is None for x in row):continue
                o,h,l,c=row
                if not (all(math.isfinite(x) for x in row) and 0<l<=min(o,c)<=max(o,c)<=h):
                    raise ValueError('bad OHLC')
                if t in data:raise ValueError('duplicate time')
                data[t]=row
            if len(data)<200:raise ValueError('short feed')
            tick=meta.get('regularMarketTime');px=meta.get('regularMarketPrice')
            quote=(int(tick),float(px)) if tick and px and math.isfinite(px) and px>0 else None
            return data,quote
        except Exception as exc:err=exc
    raise RuntimeError(type(err).__name__)

def record(m,t,kind,**details):
    m['events'].append(dict(time=t,kind=kind,**details))
    m['events']=m['events'][-120:]

def hours(rows,cut):
    out=[]
    for t in sorted(rows):
        if t%H or t+H>cut:continue
        if not all(t+j*Q in rows for j in range(4)):continue
        q=[rows[t+j*Q] for j in range(4)]
        out.append((t+H,q[0][0],max(v[1] for v in q),min(v[2] for v in q),q[3][3]))
    return out

def pivot(h,i,side):
    # A pivot at i cannot be read until i+2 closes. Require contiguous neighbours.
    if i<2 or i+2>=len(h) or h[i+2][0]-h[i-2][0]!=4*H:return False
    k=3 if side==1 else 2
    return all(side*(h[i][k]-h[j][k])<0 for j in [i-2,i-1,i+1,i+2])

def setup(h,m,name):
    t,o,hi,lo,c=h[-1]
    if len(h)<15 or t-h[-3][0]!=2*H:return
    if lo>h[-3][2]:s,a,b=1,h[-3][2],lo
    elif hi<h[-3][3]:s,a,b=-1,hi,h[-3][3]
    else:return
    if s<0 and MARKETS[name][3]:return
    atr=sum(max(x[2]-x[3],abs(x[2]-y[4]),abs(x[3]-y[4])) for x,y in zip(h[-14:],h[-15:-1]))/14
    if atr<=0 or b-a<.5*atr:return
    m['counts']['gaps']+=1
    anchor=next((i for i in range(len(h)-3,1,-1) if pivot(h,i,s)),None)
    if anchor is None:
        record(m,t,'No confirmed origin',side=s);return
    z=dict(side=s,low=a,high=b,atr=atr,formed=t,origin=h[anchor][0],
           price=h[anchor][3 if s==1 else 2],age=0)
    m['zones'].append(z)
    record(m,t,'Gap formed',**z)

def decide(m,name,h,detected):
    t,o,hi,lo,c=h[-1]
    keep=[];candidates=[]
    for z in m['zones']:
        z['age']+=1
        s=z['side'];a=z['low'];b=z['high']
        if (s==1 and hi<a) or (s<0 and lo>b):
            record(m,t,'Gapped through',formed=z['formed']);continue
        if lo>b or hi<a:
            if z['age']<24:keep.append(z)
            else:record(m,t,'Gap expired',formed=z['formed'])
            continue
        m['counts']['tests']+=1
        # First contact always retires this gap, even on a rejection.
        opposite=[h[i][2 if s==1 else 3] for i in range(2,len(h)-2)
                  if h[i][0]>z['origin'] and pivot(h,i,-s)]
        if not opposite:
            record(m,t,'No confirmed opposite swing',formed=z['formed']);continue
        extreme=max(opposite) if s==1 else min(opposite)
        eq=(z['price']+extreme)/2
        if s*(extreme-z['price'])<=0 or s*((a+b)/2-eq)>0:
            record(m,t,'Outside equilibrium',formed=z['formed'],eq=eq);continue
        tick=MARKETS[name][1]
        stop=(a-tick if s==1 else b+tick)
        if s*(c-stop)<=0:
            record(m,t,'Closed past stop',formed=z['formed']);continue
        candidates.append(dict(time=t,detected=detected,stop=stop,side=s,eq=eq,
                            formed=z['formed'],low=a,high=b,live='pending',shadow='pending'))
    m['zones']=keep
    if candidates:
        # One proposal per hour. Choose newest by formation time, never by future P&L.
        order=max(candidates,key=lambda z:z['formed'])
        for key,field in [('book','live'),('replay','shadow')]:
            if m[key]['position'] or any(q[field]=='pending' for q in m['signals']):
                order[field]='busy'
        m['signals'].append(order);m['counts']['signals']+=1
        record(m,t,'Qualified retest',side=order['side'],formed=order['formed'])
    setup(h,m,name)

def mark(b,t,x):
    p=b['position']
    e=b['balance']
    if p:
        e+=p['qty']*(p['side']*(x-p['entry'])-p['rate']*(x+p['entry']))
        p.update(mark=x,marked=t)
    b['equity']=e;b['peak']=max(b['peak'],e);b['dd']=max(b['dd'],1-e/b['peak'])
    b['daily'][day(t)]=e

def enter(b,q,t,x,name):
    s=q['side'];risk=s*(x-q['stop'])
    if risk<=0 or x+3*s*risk<=0:return 'invalid price'
    assert b['position'] is None and t>q['time']
    qty=min(.0025*b['balance']/risk,b['balance']/x)
    if qty<=0:return 'no capital'
    b['position']=dict(time=t,entry=x,qty=qty,stop=q['stop'],target=x+3*s*risk,side=s,
                       signal=q['time'],rate=MARKETS[name][2]/10000,risk=qty*risk)
    mark(b,t,x)
    return 'filled'

def exit_or_mark(b,t,row):
    o,h,l,c=row;p=b['position']
    if p:
        s=p['side'];stop=p['stop'];target=p['target']
        if s*((l if s==1 else h)-stop)<=0:
            x=s*min(s*o,s*stop);why='stop'
        elif s*((h if s==1 else l)-target)>=0:
            x=target;why='target'
        else:return mark(b,t,c)
        cost=p['rate']*p['qty']*(x+p['entry'])
        net=p['qty']*s*(x-p['entry'])-cost
        b['trades'].append(dict(**p,exit=x,exit_time=t,reason=why,cost=cost,net=net,
                                net_R=net/p['risk'],return_pct=net/b['balance']*100))
        b['position']=None;b['balance']+=net
    mark(b,t,c)

def sample(m,name,quote,now):
    for q in reversed(m['signals']):
        if q['live']=='pending' and now>=q['time']+2*H:q['live']='expired'
    if quote is None:return
    t,x=quote
    if t>now or (m['quote'] and t<=m['quote']['time']):return
    m['quote']=dict(time=t,price=x)
    if now-t>1200:return
    b=m['book']
    exit_or_mark(b,t,(x,x,x,x))
    for q in reversed(m['signals']):
        if q['live']=='pending' and t>q['detected'] and t>q['time']:
            q['live']='busy' if b['position'] else enter(b,q,t,x,name)
            break

def process(m,name,rows,quote,now,start):
    cut=(now-LAG)//Q*Q
    ready=sorted(t for t in rows if t+Q<=cut)
    if not ready:raise ValueError('no completed bars')
    if m['cursor'] is None:m['cursor']=start
    if ready[0]>m['cursor'] and m['cursor']<cut:raise ValueError('history exhausted')
    m['through']=ready[-1]+Q
    hs=hours(rows,cut)
    by_end={r[0]:i for i,r in enumerate(hs)}
    for t in ready:
        if t<m['cursor'] or t<start:continue
        # The replay enters at the next quarter after waiting a full quarter.
        b=m['replay']
        for q in reversed(m['signals']):
            if q['shadow']!='pending':continue
            if t>q['time']+Q:q['shadow']='missed open'
            elif t==q['time']+Q:q['shadow']=enter(b,q,t,rows[t][0],name)
            break
        exit_or_mark(b,t+Q,rows[t])
        m['cursor']=t+Q
        if t+Q in by_end:
            i=by_end[t+Q]
            if i>=14:decide(m,name,hs[:i+1],now)
            m['hour']=t+Q
    sample(m,name,quote,now)
    m['last_ok']=now
    m['status']='Delayed or closed' if now-m['through']>H else 'Current'

def verify(state):
    if state['policy']!=RULE or state['real_orders'] is not False or set(state['markets'])!=set(MARKETS):
        raise ValueError('policy or ledger mismatch')
    for m in state['markets'].values():
        times=[q['time'] for q in m['signals']]
        if times!=sorted(set(times)) or any(t<=state['start'] for t in times):raise ValueError('signal chronology')
        for key in ('book','replay'):
            b=m[key]
            if abs(b['balance']-10000-sum(x['net'] for x in b['trades']))>1e-5:raise ValueError('balance mismatch')
            for p in b['trades']+([b['position']] if b['position'] else []):
                if p['time']<=p['signal']:raise ValueError('early entry')
                if key=='book' and p['time']<=next(q['detected'] for q in m['signals'] if q['time']==p['signal']):
                    raise ValueError('backdated live fill')

def run(path):
    state=json.loads(path.read_text());verify(state)
    if state['asof']>time.time():raise ValueError('clock moved backwards')
    with cf.ThreadPoolExecutor(4) as pool:
        jobs={k:pool.submit(fetch,k) for k in MARKETS}
        for name,f in jobs.items():
            original=state['markets'][name]
            try:
                rows,q=f.result()
                m=copy.deepcopy(original)
                process(m,name,rows,q,int(time.time()),state['start'])
                state['markets'][name]=m
            except (RuntimeError,ValueError) as exc:
                original['status']='Feed unavailable • '+str(exc)[:50]
            m=state['markets'][name]
            print(name,m['status'],m['through'],m['counts'])
    state['runs']+=1;state['asof']=int(time.time())
    verify(state)
    path.write_text(json.dumps(state,allow_nan=False,separators=(',',':'))+'\n')
if __name__=='__main__':run(Path('ledger.json'))
