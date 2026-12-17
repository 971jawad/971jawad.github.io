"""Frozen XAU forward inference. All timestamps are naive UTC internally."""
from pathlib import Path
import pandas as pd, numpy as np
import ctypes as ct
from functools import lru_cache
widths=[1,3,6,12]
sessions=[
 ('Asia',1,0,'UTC',72),('LondonOpen',8,0,'Europe/London',84),
 ('LondonAM',10,30,'Europe/London',54),('US0830',8,30,'America/New_York',84),
 ('LondonPM',15,0,'Europe/London',48),('Triple',13,0,'UTC',36)]
def clocks(day):
    for k,(_,h,m,tz,n) in enumerate(sessions):
        yield (day+pd.Timedelta(hours=h,minutes=m)).tz_localize(tz).tz_convert('UTC').tz_localize(None),k
def hourly(d,m):
    z=d.resample('1h',offset=pd.Timedelta(minutes=m),label='right',closed='left')
    b=z.agg(dict(open='first',high='max',low='min',close='last',volume='sum'))
    b['bars']=z.close.count()
    b=b.dropna()
    o,h,l,c,v=b.open,b.high,b.low,b.close,b.volume
    tr=pd.concat([h-l,(h-c.shift()).abs(),(l-c.shift()).abs()],axis=1).max(axis=1)
    a=b['atr']=tr.rolling(14).mean()
    ema=lambda x,n:x.ewm(span=n,adjust=False).mean()
    line=ema(c,12)-ema(c,26)
    macd=line-ema(line,9)
    short=pd.concat([ema(c,i) for i in [3,5,7,10,12,15]],axis=1)
    long=pd.concat([ema(c,i) for i in [30,35,40,45,50,60]],axis=1)
    mid=lambda n:(h.rolling(n).max()+l.rolling(n).min())/2
    t,k=mid(9),mid(26)
    cloud=pd.concat([((t+k)/2).shift(26),mid(52).shift(26)],axis=1)
    typical=(h+l+c)/3
    weighted=(typical*v).rolling(12).sum()/v.rolling(12).sum()
    delta=c.diff();rsi=100*delta.clip(lower=0).ewm(alpha=.5,adjust=False).mean()/abs(delta).ewm(alpha=.5,adjust=False).mean()
    up=((h+l)/2+3*tr.ewm(alpha=.1,adjust=False).mean()).values
    dn=((h+l)/2-3*tr.ewm(alpha=.1,adjust=False).mean()).values
    cv=c.values;st=np.ones(len(c))
    for i in range(1,len(c)):
        if cv[i-1]<=up[i-1]:up[i]=min(up[i],up[i-1])
        if cv[i-1]>=dn[i-1]:dn[i]=max(dn[i],dn[i-1])
        st[i]=(1 if cv[i]>up[i] else -1) if st[i-1]<0 else (-1 if cv[i]<dn[i] else 1)
    b['vol']=c.pct_change().rolling(20).std()
    b['comp']=tr.rolling(5).mean()/tr.rolling(30).mean()
    for side,sg in enumerate([1,-1]):
        bull=sg>0
        bound=h.rolling(20).max().shift() if bull else l.rolling(20).min().shift()
        opp=l.rolling(20).min().shift() if bull else h.rolling(20).max().shift()
        # Only first touch of a completed, contiguous 3-bar gap during the following 24 hours.
        t0=pd.Series(b.index,index=b.index)
        edge=l if bull else h
        other=h.shift(2) if bull else l.shift(2)
        active=(sg*(edge-other)>=.5*a)&(t0.diff(2)==pd.Timedelta(hours=2))
        retest=pd.Series(False,index=b.index)
        for length in range(1,25):
            touch=sg*(edge-edge.shift(length))<=0
            if length>1:touch&=((sg*edge).shift().rolling(length-1).min()>sg*edge.shift(length))
            retest|=active.shift(length,fill_value=False)&touch&(sg*(c-other.shift(length))>0)&(t0.diff(length)==pd.Timedelta(hours=length))
        gates=[sg*(c-bound)>0,(h-l)<=(h-l).rolling(7).min(),
          sg*(c-c.rolling(20).mean())>2*c.rolling(20).std(ddof=0),
          (sg*(t-k)>0)&(sg*c>(sg*cloud).max(axis=1)),
          (sg*short).min(axis=1)>(sg*long).max(axis=1),
          (sg*ema(c,13).diff()>0)&(sg*macd.diff()>0),sg*(c-weighted)>0,
          sg*(c-o)>.5*a,b.comp<.85,sg*c.diff(3)<-a,
          sg*(np.minimum(c,o)-l-h+np.maximum(c,o))>.15*a,
          st==sg,((rsi<10) if bull else (rsi>90))&(sg*(c-c.rolling(200).mean())>0),
          sg*(np.sign(c-o)*v).rolling(5).sum()>0,retest,None,None,None,
          sg*c.diff(20)>0,v>1.5*v.rolling(20).median(),None,
          (sg*((l if bull else h)-opp)<0)&(sg*(c-opp)>0),
          sg*c.diff(5)/abs(c.diff()).rolling(5).sum()>.3]
        for i,f in enumerate(gates):
            if f is not None:b[f'{side}_{i}']=f
    return b
def make_states(a):
    # a is the 36 bars strictly before the anchor. No price after evaluation enters.
    vals=[];avail=[]
    for length in widths:
        block=a[:,-3*length:].reshape(len(a),3,length,4)
        valid=np.isfinite(block).all((1,2,3));avail.append(valid)
        o=block[:,:,0,0];c=block[:,:,-1,3];hi=block[:,:,:,1].max(axis=2);lo=block[:,:,:,2].min(axis=2)
        views=[]
        for sign in [1,-1]:
            H,L=(hi,lo) if sign==1 else (-lo,-hi)
            O,C=sign*o,sign*c
            B=C-O;R=H-L
            b=B[:,2];r=R[:,2];cc=C[:,2];oo=O[:,2];h=H[:,2];l=L[:,2]
            prior_inside=(H[:,1]<=H[:,0])&(L[:,1]>=L[:,0])
            v=np.column_stack([
                (b>.65*r)&(r>0),
                (np.minimum(oo,cc)-l>=.5*r)&(cc>=l+.65*r)&(r>0),
                (cc>=l+.85*r)&(r>0),
                (b>0)&(B[:,1]<0)&(oo<=C[:,1])&(cc>=O[:,1]),
                (l<L[:,1])&(cc>L[:,1])&(cc>oo),
                (h<=H[:,1])&(l>=L[:,1]),
                (h>H[:,1])&(l<L[:,1])&(b>0),
                prior_inside&(cc>H[:,1]),
                (cc>C[:,1])&(C[:,1]>C[:,0]),
                (l>H[:,0])&(B[:,1]>0),
                (B[:,0]<0)&(B[:,1]<0)&(b>0)&(cc>(O[:,1]+C[:,1])/2),
                (r>1.5*R[:,:2].mean(1))&(b>0)])
            views.append(v&valid[:,None])
        vals.append(np.stack(views,axis=1))
    return np.concatenate(vals,axis=2),np.stack(avail,axis=1)
@lru_cache(None)
def load(k):
    name='hourly' if k==5 else sessions[k][0]+'_long'
    return dict(np.load('models/'+name+'.npz',allow_pickle=False))
def forest(t,off,x):
    j=off[:-1].copy()
    x=x.astype('f4')
    for _ in range(512):
        r=t[j]
        live=r[:,0]>=0
        if not live.any():return r[:,4:].mean(0)
        right=(x[r[live,2].astype(int)]>r[live,3]).astype(int)
        j[live]=off[:-1][live]+r[live,right].astype(int)
    raise ValueError('tree depth')
def forecast(d,k,t,macro):
    # Discard the bar opening at the decision or later, even during delayed processing.
    d=d.loc[d.index<t].tail(7200)
    if len(d)<3000 or not d.index[-12:].equals(pd.date_range(end=t-pd.Timedelta('5min'),periods=12,freq='5min')):
        raise ValueError('insufficient window')
    c,v=make_states(d.iloc[:,:4].reindex(pd.date_range(end=t-pd.Timedelta('5min'),periods=36,freq='5min')).values[None])
    c,v=c[0],v[0]
    b=hourly(d,t.minute)
    r=b.loc[t];atr=float(r.atr);prior=float(r.close)
    if not np.isfinite(atr) or atr<=0 or r.bars!=12:raise ValueError('invalid ATR')
    z=load(k)
    if k==5:
        zone=(prior-b.low.tail(6).min())/(b.high.tail(6).max()-b.low.tail(6).min())
        x=np.r_[zone,atr/prior,(prior-r.open)/atr,(r.high-r.low)/atr,r.comp,t.hour,t.weekday(),
                 [(prior-b.close.iloc[-1-i])/atr for i in [3,6,24]],c.ravel(),v]
        pred=forest(z['trees'],z['off'],x)
        return atr,prior,pred,bool(1/3<=zone<=2/3 and prior>r.open),None
    m=macro.loc[macro.index<t.normalize()].iloc[-1]
    if (t.normalize()-m.name).days>5 or not np.isfinite(m).all():raise ValueError('stale context')
    X=[];pred=[]
    for j,sign in enumerate([1,-1]):
        flags={15:sign*m.usd<0,16:m.vix>1.2,17:sign*m.breadth>0,20:sign*m.rel>0,23:sign*(prior-d.open.iloc[-1])>0}
        X.append(np.array([flags[i] if i in flags else r[f'{j}_{i}'] for i in range(24)],bool))
        x=np.r_[X[-1],np.where(np.repeat(v,12),c[j],.5),v]
        a=lambda key:z[key+str(j)]
        x=(x-a('avg'))/a('sd')
        pred.append(float((x@a('coeff')+a('bias')+forest(a('trees'),a('off'),x)[0])/2))
    return atr,prior,pred,None,(np.stack(X),c,v)
def simulate(k,idx,j,prior,atr,signals):
    X,c,v=signals
    z=load(k)
    valid=np.repeat(z['valid']&v,12,axis=1)
    a=((z['c'][:,j]!=c[j])&valid).sum(1)/valid.sum(1).clip(1)+.5*(1-valid.mean(1))
    d=.5*a+.5*(z['X'][:,j]!=X[j]).mean(1)
    pick=np.lexsort((-np.arange(len(d)),d))[:64]
    lib=np.ascontiguousarray(z['path'][pick],dtype='f4')
    sim=ct.CDLL('./kernel.so').simulate
    sim.restype=None
    sim.argtypes=[np.ctypeslib.ndpointer(np.float32,flags='C_CONTIGUOUS'),ct.c_int,ct.c_int,ct.c_int,ct.c_int,ct.c_uint64,np.ctypeslib.ndpointer(np.float64,flags='C_CONTIGUOUS')]
    out=np.empty((10000,4));means=[]
    for u,length in enumerate([3,6,12,lib.shape[1]]):
        sim(lib,lib.shape[1],length,2,len(out),4900000000+(k+6)*1000000+idx*10+u,out)
        gross=out[:,:2]*np.array([1,-1])
        rr=(gross-.0004*(2*prior/atr+out[:,:2]))/2
        means.append(rr.mean(0).tolist())
    return means
