"""Scheduled worker. The only write is a conditional commit to the tracker branch."""
import json, time, base64, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from engine import DATES, START, SYMBOLS, CHECKS, opening, update, local
from feed import read
import replay

REPO='971jawad/971jawad.github.io'
PATH='repos/'+REPO+'/contents/ledger.json'
BRANCH='nq-ledger'

def api(url, payload=None, raw=False):
    args=['gh','api',url]
    if payload is not None:
        args += ['--method','PUT','--input','-','--jq','.content.sha']
    if raw:
        args += ['-H','Accept: application/vnd.github.raw+json']
    response=subprocess.run(args,input=json.dumps(payload) if payload else None,
                            text=True,check=True,stdout=subprocess.PIPE,timeout=30)
    return response.stdout.strip()

def load():
    doc=json.loads(api(PATH+'?ref='+BRANCH))
    if doc['encoding']=='base64':
        ledger=json.loads(base64.b64decode(doc['content']))
    else:
        ledger=json.loads(api(PATH+'?ref='+BRANCH,raw=True))
    if (ledger['version'],ledger['start'],ledger['capital'],ledger['allocation'])!=(1,START,100000,.25):
        raise ValueError('Unexpected book version')
    for name in SYMBOLS:
        rows=ledger['books'][name]['rows']
        if [r['date'] for r in rows]!=DATES[DATES.index(START):DATES.index(START)+len(rows)]:
            raise ValueError('Ledger sequence invalid')
    return doc['sha'],ledger

def save(sha,ledger):
    data=(json.dumps(ledger,separators=(',',':'),allow_nan=False)+'\n').encode()
    return api(PATH,dict(sha=sha,branch=BRANCH,message='Nasdaq paper checkpoint',
                         content=base64.b64encode(data).decode()))

def fetch_book(symbol,cache,wide):
    if symbol not in cache:
        cache[symbol]=read(symbol,'30m','1mo')['days']
    snapshot=read(symbol,'1m','5d' if wide else '1d')
    return cache[symbol],snapshot,int(time.time())

def tick(ledger,cache,wide):
    with ThreadPoolExecutor(max_workers=2) as executor:
        futures={s:executor.submit(fetch_book,v,cache,wide) for s,v in SYMBOLS.items()}
        for name,future in futures.items():
            book=ledger['books'][name]
            try:
                history,quote,now=future.result()
            except Exception as err:
                print(name,'feed error',str(err)[:160])
                book.update(error='Source unavailable')
                continue
            if name=='NQ' and wide:
                quote=replay.history_for_late_days('NQ=F',book['rows'],quote,now)
                now=int(time.time())
            update(book,name,history,quote,now)
            if name=='QQQ':
                replay.step(ledger,history,quote,now)
                if wide:
                    expanded=replay.history_for_late_days('QQQ',ledger[replay.KEY]['rows'],quote,now)
                    replay.step(ledger,history,expanded,int(time.time()))
            if book['ready']<14:
                cache.pop(SYMBOLS[name],None)
    ledger.update(updated=int(time.time()))

def signature(ledger):
    return json.dumps([[b.get('error'),b['rows'][-2:]] for b in ledger['books'].values()]+[ledger.get(replay.KEY,{}).get('rows',[])])

def wait_time(now,start,books):
    # Poll near decisions, the entry window, and the two exit minutes.
    t=now-start
    windows=[]
    for name,b in books.items():
        if not b['rows']: continue
        row=b['rows'][-1]
        offset=0 if name=='QQQ' else 600
        if row['state']=='watching':
            windows += [(60*m+offset,65) for m in CHECKS if m>row.get('checked',0)]
        if row['state']=='pending':
            windows.append((row['target']-start+offset,65 if name=='QQQ' else 130))
        if row['state']=='open':
            windows.append((388*60+offset,125))
    pause=150
    for edge,width in windows:
        if edge<=t<edge+width:
            return 5
        if t<edge:
            pause=min(pause,edge-t+1)
    return max(1,pause)

def startup_wait(now,day):
    # Retain early GitHub wake-ups without sampling extra premarket quotes.
    # The morning runner is limited to 140 + 194 minutes plus setup.
    start=opening(day)
    if day not in DATES or now<start-140*60 or now>start+475*60:
        return None
    return max(0,start-90*60-now)

def main():
    if os.environ['GITHUB_REPOSITORY']!=REPO:
        raise SystemExit('Wrong destination')
    now=int(time.time())
    day=str(local(now).date())
    start=opening(day)
    running=os.environ.get('GITHUB_EVENT_NAME')=='schedule'
    if running:
        wait=startup_wait(now,day)
        if wait is None:
            # Catch up a missed session or incomplete replay even outside RTH.
            # Single pass only. Preserve the same concurrency group.
            sha,ledger=load()
            if not replay.catchup_due(ledger,now):
                print('Outside full-session monitoring window')
                return
            tick(ledger,{},True)
            save(sha,ledger)
            return
        if wait:
            print('Early wake-up, waiting',wait,'seconds for premarket monitoring')
            time.sleep(wait)
            now=int(time.time())
    # Leave a runner handoff between decision windows.
    handoff=running and now<start+194*60
    until=start+(194 if handoff else 420)*60
    sha,ledger=load()
    cache={}
    first=True
    last=0
    while True:
        before=signature(ledger)
        tick(ledger,cache,first or time.time()>=start+408*60)
        now=ledger['updated']
        done=not running or now>=until
        if first or before!=signature(ledger) or now-last>=270 or done:
            sha=save(sha,ledger)
            last=now
            print(local(now).isoformat(),sha,[(k,b.get('lag'),b.get('ready'),b.get('error'),
                  (b['rows'] or [{}])[-1].get('state')) for k,b in ledger['books'].items()])
        if done:
            if handoff:
                with open(os.environ['GITHUB_OUTPUT'],'a') as output:
                    print('resume=yes',file=output)
            if any(b.get('error') for b in ledger['books'].values()):
                sys.exit('Feed unavailable at checkpoint')
            return
        first=False
        time.sleep(min(until-now,wait_time(now,start,ledger['books'])))

if __name__=='__main__':
    main()
