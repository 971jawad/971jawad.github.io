const $ = id => document.getElementById(id);
const aliases = {EURUSD:"EUR/USD",XAUUSD:"Gold",NASDAQ:"Nasdaq",
 eur_trail:"EUR/USD trail",gold_dominant:"Gold dominant candle",gold_large_low_cost:"Gold large gap, low cost",
 nas_time_exit:"Nasdaq 48-hour exit",nas_large_with_room:"Nasdaq gap with target room"};
const variants = {bundle:"Main",plain:"Plain 1 ATR",fresh:"Fresh gaps",quiet:"Quiet stretch",both:"Fresh + quiet"};
const fixed = (x,d=2) => x==null?"—":Number(x).toFixed(d);
const pct = x => x==null?"—":fixed(x)+"%";
const usd = x => x==null?"—":Number(x).toLocaleString("en-US",{style:"currency",currency:"USD"});
const utc = x => x?new Date(x).toISOString().slice(0,19).replace("T"," "):"—";
const label = a => variants[a.variant]+(a.variant==="plain"?"":" · "+aliases[a.sleeve]);
let state = {};
function table(id,rows,columns,empty){
 const body=$(id);
 body.replaceChildren();
 if(!rows.length){const td=body.insertRow().insertCell();td.colSpan=columns;td.textContent=empty;return}
 for(const values of rows){const row=body.insertRow();for(const value of values)row.insertCell().textContent=value}
}
function showAccount(){
 const a=state.accounts?.[$("account").value];
 $("detail").textContent=a?usd(a.equity)+" marked equity · "+a.eligible_touches+" eligible of "+a.candidate_touches+" first touches":"";
 const price=n=>fixed(n,a?.asset==="EURUSD"?5:2);
 const side=t=>t.sign===1?"Long":"Short";
 const open=(a?.open_positions||[]).map(t=>["Open",side(t),utc(t.entry_time),price(t.entry),price(t.stop),price(t.target),"—","—","—","—"]);
 const closed=[...(a?.closed_trades||[])].reverse().map(t=>["Closed",side(t),utc(t.entry_time),price(t.entry),price(t.stop),price(t.target),usd(t.net_pnl),fixed(t.result_R),utc(t.exit_time),t.exit_reason]);
 table("trades",[...open,...closed],10,"No paper trades in this account yet");
 table("daily",[...(a?.daily_equity||[])].reverse().map(p=>[p.time.slice(0,10),usd(p.equity)]),2,"Awaiting first equity mark");
}
function showMarket(){
 const market=$("market").value, items=Object.entries(state.accounts||{}).filter(([,a])=>a.asset===market);
 const select=$("account"), previous=select.value;
 select.replaceChildren();
 for(const [key,a] of items){const option=document.createElement("option");option.value=key;option.textContent=label(a);select.append(option)}
 if(items.some(([key])=>key===previous))select.value=previous;
 table("summary",items.map(([,a])=>{
  const m=a.metrics;
  return [label(a),pct(m.return_pct),a.open_positions.length,a.closed_long,a.closed_short,fixed(m.profit_factor),pct(m.max_drawdown_pct),fixed(m.sharpe),fixed(m.sortino),fixed(m.calmar)];
 }),10,"Awaiting strategy results");
 showAccount();
}
async function refresh(){
 try{
  const response=await fetch("https://raw.githubusercontent.com/971jawad/971jawad.github.io/main/fvg-paper/markets-status.json",{cache:"no-store"});
  if(!response.ok)throw Error();
  state=await response.json();
  $("clock").textContent=(Date.now()-Date.parse(state.as_of)>480000?"Snapshot delayed · ":"Paper snapshot · ")+utc(state.as_of)+" UTC";
  $("start").textContent="Forward start "+utc(state.started_at)+" UTC";
  const cards=$("feeds");cards.replaceChildren();
  for(const [asset,name] of Object.entries(aliases).slice(0,3)){
   const f=state.feeds[asset]||{},card=document.createElement("article");card.className="market";
   const title=document.createElement("strong");title.textContent=name;card.append(title);
   const texts=[f.label??"Awaiting quote", f.status??"Awaiting feed"];
   if(f.last_source)texts.push("Source quote "+utc(f.last_source)+" UTC");
   if(f.delay_seconds!=null)texts.push("Feed delay at poll: "+Math.round(f.delay_seconds)+"s");
   for(const text of texts){const p=document.createElement("p");p.textContent=text;card.append(p)}
   cards.append(card);
  }
  showMarket();
 }catch{$("clock").textContent="Worker snapshot unavailable"}
}
$("market").addEventListener("change",showMarket);
$("account").addEventListener("change",showAccount);
refresh();setInterval(refresh,30000);
