'use strict';
const el=id=>document.getElementById(id);
let book=location.hash==='#live'?'live':'replay',state,latest=0;
const usd=x=>x.toLocaleString('en-US',{style:'currency',currency:'USD'}),pct=x=>(100*x).toFixed(2)+'%',dt=t=>t?t.slice(0,16).replace('T',' ')+' UTC':'—';
function table(id,head,rows,empty){
 const wrap=el(id);wrap.replaceChildren();
 if(!rows.length){const p=document.createElement('p');p.textContent=empty;wrap.append(p);return}
 const t=document.createElement('table');
 [head,...rows].forEach((r,i)=>{const tr=t.insertRow();for(const val of r){const c=document.createElement(i?'td':'th');c.textContent=val;tr.append(c)}});
 wrap.append(t)
}
function quote(t,p){
 let n=Date.parse(t);if(!Number.isFinite(n)||n<latest||n>Date.now()+10000||!(p>0))return;
 latest=n;el('spot').textContent=usd(p);age()
}
function age(){
 if(!latest)return;
 const s=Math.round((Date.now()-latest)/1000);
 el('qt').textContent=dt(new Date(latest).toISOString())+' · '+(s>90?'Stale quote':Math.max(s,0)+'s ago');el('qt').className='note '+(s>90?'warn':'ok')
}
async function spot(){
 try{const q=await (await fetch('https://api.gold-api.com/price/XAU',{cache:'no-store'})).json();if(q.symbol==='XAU'&&q.currency==='USD')quote(q.updatedAt,q.price)}catch{if(!latest)el('qt').textContent='Spot unavailable'}
}
function render(){
 for(const id of ['live','replay'])el(id).classList.toggle('on',book===id);
 el('desc').textContent=book==='live'?'First fresh spot sample after detection and planned entry. Signals expire 90 minutes after the decision. Stops and exits use sampled quotes.':'Delayed paper replay. After each qualifying decision, the simulation waits five minutes of market time and uses the scheduled bar open. Files can arrive later.';
 if(!state)return;
 const s=state,b=s[book],p=b.position,tr=b.closed,n=tr.length;
 if(s.quote)quote(s.quote.time,s.quote.price);
 const stale=Date.now()-Date.parse(s.asof)>1800000;
 const waiting=s.status==='Waiting for tick file';
 const status=waiting?'Waiting for missing Dukascopy tick data. New decisions need complete bars.':s.status;
 el('alert').textContent=s.asof?(stale?'Delayed heartbeat · ':'')+status+' · Spot quote '+s.feed:'Waiting for the first GitHub checkpoint';
 el('alert').className=(waiting||stale||s.feed!=='OK')?'warn':'';
 const reasons=new Map();
 for(const d of s.sessions)reasons.set(d.reason,(reasons.get(d.reason)||0)+1);
 el('why').textContent=s.sessions.length+' decisions · '+s.signals.length+' qualifying signals. '+[...reasons].map(([k,n])=>k+' ('+n+')').join(' · ');

 el('meta').textContent='Start '+dt(s.start)+'  ·  Last run '+dt(s.asof)+'  ·  Bars through '+dt(s.bar_through)+'  ·  '+s.updates+' checks';
 let gains=tr.reduce((a,t)=>a+Math.max(0,t.net),0),losses=tr.reduce((a,t)=>a+Math.max(0,-t.net),0);
 const m=[['Equity',usd(b.equity)],['Net return',pct(b.equity/1e5-1)],['Max drawdown',pct(b.max_dd)],['Closed trades',n],['Balance',usd(b.balance)],['Win rate',n?pct(tr.filter(t=>t.net>0).length/n):'—'],['Profit factor',losses?(gains/losses).toFixed(2):'—'],['Net per trade',n?usd((b.balance-1e5)/n):'—']];
 el('metrics').replaceChildren();
 for(const [title,v] of m){const cell=document.createElement('div'),l=document.createElement('small'),f=document.createElement('b');l.textContent=title;f.textContent=v;cell.append(l,f);el('metrics').append(cell)}
 const values=[100000,...Object.values(b.daily)],lo=Math.min(...values),hi=Math.max(...values);
 el('graph').replaceChildren();
 if(hi>lo){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),line=document.createElementNS(svg.namespaceURI,'polyline');svg.setAttribute('viewBox','0 0 800 100');svg.setAttribute('preserveAspectRatio','none');line.setAttribute('points',values.map((v,i)=>[800*i/(values.length-1),95-90*(v-lo)/(hi-lo)].join(',')).join(' '));line.setAttribute('stroke','#78dbbf');line.setAttribute('fill','none');line.setAttribute('stroke-width','2');svg.append(line);el('graph').append(svg)}
 el('position').textContent=p?[p.sign===1?'LONG':'SHORT',p.ounces.toFixed(3)+' oz','Entry '+usd(p.price),'Stop '+usd(p.stop),'Mark '+usd(p.mark),dt(p.asof)].join(' · '):'Flat · No open paper position';
 table('signals',['Decision','Detected','Rule','Direction','Status'],[...s.signals].reverse().slice(0,30).map(o=>[dt(o.decision),dt(o.detected),o.rule,o.sign===1?'Buy':'Sell',o[book]]),'No qualifying signal recorded yet.');
 table('closed',['Entry','Exit','Side','Fill → Exit','Reason','Costs','Net','Net R'],[...tr].reverse().slice(0,30).map(o=>[dt(o.entry),dt(o.exit),o.sign===1?'Buy':'Sell',usd(o.price)+' → '+usd(o.exit_price),o.reason,usd(o.fees),usd(o.net),o.net_R.toFixed(2)]),'No completed trades in this book.');
 table('log',['Decision','Window','Buy','Sell','Outcome'],s.sessions.slice(-25).reverse().map(r=>[dt(r.time),r.window,r.buy.toFixed(3),r.sell.toFixed(3),r.reason]),'Waiting for the first eligible decision window.');
 el('hash').textContent='Policy SHA-256 · '+s.policy.slice(0,16)+'…'
}
async function readGold(url,api=false){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),10000);
 try{
  const r=await fetch(url,{signal:ctrl.signal,cache:'no-store',headers:api?{Accept:'application/vnd.github.raw+json'}:{}});
  if(!r.ok)throw Error();
  let v=await r.json();
  if(v.encoding==='base64')v=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(v.content),c=>c.charCodeAt(0))));
  if(v.real_orders!==false||!Array.isArray(v.sessions)||!Number.isInteger(v.updates))throw Error();
  return v;
 }finally{clearTimeout(timer)}
}
let lastBackup=0,loading=false;
async function ledger(){
 if(loading)return;
 loading=true;
 try{
  let v;
  try{v=await readGold('https://raw.githubusercontent.com/971jawad/971jawad.github.io/gold-ledger/ledger.json?v='+Math.floor(Date.now()/60000))}catch{}
  if((!v||Date.now()-Date.parse(v.asof)>600000)&&Date.now()-lastBackup>180000){
   lastBackup=Date.now();
   try{
    const alt=await readGold('https://api.github.com/repos/971jawad/971jawad.github.io/contents/ledger.json?ref=gold-ledger',true);
    if(!v||alt.updates>v.updates)v=alt;
   }catch{}
  }
  if(!v)throw Error();
  if(!state||v.updates>=state.updates)state=v;
  render()
 }catch{el('alert').textContent='Ledger unavailable · displayed information may be stale'}
 finally{loading=false}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)ledger()});
for(const id of ['live','replay'])el(id).onclick=()=>{book=id;history.replaceState(null,'','#'+id);render()};
window.addEventListener('hashchange',()=>{book=location.hash==='#live'?'live':'replay';render()});
render();spot();ledger();setInterval(age,1000);setInterval(spot,30000);setInterval(ledger,60000)
