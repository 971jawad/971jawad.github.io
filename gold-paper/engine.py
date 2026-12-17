"""Two independent books. Quote fills are strictly prospective. The bar book is delayed replay."""
import hashlib,json
from pathlib import Path
from model import forecast,simulate,sessions,clocks,np,pd
from feed import now,live,bars,history,context,cf
T=pd.Timestamp
M=pd.Timedelta('5min')
H=pd.Timedelta('1h')
fee=.0004
def stamp(t):return t.isoformat()+'Z'
def ts(x):return T(x).tz_localize(None)
def policy():
    h=hashlib.sha256()
    for p in sorted([Path(i) for i in ['engine.py','feed.py','paths.cpp','requirements.txt','model.py']]+list(Path('models').glob('*.npz'))):
        h.update(p.name.encode()+p.read_bytes())
    return h.hexdigest()
def book():
    return dict(balance=100000.,position=None,closed=[],equity=100000.,peak=100000.,max_dd=0.,daily={})
def initial(start):
    return dict(start=stamp(start),policy=policy(),real_orders=False,live=book(),replay=book(),sessions=[],signals=[],quote=None,updates=0,day=None)
def mark(b,t,price):
    p=b['position'];eq=b['balance']
    if p:
        eq+=p['ounces']*(p['sign']*(price-p['price'])-fee*(price+p['price']))
        p.update(mark=price,asof=stamp(t))
    b['equity']=eq;b['peak']=max(eq,b['peak']);b['max_dd']=max(b['max_dd'],1-eq/b['peak'])
    b['daily'][str(t.date())]=eq
def enter(b,o,t,price):
    assert not b['position'] and b['balance']>0 and t>=ts(o['planned'])
    dist=o['distance'];q=min(b['balance']/price,.0025*b['balance']/dist)
    s=o['sign'];stop=price-s*dist
    b['position']=dict(signal=o['decision'],entry=stamp(t),rule=o['rule'],sign=s,price=price,ounces=q,
        initial_stop=stop,stop=stop,deadline=o['deadline'],distance=dist,extend=False,trailing=False)
    mark(b,t,price)
def close(b,t,price,why):
    p=b['position'];q=p['ounces'];costs=fee*q*(price+p['price'])
    net=p['sign']*(price-p['price'])*q-costs
    b['closed'].append(dict(**p,exit=stamp(t),exit_price=price,reason=why,fees=costs,net=net,net_R=net/(q*p['distance']),return_pct=100*net/b['balance'],processed=stamp(now())))
    b['position']=None;b['balance']+=net;mark(b,t,price)
def manage(b,t,op,hi,lo,last):
    p=b['position'];s=p['sign'];d=ts(p['deadline']);end=d.normalize()+20*H
    if s*((lo if s>0 else hi)-p['stop'])<=0:
        close(b,t, min(s*op,s*p['stop'])*s,'trailing' if p['trailing'] else 'stop')
        return
    if p['trailing']:
        if t>=end:close(b,t,last,'time');return
        p['stop']=s*max(s*p['stop'],(hi if s>0 else -lo)-p['distance'])
    elif t>=d:
        if not p['extend'] or t>=end:close(b,t,last,'time');return
        p.update(trailing=True,stop=p['price'])
    elif p['rule']=='Trend' and d<end and d-M<=t<d:
        p['extend']=s*(last-p['price'])>=p['distance']
    mark(b,t,last)
def spot(state,t,x):
    if state['quote'] and t<=ts(state['quote']['time']):return
    state['quote']=dict(time=stamp(t),price=x)
    b=state['live']
    if b['position']:manage(b,t,x,x,x,x)
    if not state['signals']:return
    o=state['signals'][-1]
    if o['live']!='pending':return
    if t>=min(ts(o['decision'])+pd.Timedelta(minutes=90),ts(o['deadline'])):o['live']='expired';return
    if t<=ts(o['detected']) or t<ts(o['planned']):return
    if b['position']:o['live']='busy';return
    enter(b,o,t,x);o['live']='filled'
def replay(state,o,rows,through):
    b=state['replay']
    if o['replay']!='pending' and o['replay']!='open':return
    cursor=ts(o.get('cursor',o['planned']))
    while cursor+M<=through:
        if cursor not in rows.index:
            if b['position']:close(b,cursor+M,b['position']['stop'],'missing bar at stop')
            o['replay']='missing bar';return
        f=rows.loc[cursor];op=float(f.open)
        if o['replay']=='pending':
            enter(b,o,cursor,op);o['replay']='open'
        cursor+=M
        manage(b,cursor,op,float(f.high),float(f.low),float(f.close))
        o['cursor']=stamp(cursor)
        if b['position'] is None:o['replay']='closed';return
def decision(state,t,k,df,mac):
    a,prior,pred,zone,signals=forecast(df,k,t,mac)
    j=int(np.argmax(pred));side=['buy','sell'][j]
    event=dict(time=stamp(t),window=sessions[k][0],buy=float(pred[0]),sell=float(pred[1]),atr=a,processed=stamp(now()))
    state['sessions'].append(event)
    if k==5:
        event['zone']=zone
        if not (zone and j==1 and state['first']=='sell'):
            event['reason']='Short confirmations incomplete';return
    else:
        if pred[j]<=0 or pred[0]==pred[1]:
            event['reason']='No positive lead';return
        state['first']=side
        # Calendar-indexed seed stays deterministic across retries and feed outages.
        means=simulate(k,t.toordinal(),j,prior,a,signals)
        event['paths']=means
        event['cost_fraction']=.0008*prior/(2*a)
        if not all(r[j]>max(0,r[1-j]) for r in means):
            event['reason']='Path check failed';return
        if event['cost_fraction']>.12:
            event['reason']='Cost screen failed';return
    event['reason']='Signal accepted'
    state['signals'].append(dict(decision=stamp(t),detected=stamp(now()),rule='Triple' if k==5 else 'Trend',
        sign=1-2*j,distance=a if k==5 else 2*a,planned=stamp(t+M),deadline=stamp(t+sessions[k][4]*M),
        live='pending',replay='pending'))
def load_hours(day,n):
    def get(i):
        try:return bars(day+i*H,True)
        except ValueError:return None
    with cf.ThreadPoolExecutor(4) as pool:frames=list(pool.map(get,range(n)))
    i=next((j for j,r in enumerate(frames) if r is None),len(frames))
    return pd.concat(frames[:i]) if i else pd.DataFrame(),day+i*H
def run_day(state,day,cut):
    date=str(day.date())
    if state['day']!=date:
        state.update(day=date,first=None)
    n=min(int((cut-day)/H),21)
    if n<1:return 'Waiting for first hour'
    events=[(t,k) for t,k in sorted(clocks(day)) if stamp(t) not in {e['time'] for e in state['sessions'][-6:]}]
    orders=[s for s in state['signals'][-1:] if ts(s['decision']).normalize()==day]
    if orders and orders[0]['replay'] not in ['pending','open']:return 'Session complete'
    if not orders and not any((state['first'] is None and k!=5 or state['first']=='sell' and k==5) for t,k in events):
        return 'No more eligible windows'
    rows,through=load_hours(day,n)
    if not rows.empty:state['bar_through']=stamp(rows.index.max()+M)
    if not orders:
        features=None
        for t,k in events:
            if t>through:break
            if (k!=5 and state['first'] is not None) or (k==5 and state['first']!='sell'):continue
            if features is None:
                features=pd.concat([history(day),rows]);mac=context(day)
                state['context']=str(mac.index[-1].date())
            decision(state,t,k,features,mac)
            if state['signals'] and ts(state['signals'][-1]['decision'])==t:
                orders=state['signals'][-1:];break
    if orders:replay(state,orders[0],rows,through)
    return 'Waiting for tick file' if through<day+n*H else 'Processed available bars'
def cycle(s):
    cut=now()
    assert s['policy']==policy() and s['real_orders'] is False
    assert not s.get('asof') or ts(s['asof'])<=cut
    def quote():
        try:spot(s,*live());s['feed']='OK'
        except (ValueError,TimeoutError,OSError,KeyError):s['feed']='Quote unavailable or stale'
    quote()
    day=cut.normalize()
    if s['signals'] and s['signals'][-1]['replay'] in ['pending','open']:
        prior=ts(s['signals'][-1]['decision']).normalize()
        if prior<day:
            try:run_day(s,prior,cut)
            except (ValueError,OSError):pass
            if s['signals'][-1]['replay'] in ['pending','open']:
                s['status']='Paused for prior session data';return
    if day<ts(s['start']):s['status']='Warm-up • awaiting first full UTC session'
    elif day.weekday()>=5:s['status']='Weekend'
    else:
        try:s['status']=run_day(s,day,cut)
        except (ValueError,OSError) as err:
            print(type(err).__name__,str(err)[:80]);s['status']='Waiting for complete data'
    if s['signals'] and s['signals'][-1]['live']=='pending':quote()
    for b in (s['live'],s['replay']):
        if not b['position']:mark(b,cut,0)
if __name__=='__main__':
    p=Path('ledger.json')
    s=json.loads(p.read_text())
    cycle(s)
    s['asof']=stamp(now());s['updates']+=1
    assert len({o['decision'][:10] for o in s['signals']})==len(s['signals'])
    for b in (s['live'],s['replay']):
        assert abs(b['balance']-100000-sum(x['net'] for x in b['closed']))<1e-5
    p.write_text(json.dumps(s,indent=1,allow_nan=False)+'\n')
    print(s['asof'],s['feed'],s['status'],len(s['signals']))
