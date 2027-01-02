'use strict'
const $ = id=>document.getElementById(id)
const put=(id,text)=>{$(id).textContent=text}
const ny='America/New_York'
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:ny,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:ny})
const stamp=t=>t?clock.format(t*1000):'—'
const dayLabel=(date,year=false)=>new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:ny,month:'short',day:'numeric',year:year?'numeric':undefined})
const usd=v=>v==null?'—':v.toLocaleString('en-US',{style:'currency',currency:'USD'})
const pct=(v,d=2)=>v==null?'—':(v>0?'+':'')+(100*v).toFixed(d)+'%'
const paint=(id,n,s)=>{put(id,s);$(id).className=n>0?'pos':n<0?'neg':''}
const raw='https://raw.githubusercontent.com/971jawad/971jawad.github.io/nq-ledger/ledger.json'
const api='https://api.github.com/repos/971jawad/971jawad.github.io/contents/ledger.json?ref=nq-ledger'
const tabs={qqqr:'QQQ_replay',qqq:'QQQ',nq:'NQ'}
const selected=()=>Object.hasOwn(tabs,location.hash.slice(1))?tabs[location.hash.slice(1)]:'QQQ_replay'
const accountLabel=()=>account==='QQQ_replay'?'QQQ replay':account==='NQ'?'NQ replay':'QQQ'
let ledger, calendar=[], historyData=[], points=[], account=selected(), chartMode='auto', maxRows=12, view=[], offline=false, pending=false
const stateName={watching:'Monitoring',pending:'Waiting',open:'Open',flat:'No signal',closed:'Closed',missed:'Missed',unpriced:'Exit missing',unavailable:'No data'}
const side=r=>r?.side===1?'Long':r?.side===-1?'Short':'—'
const setToggle=(id,value)=>$(id).setAttribute('aria-pressed',value?'true':'false')
function showAlert(s){
  $('alert').hidden=!s
  put('alert',s)
}
function monitor(b,r){
  const now=Date.now()/1000, date=today(), time=clock.format(new Date()), et=time.slice(0,5)
  const active=calendar.includes(date)&&date>=ledger.start&&et>='09:30'&&et<='16:30'
  const stale=active&&(now-ledger.updated>600||now-b.sampled>600)
  const proxy=account==='QQQ', late=active&&et<(proxy?'16:00':'16:10')&&et>=(proxy?'09:31':'09:41')&&b.lag>(proxy?30:720)
  const unpriced=b.rows.some(x=>x.state==='unpriced')
  const warnings=[]
  if(offline)warnings.push('Ledger refresh failed. Showing the last available checkpoint.')
  if(b.error)warnings.push('Market data unavailable. Last successful quote retained.')
  if(stale)warnings.push('The last checkpoint is over 10 minutes old. The runner may be delayed.')
  if(late)warnings.push('Source data was late at the last sample.')
  if(!proxy&&b.rows.some(x=>x.date<date&&['pending','watching'].includes(x.state)))warnings.push('Incomplete past session. Waiting for missing bars.')
  if(unpriced)warnings.push('Missing exit price. Realized performance is incomplete.')
  if(b.ready<14)warnings.push('Insufficient lookback. Signals require all 14 prior observations.')
  showAlert(warnings.join(' '))
  let y=r?.date===date?r:null
  const pre=date<ledger.start
  let status=pre?'Scheduled':y?stateName[y.state]:active?'Awaiting data':'Off hours'
  if(warnings.length)status='Check feed'
  $('status').className='pill'+(warnings.length||y?.state==='missed'||y?.state==='unavailable'?' warn':'')
  put('status',status)
  const next=calendar.find(d=>d>=ledger.start&&(d>date||(d===date&&et<'16:00'))) || b.nextDay
  put('date',y?dayLabel(date,true)+' · '+accountLabel():'Next full session · '+dayLabel(next,true))
  const checked=y?.checked||0
  const minute=570+checked+30
  const target=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0')
  const message={pending:'Entry due '+stamp(y?.target).slice(0,5)+' ET',open:side(y)+' · Exit 15:58 ET',flat:'No breakout',closed:'Session complete',missed:'Entry skipped',unpriced:'Awaiting exit data',unavailable:'Session unavailable'}
  put('moment',message[y?.state]||(y?'Next check · '+target+' ET':'First check · 10:00 ET'))
  $('steps').replaceChildren()
  for(let i=1;i<=12;i++){
    let el=document.createElement('i')
    el.className=i<=checked/30?'on':i===checked/30+1&&(!y||y.state==='watching')?'next':''
    $('steps').append(el)
  }
  put('bandName',checked?'Move / threshold':'10:00 threshold')
  const bound=checked?y.band:b.firstBand
  put('band',(checked?pct(y.move)+' / ':'')+(bound==null?'—':'±'+(bound*100).toFixed(3)+'%'))
  put('warm',(b.ready??0)+' / 14 sessions')
  put('lag',b.lag==null?'—':(b.lag>=60?Math.floor(b.lag/60)+'m ':'')+b.lag%60+'s')
  put('updated',dayLabel(new Date(ledger.updated*1000).toLocaleDateString('sv-SE',{timeZone:ny}))+' · '+stamp(ledger.updated)+' ET')
  put('feed',proxy?'QQQ uses its own ETF quotes. Late entries are skipped.':account==='QQQ_replay'?'QQQ uses the scheduled minute open. Late signals are replayed when data arrive.':'NQ replays delayed futures candles. Fills are recorded after the feed catches up.')
}
function render(){
  put('forward',account==='QQQ'?'Forward':'Replay')
  setToggle('qqqr',account==='QQQ_replay')
  setToggle('qqq',account==='QQQ')
  setToggle('nq',account==='NQ')
  if(!ledger)return
  const b=account==='QQQ_replay'?ledger.QQQ_replay:ledger.books[account]
  if(!b){showAlert('Waiting for the separate QQQ replay checkpoint.');return}
  put('modeNote',account==='QQQ'?'Observed quotes only. Missed signals stay missed.':'Delayed simulation · Uses completed bars in market-time order. The CSV shows when signals and fills were recorded. Results are separate from observed quotes.')
  const last=b.rows.at(-1)
  let equity=ledger.capital, peak=equity, dd=0
  view=b.rows.map(r=>{
    const profit=r.state==='closed'?equity*r.net:null
    equity+=profit??0
    peak=Math.max(peak,equity)
    dd=Math.min(dd,equity/peak-1)
    return {...r,profit,equity}
  })
  const closed=view.filter(r=>r.state==='closed'), won=closed.filter(r=>r.net>0).length
  const change=equity/ledger.capital-1
  put('value',usd(equity))
  put('initial','Started at '+usd(ledger.capital).replace('.00',''))
  paint('pnl',change,usd(equity-ledger.capital))
  put('change',pct(change,Math.abs(change)<.00005?3:2)+' after costs')
  put('drawdown',pct(dd))
  put('total',closed.length.toLocaleString())
  put('wins',closed.length?(100*won/closed.length).toFixed(1)+'% win rate':'No closed trades')
  put('position',last?.state==='open'?side(last):last?.state==='pending'?'Pending':last?.state==='unpriced'?'Unknown':'Flat')
  put('exposure',last?.state==='open'?'25% at entry':'25% target exposure')
  put('bookname',accountLabel()+(account==='NQ'?' · Futures':' · ETF'))
  monitor(b,last)
  fillTable()
  $('split').hidden=!closed.length
  put('split',[1,-1].map(s=>{
    let list=closed.filter(r=>r.side===s)
    return (s===1?'Long':'Short')+' · '+list.length+' trades · '+usd(list.reduce((a,r)=>a+r.profit,0))
  }).join('     /     '))
  $('forward').disabled=!closed.length
  const forward=closed.length>0&&chartMode!=='history'
  setToggle('forward',forward)
  setToggle('history',!forward)
  points=forward?[[ledger.start,0],...view.filter(r=>r.state==='closed').map(r=>[r.date,100*(r.equity/ledger.capital-1)])]:historyData
  put('chartTitle',forward?accountLabel()+' return':'Prior NQ study')
  put('subtitle',forward?'Realized paper return after costs · Since '+dayLabel(ledger.start,true):'Historical returns only · Excluded from paper equity')
  put('note',forward?'Each point represents a closed trade. Idle cash earns zero.':historyData.length?'Jan 2021 – Dec 2026 · 1,482 sessions · Historical NQ trailed the cash benchmark.':'Historical series unavailable.')
  $('key').replaceChildren()
  if(points.length){
    const end=points.at(-1)
    for(let i=1;i<end.length;i++){
      const label=document.createElement('span'), swatch=document.createElement('i')
      swatch.style.background=i===1?'#66e2bf':'#efb66d'
      label.append(swatch,(i===2?'Cash':forward?accountLabel()+' paper':'NQ breakout')+'  '+pct(end[i]/100))
      $('key').append(label)
    }
  }
  draw()
}
function fillTable(){
  const tbody=$('body')
  tbody.replaceChildren()
  $('empty').hidden=view.length>0
  $('csv').disabled=false
  $('more').hidden=maxRows>=view.length
  put('empty','No sessions logged yet. Tracking begins '+dayLabel(ledger.start,true)+'.')
  for(const r of view.slice(-maxRows).reverse()){
    const tr=tbody.insertRow()
    function cell(top, sub, sign){
      const c=tr.insertCell()
      c.textContent=top
      if(sub){const note=document.createElement('small');note.textContent=sub;c.append(note)}
      if(sign)c.className=sign>0?'pos':'neg'
    }
    cell(dayLabel(r.date,true))
    cell(stateName[r.state],r.issue||r.method)
    cell(side(r))
    cell(stamp(r.signal))
    cell(r.entry?.toFixed(2)??'—',r.entryTime?stamp(r.entryTime):'')
    cell(r.exit?.toFixed(2)??'—',r.exitTime?stamp(r.exitTime):'')
    cell(pct(r.net,3),'',r.net)
    cell(usd(r.profit),'',r.profit)
  }
}
function draw(mouse){
  const can=$('lines'), ctx=can.getContext('2d'), ratio=window.devicePixelRatio||1
  const w=can.clientWidth,h=can.clientHeight
  can.width=Math.round(w*ratio);can.height=Math.round(h*ratio)
  ctx.scale(ratio,ratio)
  $('hover').hidden=true
  if(points.length<2||!w)return
  const series=points.flatMap(p=>p.slice(1))
  let lo=Math.min(0,...series),hi=Math.max(0,...series)
  const size=(hi-lo||0.1)/4
  const base=10**Math.floor(Math.log10(size))
  const step=[1,1.5,2,2.5,3,4,5,6,8,10].find(v=>v*base>=size)*base
  lo=Math.floor(lo/step)*step;hi=Math.ceil(hi/step)*step
  if(lo===hi)hi=lo+step
  const left=4,right=w-53,bottom=h-30
  const x=i=>left+(right-left)*i/(points.length-1)
  const y=v=>bottom-(v-lo)/(hi-lo)*(bottom-14)
  ctx.font='11px ui-monospace,monospace'
  ctx.fillStyle='#93a6b5';ctx.textBaseline='middle'
  for(let v=lo;v<=hi+step*.001;v+=step){
    ctx.strokeStyle='#27343d';ctx.beginPath();ctx.moveTo(left,y(v));ctx.lineTo(right,y(v));ctx.stroke()
    ctx.textAlign='right';ctx.fillText(Number(v.toFixed(4))+'%',w-1,y(v))
  }
  const count=Math.min(w<420?3:6,points.length)
  for(let j=0;j<count;j++){
    const k=Math.round((points.length-1)*j/(count-1))
    ctx.textAlign=j===0?'left':j===count-1?'right':'center'
    ctx.fillText(points===historyData?points[k][0].slice(0,4):dayLabel(points[k][0]),x(k),h-9)
  }
  for(let j=points[0].length-1;j>0;j--){
    ctx.beginPath();ctx.lineJoin='round'
    points.forEach((p,i)=>ctx.lineTo(x(i),y(p[j])))
    ctx.strokeStyle=j===1?'#66e2bf':'#efb66d';ctx.lineWidth=j===1?1.65:1.5;ctx.stroke()
    if(j===1){
      const grad=ctx.createLinearGradient(0,10,0,bottom)
      grad.addColorStop(0,'#5ee9bf33');grad.addColorStop(1,'#5ee9bf01')
      ctx.lineTo(right,bottom);ctx.lineTo(left,bottom);ctx.closePath();ctx.fillStyle=grad;ctx.fill()
    }
    ctx.beginPath();ctx.arc(right,y(points.at(-1)[j]),3,0,2*Math.PI);ctx.fillStyle=ctx.strokeStyle;ctx.fill()
  }
  if(mouse!=null){
    const k=Math.max(0,Math.min(points.length-1,Math.round((mouse-left)/(right-left)*(points.length-1))))
    const p=points[k]
    ctx.strokeStyle='#8fa0ad';ctx.lineWidth=1;ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(x(k),10);ctx.lineTo(x(k),bottom);ctx.stroke()
    const tip=$('hover')
    tip.hidden=false
    tip.textContent=dayLabel(p[0],true)+'\n'+(p.length===3?'NQ':accountLabel())+'   '+pct(p[1]/100)+(p.length===3?'\nCash '+pct(p[2]/100):'')
    tip.style.left=Math.max(0,x(k)>w/2?x(k)-tip.offsetWidth-10:x(k)+10)+'px'
    tip.style.top='8px'
  }
}
$('lines').onpointermove=e=>draw(e.offsetX)
$('lines').onpointerleave=()=>draw()
new ResizeObserver(()=>draw()).observe($('chart'))
function switchTab(){account=selected();chartMode='auto';maxRows=12;render()}
for(const id of Object.keys(tabs))$(id).onclick=()=>{history.replaceState(null,'','#'+id);switchTab()}
window.addEventListener('hashchange',switchTab)
for(const mode of ['forward','history'])$(mode).onclick=()=>{chartMode=mode;render()}
$('more').onclick=()=>{maxRows+=25;fillTable()}
$('csv').onclick=()=>{
  const keys=['date','state','side','signal','detected','target','checked','move','band','entry','entryTime','entrySeen','exit','exitTime','exitSeen','cost','method','net','profit','equity','issue']
  const lines=[keys.join(','),...view.map(r=>keys.map(k=>{
    const v=r[k]
    if(v==null)return ''
    if(['signal','detected','target','entryTime','entrySeen','exitTime','exitSeen'].includes(k))return new Date(v*1000).toISOString()
    return typeof v==='number'?v:'"'+String(v).replaceAll('"','""')+'"'
  }).join(','))]
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv'}))
  a.download=account+'-paper-'+today()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
async function get(url,headers={}){
  const response=await fetch(url,{headers,cache:'no-store',signal:AbortSignal.timeout(12000)})
  if(!response.ok)throw new Error(response.status)
  return response.json()
}
async function refresh(){
  if(pending)return
  pending=true
  try{
    let data=await get(raw+'?v='+Math.floor(Date.now()/30000)).catch(()=>get(api,{Accept:'application/vnd.github.raw+json'}))
    if(!data.QQQ_replay)data=await get(api,{Accept:'application/vnd.github.raw+json'})
    if(data.version!==1||!data.books.QQQ||!data.books.NQ)throw Error('Invalid ledger')
    if(!ledger||ledger.updated<=data.updated)ledger=data
    offline=false
  }catch(e){
    offline=true
    if(!ledger){showAlert('Unable to read the ledger. Retrying automatically.');put('status','Offline');put('empty','No ledger connection.')}
  }finally{
    pending=false
    render()
  }
}
function showClock(){put('clock',clock.format(new Date())+' ET')}
showClock()
setInterval(showClock,1000)
get('./history.json').then(d=>{historyData=d;render()}).catch(()=>{})
get('./sessions.json').then(d=>{calendar=d;render()}).catch(()=>{})
refresh()
setInterval(()=>{if(!document.hidden)refresh()},30000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
