"""Public read-only indications. Times are minute opens in New York."""
import datetime as dt
import json, time
import urllib.request as http
from zoneinfo import ZoneInfo
from concurrent.futures import ThreadPoolExecutor
import math
NY=ZoneInfo("America/New_York")
def local(ts):
    return dt.datetime.fromtimestamp(ts,NY)
def fetch(symbol,period,span,server):
    if symbol not in ("NQ=F","QQQ") or server not in (1,2):raise ValueError("feed")
    if isinstance(span,tuple):
        start,end=span
        if period!='1m' or not 0<start<end<=time.time() or end-start>86400: raise ValueError('invalid recovery window')
        window=f'period1={int(start)}&period2={int(end)}'
    else:window=f'range={span}'
    url=f'https://query{server}.finance.yahoo.com/v8/finance/chart/{symbol}?interval={period}&{window}&includePrePost=false'
    with http.urlopen(http.Request(url,headers={'User-Agent':'Mozilla/5.0','Accept':'application/json'}),timeout=12) as r:
        return json.loads(r.read(5000000))['chart']['result'][0]
def read(symbol,period='1m',span='1d'):
    failures=[]
    # The futures provider sometimes returns metadata but no timestamp
    # array on the short ranges. Keep the symbol, granularity and RTH filter.
    requests=[(span,1),(span,2)]
    if symbol=="NQ=F" and period=="1m" and span in ("1d","5d"):
        requests.extend([("7d",1),("7d",2)])
    for window,server in requests:
        try:
            d=fetch(symbol,period,window,server)
            m=d['meta']
            if m['symbol']!=symbol or m.get('dataGranularity')!=period:raise ValueError('unexpected symbol or bar interval')
            clock=int(m['regularMarketTime'])
            quote=float(m['regularMarketPrice'])
            if not 0<quote<1e7 or clock>time.time()+10:raise ValueError('bad observation')
            data={}
            q=d['indicators']['quote'][0]
            for t,op,cl in zip(d['timestamp'],q['open'],q['close']):
                at=local(t)
                if not op or not cl or at.second or not 0<op<1e7 or not 0<cl<1e7:continue
                minute=at.hour*60+at.minute-570
                if 0<=minute<390:
                    data.setdefault(str(at.date()),{})[minute]=(op,cl)
            if not data:raise ValueError('no regular session candles')
            return dict(time=clock,price=quote,days=data)
        except Exception as e:failures.append(str(e)[:120])
    raise RuntimeError(" / ".join(failures))
if __name__=='__main__':
    def probe(item):
        try:
            x=read(*item)
            print(item,'delay',int(time.time())-x['time'],'seconds','date',local(x['time']),'coverage',[(k,len(v)) for k,v in list(x['days'].items())[-3:]],'sessions',len(x['days']),flush=True)
            return True
        except Exception as e:print(item,'error',e,flush=True);return False
    with ThreadPoolExecutor(max_workers=3) as pool:
        ok=list(pool.map(probe,[(s,k,t) for s in ('NQ=F','QQQ') for k,t in [('1m','1d'),('1m','5d'),('30m','1mo')]]))
    if not all(ok):raise SystemExit(1)
