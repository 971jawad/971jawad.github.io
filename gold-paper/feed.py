"""Public market data only. Never send a credential or submit an order."""
import concurrent.futures as cf
import datetime as dt
import json,lzma,os
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError
import numpy as np,pandas as pd
cache=Path('.bars')
cache.mkdir(exist_ok=True)
def now():return pd.Timestamp.now(tz='UTC').tz_localize(None).floor('s')
def fetch(url,timeout=12):
    with urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=timeout) as s:return s.read(12000000)
def live():
    q=json.loads(fetch('https://api.gold-api.com/price/XAU'))
    t=pd.to_datetime(q['updatedAt'],utc=True).tz_localize(None)
    if q['symbol']!='XAU' or q['currency']!='USD' or not 0<float(q['price'])<1e6 or not 0<=(now()-t).total_seconds()<=90:raise ValueError('stale spot')
    return t,float(q['price'])
def context(day):
    def one(symbol):
        for host in ['query1','query2']:
            try:
                m=json.loads(fetch(f'https://{host}.finance.yahoo.com/v8/finance/chart/{symbol}?interval=1d&range=6mo'))['chart']['result'][0]
                ix=pd.to_datetime(m['timestamp'],unit='s',utc=True).tz_convert('America/New_York').tz_localize(None).normalize()
                z=pd.Series(m['indicators']['quote'][0]['close'],index=ix)
                return z[(z.index<day)&~z.index.duplicated()].dropna().rename(symbol)
            except Exception:continue
        raise ValueError('daily context unavailable')
    with cf.ThreadPoolExecutor(4) as pool:p=pd.concat(pool.map(one,['UUP','%5EVIX','SPY','IWM']),axis=1,join='inner').sort_index()
    return pd.DataFrame(dict(usd=p.UUP.pct_change(10),vix=p['%5EVIX']/p['%5EVIX'].rolling(60).mean(),rel=p.SPY.pct_change(10)-p.UUP.pct_change(10),breadth=p.IWM.pct_change(5)-p.SPY.pct_change(5)))
def bars(t,ticks):
    key=t.strftime('%Y%m%d%H' if ticks else '%Y%m%d')
    file=cache/(key+'.csv')
    if file.exists():return pd.read_csv(file,index_col=0,parse_dates=True)
    leaf=f'{t.hour:02}h_ticks.bi5' if ticks else 'BID_candles_min_1.bi5'
    for host in ('www.dukascopy.com','datafeed.dukascopy.com'):
        try:
            u=f'https://{host}/datafeed/XAUUSD/{t.year}/{t.month-1:02}/{t.day:02}/{leaf}'
            raw=lzma.decompress(fetch(u,18))
            if ticks:
                x=np.frombuffer(raw,dtype='>u4,>u4,>u4,>f4,>f4')
                ts=t+pd.to_timedelta(x['f0'].astype('int64'),unit='ms')
                assert len(x)>0 and x['f0'].max()<3600000 and ts.is_monotonic_increasing
                bid=pd.Series(x['f2'].astype(float)/1000,index=ts)
                d=bid.resample('5min').ohlc()
                d['volume']=pd.Series(x['f4'].astype(float),index=ts).resample('5min').sum()
            else:
                x=np.frombuffer(raw,dtype='>u4,>u4,>u4,>u4,>u4,>f4')
                ts=t+pd.to_timedelta(x['f0'].astype('int64'),unit='s')
                assert ts.is_unique and ts.is_monotonic_increasing and x['f0'].max()<86400
                b=pd.DataFrame(dict(open=x['f1']/1000.,high=x['f4']/1000.,low=x['f3']/1000.,close=x['f2']/1000.,volume=x['f5'].astype(float)),index=ts)
                d=b[b.volume>0].resample('5min').agg(dict(open='first',high='max',low='min',close='last',volume='sum'))
            d=d.dropna()
            assert len(d)>0 and np.isfinite(d).all().all() and (d.low>0).all() and (d.high>=d[['open','close']].max(axis=1)).all() and (d.low<=d[['open','close']].min(axis=1)).all()
            d.to_csv(file)
            return d
        except Exception:continue
    raise ValueError('file unavailable '+key)
def history(day):
    dates=pd.bdate_range(end=day-pd.Timedelta('1D'),periods=23)
    def safe(t):
        try:return bars(t,False)
        except ValueError:return None
    with cf.ThreadPoolExecutor(4) as pool:frames=list(pool.map(safe,dates))
    if sum(z is not None for z in frames)<19 or frames[-1] is None:raise ValueError('history incomplete')
    return pd.concat(frames).sort_index()
