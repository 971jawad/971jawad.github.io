const names = {bundle:"Six-strategy portfolio",plain:"Plain 1 ATR benchmark",fresh:"Fresh gaps",quiet:"Quiet stretch",both:"Both overlays",btc_bid:"BTC bid-heavy",btc_ask:"BTC ask-heavy"};
const markets = {EURUSD:"EUR/USD",XAUUSD:"Gold",NASDAQ:"Nasdaq-100",BTCUSDT:"Bitcoin"};
const $ = id => document.getElementById(id);
const pct = n => n == null ? "—" : `${n.toFixed(2)}%`;
const money = (n, places=2) => n == null ? "—" : n.toLocaleString("en-US",{style:"currency",currency:"USD",minimumFractionDigits:places,maximumFractionDigits:places});
const num = (n,d=2) => n == null ? "—" : n.toFixed(d);
const utc = date => date ? new Date(date).toISOString().slice(0,16).replace("T"," ")+" UTC" : "—";
let state = {};
const cell = (row, value) => {const td = document.createElement("td");td.textContent=value;row.append(td)};
function rows(id, data, count, blank) {
 const body=$(id);body.replaceChildren();
 for(const values of data){const tr=document.createElement("tr");values.forEach(v=>cell(tr,v));body.append(tr)}
 if(!data.length){const tr=document.createElement("tr");cell(tr,blank);tr.firstChild.colSpan=count;body.append(tr)}
}
function chart(data) {
 const canvas=$("chart"),box=canvas.getBoundingClientRect(),pr=window.devicePixelRatio||1;
 canvas.width=box.width*pr;canvas.height=box.height*pr;
 const ctx=canvas.getContext("2d");ctx.scale(pr,pr);
 $("emptychart").hidden=data.length>0;
 if(!data.length)return;
 const v=data.map(p=>p.equity),lo=Math.min(...v)-5,hi=Math.max(...v)+5;
 const left=60,right=box.width-10,top=12,bottom=box.height-24;
 for(let i=0;i<=4;i++){const y=top+(bottom-top)*i/4;ctx.strokeStyle="#2b3e4c";ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();ctx.font="11px system-ui";ctx.fillStyle="#96a8b6";ctx.fillText(money(hi-(hi-lo)*i/4,0),0,y+3)}
 const x=i=>v.length===1?(right+left)/2:left+(right-left)*i/(v.length-1);
 const y=p=>bottom-(p-lo)*(bottom-top)/(hi-lo);
 ctx.strokeStyle="#70d5be";ctx.lineWidth=2;ctx.beginPath();
 v.forEach((p,i)=>{if(i)ctx.lineTo(x(i),y(p));else ctx.moveTo(x(i),y(p))});
 ctx.stroke();ctx.fillStyle="#70d5be";ctx.beginPath();ctx.arc(x(v.length-1),y(v.at(-1)),3,0,2*Math.PI);ctx.fill();
 ctx.fillStyle="#96a8b6";ctx.fillText(data[0].time.slice(0,10),left,bottom+17);
 if(data.length>1)ctx.fillText(data.at(-1).time.slice(0,10),right-65,bottom+17);
}
function refreshChoice(){
 const selected=state.arms?.[$("portfolio").value];const m=selected?.metrics||{};
 $("equity").textContent=money(selected?.equity);$("net").textContent=pct(m.return_pct);$("drawdown").textContent=pct(m.max_drawdown_pct);
 $("net").className=(m.return_pct||0)<0?"loss":(m.return_pct||0)>0?"gain":"";
 $("trades").textContent=m.trades??"—";
 $("ratios").textContent=selected?`Profit factor ${num(m.profit_factor)}  ·  Sharpe ${num(m.sharpe)}  ·  Sortino ${num(m.sortino)}  ·  Calmar ${num(m.calmar)}  ·  ${selected.eligible_touches} eligible of ${selected.candidate_touches} touches`:"";
 rows("open",(selected?.open_positions||[]).map(t=>[markets[t.asset],t.sign===1?"Long":"Short",utc(t.entry_time),num(t.entry,t.asset==="EURUSD"?5:2),num(t.stop,t.asset==="EURUSD"?5:2),num(t.target,t.asset==="EURUSD"?5:2)]),6,"No open paper positions");
 const ledger=selected?.closed_trades||[];
 $("ledgerCount").textContent=`${ledger.length} recorded`;
 rows("ledger",ledger.map(t=>[markets[t.asset],t.sign===1?"Long":"Short",utc(t.entry_time),utc(t.exit_time),money(t.net_pnl),num(t.result_R),t.exit_reason]),7,"No closed paper trades");
 chart(selected?.daily_equity||[]);
}
async function load(){
 const response=await fetch("https://raw.githubusercontent.com/971jawad/971jawad.github.io/main/fvg-paper/status.json",{cache:"no-store"});if(!response.ok)throw Error("Snapshot unavailable");state=await response.json();
 $("poll").textContent=state.as_of?"Latest poll "+utc(state.as_of):state.status;
 $("start").textContent=state.started_at?"Observation start "+utc(state.started_at):"";
 const marketList=$("markets");marketList.replaceChildren();
 for(const [key,label] of Object.entries(markets)){
  const a=state.feeds[key]||{},card=document.createElement("div");card.className="market";
  const title=document.createElement("strong");title.textContent=label;card.append(title);
  for(const line of [a.source||"Awaiting feed",a.direction|| (key==="BTCUSDT"?"Long only":"Long and short")]){
   const p=document.createElement("p");p.textContent=line;card.append(p)
  }
  const msg=document.createElement("small");msg.className=a.status==="Current"?"healthy":"warning";
  msg.textContent=a.last_closed_quote?`${a.status} · ${utc(a.last_closed_quote)}`:(a.status||"Waiting");card.append(msg);marketList.append(card)
 }
 $("depth").textContent=state.depth_status?`BTC depth: ${state.depth_status}.`:"";
 const sel=$("portfolio"),previous=sel.value||"bundle";sel.replaceChildren();
 for(const [value,label] of Object.entries(names)){const op=document.createElement("option");op.value=value;op.textContent=label;sel.append(op)}
 sel.value=previous;
 rows("comparison",Object.entries(names).filter(([key])=>state.arms[key]).map(([key,label])=>{const a=state.arms[key];return [label,pct(a.metrics.return_pct),pct(a.metrics.max_drawdown_pct),a.closed_long,a.closed_short,a.open_positions.length]}),6,"Awaiting portfolio marks");
 refreshChoice();
}
$("portfolio").addEventListener("change",refreshChoice);
window.addEventListener("resize",refreshChoice);
const request=()=>load().catch(()=>{$("poll").textContent="Latest snapshot unavailable"});
request();setInterval(request,60000);
