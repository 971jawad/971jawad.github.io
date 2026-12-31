"""Parallel QQQ bar replay. No write access to the observed account."""
from engine import opening, session, DATES, START
from feed import read, local
import time, math

KEY='QQQ_replay'
LOCKED=('signal','target','detected','side','checked','move','band')
def step(ledger,hist,snapshot,now):
    source=ledger['books']['QQQ']
    b=ledger.setdefault(KEY,dict(rows=[],created=now))
    for k in ('sampled','quoteTime','lag','ready','firstBand','nextDay'):
        if k in source:b[k]=source[k]
    rows=b['rows']
    for ix,original in enumerate(source['rows']):
        if ix==len(rows):rows.append(dict(date=original['date'],state='watching'))
        r=rows[ix]
        if r['date']!=original['date']:raise ValueError('QQQ replay session mismatch')
        if r['state'] in ('flat','closed'):continue
        if r['state']=='watching' and 'signal' not in r:
            # Use only the frozen signal fields, never actual fills, exits or profit.
            if 'signal' in original:
                r.clear()
                r.update(date=original['date'],state='pending',**{k:original[k] for k in LOCKED})
            elif original['state']=='flat':
                r.update(state='flat',checked=360)
                continue
            elif original['state']=='watching':
                r.update(checked=original.get('checked',0),move=original.get('move'),band=original.get('band'))
                continue
        session(r,KEY,hist,snapshot,now)
    verify(ledger)

def verify(ledger):
    b=ledger[KEY]
    rows=b['rows']
    if [x['date'] for x in rows]!=DATES[DATES.index(START):DATES.index(START)+len(rows)]:
        raise ValueError('Invalid QQQ replay chronology')
    for r in rows:
        if 'signal' not in r:continue
        t=opening(r['date'])
        if r['signal']!=t+60*r['checked'] or r['target']!=r['signal']+60 or r['side'] not in (-1,1):
            raise ValueError('Invalid QQQ signal')
        if 'entry' in r:
            if r['entryTime']!=r['target'] or r['entrySeen']<r['entryTime']+60:
                raise ValueError('Early replay entry')
        if r['state']=='closed':
            if r['exitTime'] not in (t+388*60,t+389*60) or r['exitSeen']<r['exitTime']+60 or r['exitTime']<=r['entryTime']:
                raise ValueError('Early replay exit')
            cost=(r['entry']+r['exit'])*.00015
            net=.25*(r['side']*(r['exit']-r['entry'])-cost)/r['entry']
            if not math.isclose(net,r['net'],abs_tol=1e-11):raise ValueError('Replay net mismatch')

def history_for_late_days(symbol,rows,snapshot,now):
    # Prior sessions only. Never put recovered observations into the fresh quote feed.
    today=str(local(now).date())
    days=dict(snapshot['days'])
    for r in rows:
        day=r['date']
        if day>=today or r['state'] in ('flat','closed'):continue
        start=opening(day)
        if now-start>29*86400:continue
        if len(days.get(day,{}))>=390:continue
        try:
            found=read(symbol,'1m',(start,start+390*60))['days'].get(day,{})
            if found:days[day]={**found,**days.get(day,{})}
        except Exception as err:
            print('No recovery data',symbol,day,str(err)[:80])
    return dict(snapshot,days=days)

def catchup_due(ledger,now):
    if now-ledger['updated']<1800:return False
    prior=next((d for d in reversed(DATES) if d>=START and opening(d)+390*60<=now),None)
    if not prior:return False
    for b in [ledger['books']['NQ'],ledger.get(KEY,{'rows':[]})]:
        if not b['rows'] or b['rows'][-1]['date']<prior:return True
        if any(r['state'] in ('pending','watching','open','unpriced') and
               390*60<=now-opening(r['date'])<29*86400 for r in b['rows']):return True
    return False
