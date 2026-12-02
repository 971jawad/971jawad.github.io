const label={standard_1_5_atr:"BTC 1.5 ATR",plain_1_atr:"Plain 1 ATR",fresh_1_5_atr:"Fresh gaps",quiet_1_5_atr:"Quiet stretch",both_1_5_atr:"Both overlays"};
const $=id=>document.getElementById(id);
const n=value=>value==null?"—":Number(value).toFixed(2);
const pct=value=>value==null?"—":n(value)+"%";
const usd=value=>value==null?"—":Number(value).toLocaleString("en-US",{style:"currency",currency:"USD"});
const utc=value=>value?new Date(value).toISOString().slice(0,19).replace("T"," "):"—";
function table(id,rows,columns,empty){
 const body=$(id);body.replaceChildren();
 if(!rows.length){const tr=body.insertRow();const td=tr.insertCell();td.colSpan=columns;td.textContent=empty;return}
 for(const row of rows){const tr=body.insertRow();for(const value of row)tr.insertCell().textContent=value}
}
let ws, retry, update=0;
function connect(){
 ws=new WebSocket("wss://data-stream.binance.vision/ws/btcusdt@bookTicker");
 ws.onmessage=({data})=>{
  const q=JSON.parse(data);
  if(!q.b||!q.a)return;
  const t=Date.now();
  if(t-update<200)return;
  update=t;
  $("bid").textContent=usd(q.b);$("ask").textContent=usd(q.a);$("feed").textContent="Live quote "+utc(t)+" UTC";
 };
 ws.onclose=()=>{$("feed").textContent="Market stream reconnecting";clearTimeout(retry);retry=setTimeout(connect,5000)};
 ws.onerror=()=>ws.close();
}
async function refresh(){
 try{
  const r=await fetch("https://raw.githubusercontent.com/971jawad/971jawad.github.io/main/fvg-paper/stream-status.json",{cache:"no-store"});
  if(!r.ok)throw Error();
  const s=await r.json(), a=s.accounts.standard_1_5_atr, stale=Date.now()-Date.parse(s.last_quote)>8*60000;
  $("saved").textContent=(stale?"Worker snapshot delayed: ":"Worker snapshot: ")+utc(s.last_quote)+" UTC";
  $("health").textContent=s.status+" · "+s.quote_updates.toLocaleString()+" quotes received · "+s.reconnects+" reconnects · Trial starts "+utc(s.started_at)+" UTC";
  $("equity").textContent=usd(a.equity);$("return").textContent=pct(a.metrics.return_pct);
  $("counts").textContent=a.eligible_touches+" eligible touches out of "+a.candidate_touches;
  table("accounts",Object.entries(label).map(([k,title])=>{
   const x=s.accounts[k],m=x.metrics;
   return [title,pct(m.return_pct),m.trades,x.open_positions.length,n(m.profit_factor),pct(m.max_drawdown_pct),n(m.sharpe),n(m.sortino),n(m.calmar)];
  }),9,"Awaiting paper accounts");
  table("ledger",[
   ...a.open_positions.map(t=>["Open",utc(t.entry_time),usd(t.entry),usd(t.stop),usd(t.target),"—","—","—"]),
   ...[...a.closed_trades].reverse().map(t=>["Closed",utc(t.entry_time),usd(t.entry),usd(t.stop),usd(t.target),usd(t.net_pnl),utc(t.exit_time),t.exit_reason])
  ],8,"No BTC paper trades yet");
  table("daily",[...a.daily_equity].reverse().map(p=>[p.time.slice(0,10),usd(p.equity)]),2,"Awaiting first mark");
 }catch{$("saved").textContent="Paper snapshot unavailable"}
}
connect();refresh();setInterval(refresh,30000);
