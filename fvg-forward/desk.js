'use strict';
const el=id=>document.getElementById(id), price=(k,x)=>x==null?'—':x.toLocaleString('en-US',{minimumFractionDigits:k==='EUR/USD'?5:2,maximumFractionDigits:k==='EUR/USD'?5:2}), cash=x=>x.toLocaleString('en-US',{style:'currency',currency:'USD'}),pct=x=>(100*x).toFixed(2)+'%',utc=t=>t?new Date(t*1000).toISOString().slice(0,19).replace('T',' '):'—',side=s=>s===1?'Buy':s===-1?'Sell':'—';
const feeds={'Bitcoin':'BTC-USD · Long only','EUR/USD':'EURUSD=X · FX','Gold':'GC=F · Futures','Nasdaq':'NQ=F · Futures'};
let mode=location.hash==='#lagged'?'lagged':location.hash==='#book'?'book':'replay',data,exported=[];
function add(parent,tag,text,cls=''){
 const e=document.createElement(tag);e.textContent=text;e.className=cls;parent.append(e);return e;
}
function table(id,head,rows,empty){
 const box=el(id);box.replaceChildren();
 if(!rows.length){add(box,'p',empty);return}
 const t=add(box,'table','');
 [head,...rows].forEach((row,i)=>{const tr=t.insertRow();for(const v of row)add(tr,i?'td':'th',v)})
}
const titles={book:'Fresh quotes',lagged:'Delayed quotes',replay:'Bar replay'};
function elapsed(seconds){
 if(!Number.isFinite(seconds))return '—';
 const n=Math.floor(Math.max(0,seconds));
 return n<60?n+'s':n<3600?Math.floor(n/60)+'m '+n%60+'s':Math.floor(n/3600)+'h '+Math.floor(n%3600/60)+'m';
}
function decision(q){
 const k={book:'live',lagged:'lagged',replay:'shadow'}[mode],status=q[k];
 if(status==='expired')return q.detected>=q.time+7200?'Detected after 2h expiry':'No eligible fresh quote before expiry';
 if(status==='before start')return 'Before this trial started';
 if(status==='invalid price')return q[k+'_check']?.result==='entry through stop'?'First quote past stop':'Price outside valid stop or target range';
 return ({busy:'Already exposed or waiting',filled:mode==='replay'?'Simulated fill':'Paper fill',pending:'Waiting for eligible price','missed open':'Missing replay entry bar'})[status]||status||'—'
}
function summary(){
 for(const [key,title] of Object.entries(titles)){
  const b=el(key),books=Object.values(data.markets).map(m=>m[key]).filter(Boolean);
  const n=books.reduce((a,x)=>a+x.trades.length,0),open=books.filter(x=>x.position).length;
  b.replaceChildren();
  add(b,'span',title);add(b,'span',open+' open','value');
  add(b,'span',n+' closed · '+(key==='replay'?'simulation':'forward'),'legend')
 }
}
function render(){
 for(const key of ['book','lagged','replay'])el(key).setAttribute('aria-pressed',String(mode===key));
 el('desc').textContent=mode==='book'?'Fills need a newer quote after detection, at most 90 seconds old when observed. Signals expire two hours after the retest closes.':mode==='lagged'?'Separate forward comparison for EUR/USD, gold and Nasdaq. Uses quotes up to 15 minutes old only when their exchange or provider time follows detection.':'Delayed paper replay. Entries use the bar open 15 minutes after the completed retest. Detection can occur later. This view includes simulated fills only.';
 if(!data)return;
 summary();
 const now=Date.now()/1000, lag=now-data.asof,health=el('health');health.replaceChildren();
 add(health,'strong',!data.runs?'Waiting for first checkpoint':lag>420?'Checkpoint overdue':now<data.start?'Warm-up · waiting for launch':'Last update '+elapsed(lag)+' ago',!data.runs||lag>420?'wait':'good');
 add(health,'span','   ·   Last checkpoint '+utc(data.asof)+'   ·   '+data.runs+' checks   ·   Start '+utc(mode==='lagged'?data.lagged_since:data.start),'muted sub');
 const cards=el('cards');cards.replaceChildren();
 const stats=[],positions=[],signals=[],trades=[],events=[];
 for(const [name,m] of Object.entries(data.markets)){
  if(!m[mode])continue;
  const b=m[mode],p=b.position,tr=b.trades,n=tr.length,quote=m.quote;
  const card=add(cards,'article','');add(card,'h2',name);add(card,'small',feeds[name]);add(card,'div',price(name,quote?.price),'price');
  const ageAtCheck=quote&&m.attempt?m.attempt-quote.time:null;
  const fresh=ageAtCheck!==null && ageAtCheck>=0 && ageAtCheck<=90 && ['Fresh','No new quote'].includes(m.quality);
  const pending=m.signals.some(x=>(mode==='lagged'?x.lagged:x.live)==='pending');
  const delay=m.lagged_received&&m.lagged_last?m.lagged_received-m.lagged_last:null;
  const accepted=delay!==null && delay<=900 && data.asof-m.lagged_received<180;
  const delayed=ageAtCheck>90&&ageAtCheck<=900;
  const good=mode==='lagged'?accepted:mode==='replay'?m.status==='Current':fresh;
  const warn=m.status.startsWith('Feed unavailable');
  const label=lag>420?'Checkpoint delayed':warn?'Bar feed unavailable':mode==='replay'?(good?'Bars current':'Check last bar'):m.quality==='Unavailable'?'Quote unavailable':mode==='lagged'&&accepted?(delayed?'Delayed sample accepted':'Sample accepted'):fresh?'Fresh at check':delayed?'Over 90s · delayed':'Stale or closed';
  add(card,'small',label,good&&lag<=420&&!warn?'good':'wait');
  add(card,'p',m.source||'Awaiting source');
  add(card,'p','Quote '+utc(quote?.time));
  if(ageAtCheck!==null&&ageAtCheck>=0)add(card,'p','Age at check · '+(ageAtCheck<120?ageAtCheck+'s':ageAtCheck<7200?Math.floor(ageAtCheck/60)+'m':Math.floor(ageAtCheck/3600)+'h'));
  add(card,'p','Bars to '+utc(m.through));
  if(mode==='lagged'&&ageAtCheck>900)add(card,'p','Quote beyond 15m limit','wait');
  if(mode==='lagged')add(card,'p',(m.lagged_samples||0)+' samples · last received '+utc(m.lagged_received));
  if(mode==='book'&&delayed)add(card,'p','See delayed quotes for separate tracking','wait');
  if(mode!=='replay'&&pending)add(card,'p','Pending · waiting for a new quote','wait');
  add(card,'p',m.zones.length+' active gaps · '+m.counts.tests+' retests','limits');
  add(card,'p',p?(p.side===1?'Long':'Short')+' · '+cash(b.equity-b.balance):'Flat · '+m.counts.signals+' signals',p?'good':'muted');
  for(const z of m.zones)add(card,'p',(z.side===1?'Buy':'Sell')+' zone · '+price(name,z.low)+' – '+price(name,z.high)+' · '+(24-z.age)+'h left','zone');
  const last=m.events.at(-1);
  if(last)add(card,'p','Last decision · '+last.kind+' · '+utc(last.time),'sub');
  const win=tr.filter(x=>x.net>0),gain=win.reduce((s,x)=>s+x.net,0),loss=tr.reduce((s,x)=>s+Math.max(0,-x.net),0);
  stats.push([name,cash(b.equity),pct(b.equity/10000-1),pct(b.dd),n,n?pct(win.length/n):'—',loss?(gain/loss).toFixed(2):'—',n?(tr.reduce((s,x)=>s+x.net_R,0)/n).toFixed(2):'—']);
  if(p)positions.push([name,side(p.side),utc(p.time),price(name,p.entry),price(name,p.stop),price(name,p.target),price(name,p.mark),cash(b.equity-b.balance)]);
  for(const q of m.signals)signals.push([q.time,name,side(q.side),utc(q.detected),elapsed(q.detected-q.time),decision(q)]);
  for(const t of tr)trades.push({...t,name,detected:m.signals.find(x=>x.time===t.signal)?.detected});
  for(const z of m.events)events.push([z.time,name,z.kind,side(z.side),utc(z.formed),price(name,z.eq)]);
 }
 const pendingCount=signals.filter(r=>r.at(-1)==='Waiting for eligible price').length;
 const thisBook=Object.values(data.markets).filter(m=>m[mode]);
 const active=thisBook.reduce((n,m)=>n+m.zones.length,0);
 const eligible=signals.filter(row=>row.at(-1)!=='Before this trial started');
 el('headline').textContent=(mode==='replay'?'Delayed bar simulation':'Forward paper trading')+' · '+positions.length+' open · '+trades.length+' closed';
 const reasons=new Map();
 for(const row of eligible){
   const k=row.at(-1);reasons.set(k,(reasons.get(k)||0)+1)
 }
 el('why').textContent=eligible.length+' qualifying signals since start · '+active+' active gaps · '+pendingCount+' pending. '+(eligible.length?[...reasons].map(([r,n])=>r+' ('+n+')').join(' · '):'Waiting for a first retest that passes equilibrium.')+(lag>420?' Updates are late. Prices and positions may have changed.':'');
 table('stats',['Market','Equity','Return','Max DD','Closed','Win rate','Profit factor','Mean net R'],stats);
 table('positions',['Market','Side','Entry time','Entry','Stop','Target','Mark','Net P&L'],positions,'No open paper positions.');
 const recent=a=>a.sort((x,y)=>y[0]-x[0]).slice(0,50).map(([t,...r])=>[utc(t),...r]);
 table('signals',['Retest close','Market','Side','Detected','Delay','Outcome'],recent(signals),'No qualifying retest yet.');
 table('events',['Time','Market','Decision','Side','Gap formed','Equilibrium'],recent(events),'Waiting for the first qualifying three-candle gap.');
 trades.sort((a,b)=>b.exit_time-a.exit_time);
 table('trades',['Market','Side','Opened','Closed','Entry','Exit','Reason','Costs','Net','Net R'],trades.slice(0,50).map(t=>[t.name,side(t.side),utc(t.time),utc(t.exit_time),price(t.name,t.entry),price(t.name,t.exit),t.reason,cash(t.cost),cash(t.net),t.net_R.toFixed(2)]),'No completed trades in this view.');
 exported=trades;el('csv').disabled=!trades.length
}
el('csv').onclick=()=>{
 const columns=['name','side','signal','detected','time','exit_time','qty','entry','observed','entry_source','stop','target','exit','exit_observed','exit_source','reason','cost','net','net_R','return_pct'];
 const out=[columns.join(','),...exported.map(t=>columns.map(k=>['signal','detected','time','exit_time','observed','exit_observed'].includes(k)&&t[k]?new Date(t[k]*1000).toISOString():t[k]).join(','))];
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([out.join('\n')],{type:'text/csv'}));a.download='fvg-'+mode+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};

const raw='https://raw.githubusercontent.com/971jawad/971jawad.github.io/fvg-forward-ledger/ledger.json';
const api='https://api.github.com/repos/971jawad/971jawad.github.io/contents/ledger.json?ref=fvg-forward-ledger';
let loading=false,lastApi=0;
async function read(url){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);
 try{
  const r=await fetch(url,{cache:'no-store',signal:controller.signal,headers:url===api?{Accept:'application/vnd.github.raw+json'}:{}});
  if(!r.ok)throw Error('HTTP '+r.status);
  let s=await r.json();
  if(s.encoding==='base64'&&s.content)s=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.content),c=>c.charCodeAt(0))));
  if(s.real_orders!==false||s.version!==1||!Number.isFinite(s.asof)||!Number.isInteger(s.runs)||Object.keys(s.markets).length!==4)throw Error('Invalid ledger');
  return s
 }finally{clearTimeout(timer)}
}
async function refresh(manual=false){
 if(loading)return;
 loading=true;el('reload').disabled=true;
 try{
  let next;
  try{next=await read(raw+'?v='+Math.floor(Date.now()/30000))}catch{}
  if((manual||!next||Date.now()/1000-next.asof>270)&&(!lastApi||Date.now()-lastApi>=120000)){
   lastApi=Date.now();
   try{const backup=await read(api);if(!next||backup.runs>next.runs)next=backup}catch{}
  }
  if(!next)throw Error('No current response');
  if(!data||next.runs>=data.runs)data=next;
  render();el('notice').textContent='';
  el('read').textContent='Page checked '+utc(Date.now()/1000)+' · Refreshes every 30s';
 }catch(err){
  if(!data)el('health').textContent='Waiting for GitHub';
  el('notice').textContent='Could not load the ledger. Any figures shown may be stale. Retrying in 30 seconds.';
  el('read').textContent='Last request failed';
 }finally{loading=false;el('reload').disabled=false}
}
for(const key of Object.keys(titles))el(key).onclick=()=>{mode=key;history.replaceState(null,'','#'+key);render()};
el('reload').onclick=()=>refresh(true);
window.addEventListener('hashchange',()=>{const h=location.hash.slice(1);mode=Object.hasOwn(titles,h)?h:'replay';render()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
render();refresh();setInterval(()=>{if(!document.hidden)refresh()},30000);
