/* ---------- 2.45.0 (20 Dec 2026): oil drums ----------
   A drum part is sold by the litre. Stock = litres in the drum that is fitted now. Full drums waiting in the far store are
   a separate count (p.store), not stock. «We fitted a new drum» (owner/manager): stock = drum size, store − 1, what was left
   in the old drum is written as a difference. Receiving an order of a drum part adds drums to the store; cost per litre =
   drum price ÷ drum size. Alert by our own use: rate = max(litres last 30 days ÷ 30, last 90 days ÷ 90); low when the
   litres last less than minDays (7) or are ≤ minL (50). Workers get «Shake the drum: light or heavy?»; Light tells the owner. */
const isDrum=p=>!!(p&&p.bulk&&+p.drumL>0);
let _drC={k:'',m:{}};
function drumUse(p){const k=DB.jobs.length+'|'+Math.floor(Date.now()/6e4);if(_drC.k!==k){_drC={k,m:{}};}
  if(_drC.m[p.id])return _drC.m[p.id];let l30=0,l90=0;const t=Date.now(),c30=t-30*864e5,c90=t-90*864e5;
  DB.jobs.forEach(j=>{if(!isInvoiced(j)||j.returned)return;const it=+j.inv.t||0;if(it<c90)return;(j.items||[]).forEach(i=>{if(i.k!=='part'||i.ref!==p.id)return;const q=+i.q||0;l90+=q;if(it>=c30)l30+=q;});});
  const rate=Math.max(l30/30,l90/90);const st=+p.stock||0;const r={rate,days:rate>0?st/rate:Infinity,l30,l90};_drC.m[p.id]=r;return r;}
function drumLow(p){if(!isDrum(p))return false;const u=drumUse(p),st=+p.stock||0;return st<=(p.minL!=null&&p.minL!==''?+p.minL:50)||u.days<(p.minDays!=null&&p.minDays!==''?+p.minDays:7);}
const drumAct=p=>(+p.store||0)>0?T_('Bring a drum from the store'):T_('Order a drum');
function drumLine(p){const u=drumUse(p);const d=isFinite(u.days)?Math.max(0,Math.floor(u.days)):null;
  return `🛢 ${T_('Drum')} ${+p.drumL} L · ${T_('in the store')}: ${+p.store||0}${d!=null?' · ~'+d+' '+T_('days left'):''}${drumLow(p)?' · <b class="bad">'+drumAct(p)+'</b>':''}`;}
const canDrum=()=>can.discount()||can.settings();
/* the part sheet: drum fields (liquids, or a part already a drum) */
function drumFields(w){if(!LIQ_CATS.includes(w.cat)&&!w.bulk)return '';
  return `<div class="drumf"><label class="chk"><input type="checkbox" id="pbulk" ${w.bulk?'checked':''}> 🛢 ${T_('Drum (sold by the litre)')}</label>
   <div id="pbulkw" ${w.bulk?'':'hidden'}><div class="in2"><label class="field-l">${T_('Drum size (litres)')}<input class="field" id="pdrl" inputmode="decimal" value="${w.drumL||''}"></label><label class="field-l">${T_('Full drums in the store')}<input class="field" id="pdst" inputmode="numeric" value="${w.store!=null?w.store:''}"></label></div>
   <div class="in2"><label class="field-l">${T_('Alert when it lasts less than (days)')}<input class="field" id="pdmd" inputmode="numeric" value="${w.minDays!=null?w.minDays:7}"></label><label class="field-l">${T_('or at litres left')}<input class="field" id="pdml" inputmode="numeric" value="${w.minL!=null?w.minL:50}"></label></div>
   ${w.id&&isDrum(w)?`<p class="hint">${drumLine(w)}</p>${canDrum()?`<button class="btn ghost" id="pdnew">🛢 ${T_('We fitted a new drum')}</button>`:''}`:''}</div></div>`;}
function drumRead(el,t){const b=el.querySelector('#pbulk');if(!b)return;const was=JSON.stringify([t.bulk,t.drumL,t.store,t.minDays,t.minL]);
  if(b.checked){const n=id=>num(el.querySelector(id).value);t.bulk=1;t.drumL=n('#pdrl')||0;t.store=Math.max(0,Math.round(n('#pdst')||0));const md=el.querySelector('#pdmd').value.trim(),ml=el.querySelector('#pdml').value.trim();t.minDays=md===''?7:num(md);t.minL=ml===''?50:num(ml);}
  else{delete t.bulk;}
  if(JSON.stringify([t.bulk,t.drumL,t.store,t.minDays,t.minL])!==was)audit('stock','Drum settings of '+t.name+': '+(t.bulk?t.drumL+' L, store '+t.store+', alert '+t.minDays+' days / '+t.minL+' L':'off'));}
function drumBind(el,p){const b=el.querySelector('#pbulk');if(b)b.onchange=()=>{el.querySelector('#pbulkw').hidden=!b.checked;};
  const nd=el.querySelector('#pdnew');if(nd)nd.onclick=()=>drumNewSheet(p);
}
function drumNew(p){if(!isDrum(p)||!canDrum())return false;const left=+p.stock||0;
  if(left)mv(p,-left,'Old drum taken off · '+left+' L left (difference)');mv(p,+p.drumL,'New drum fitted');p.store=Math.max(0,(+p.store||0)-1);
  p.drumAt=now();p.drumBy=S.user?S.user.name:'';audit('stock','New drum fitted · '+p.name+' (old drum had '+left+' L) · store now '+p.store);save();return true;}
function drumNewSheet(p){const st=+p.store||0;confirmSheet(`🛢 ${esc(p.name)}<br><small>${T_('Stock becomes')} ${+p.drumL} L. ${T_('Left in the old drum')}: ${+p.stock||0} L. ${st?T_('Drums in the store')+': '+st+' → '+(st-1):T_('The store shows no full drum.')}</small>`,T_('We fitted a new drum'),()=>{if(drumNew(p)){toast(T_('New drum fitted'));render();}});}
/* receiving: drums go to the store; cost per litre = drum price ÷ size */
function drumReceive(p,drums,costDrum){drums=Math.round(+drums||0);if(!isDrum(p)||drums<=0)return;const oc=+p.cost||0;
  p.store=(+p.store||0)+drums;if(costDrum>0){const cl=Math.round(costDrum/(+p.drumL)*1000)/1000;const have=Math.max(0,+p.stock||0)+((+p.store||0)-drums)*(+p.drumL);
    p.cost=oc>0&&have>0?Math.round((have*oc+drums*(+p.drumL)*cl)/(have+drums*(+p.drumL))*1000)/1000:cl;}
  (DB.moves=DB.moves||[]).push({t:now(),part:p.id,q:0,why:'+'+drums+' drum(s) to the store',by:S.user?S.user.name:'',bal:+p.stock||0});
  audit('stock','Received '+drums+' drum(s) of '+p.name+' → store '+p.store+(costDrum>0?' · cost/L '+f3(p.cost):''));}
function drumReceiveSheet(p){const cc=can.costIn();openSheet(`<h3>📥 ${T_('Received drums')} · ${esc(p.name)}</h3><p class="hint">${T_('Full drums go to the store count, not the stock.')} ${T_('In the store')}: ${+p.store||0}</p>
  <div class="in2"><label class="field-l">${T_('How many drums came')}<input class="field" id="drn" inputmode="numeric" value="1"></label>${cc?`<label class="field-l">${T_('Price of one drum')}<input class="field" id="drc" inputmode="decimal"></label>`:'<span></span>'}</div><button class="btn" id="drok">${T_('Save')}</button>`,el=>{
  el.querySelector('#drok').onclick=()=>{const n=Math.round(num(el.querySelector('#drn').value));if(!(n>0)){toast(T_('Type how many came'));return;}const c=cc?num(el.querySelector('#drc').value):0;drumReceive(p,n,c);save();closeSheet();toast(T_('In the store')+': '+p.store);render();};});}
(function(){const R=receiveSheet;receiveSheet=function(p){if(isDrum(p))return drumReceiveSheet(p);return R.apply(this,arguments);};})();
/* the stock list: drum line under the name */
(function(){const P=partRow;partRow=function(p){const h=P(p);if(!isDrum(p))return h;return h.replace(/(<div class="pm"><b>[^]*?<\/b><span>)/,`$1${drumLine(p)}<br>`);};})();
/* worker check: shake the drum (one question per drum a day, until someone answers) */
function drumAsk(){if(!S.user||S.user.role==='owner')return [];const d=today(),A=DB.ws.drumAsk||{};
  return DB.parts.filter(p=>drumLow(p)&&!(A[p.id]&&A[p.id].d===d));}
function drumAnswer(p,light){DB.ws.drumAsk=DB.ws.drumAsk||{};DB.ws.drumAsk[p.id]={d:today(),a:light?'light':'heavy',by:S.user?S.user.name:'',t:now()};
  if(light){DB.ws.drumMsg=(DB.ws.drumMsg||[]).filter(x=>x.part!==p.id);DB.ws.drumMsg.push({part:p.id,t:now(),by:S.user?S.user.name:''});}
  audit('stock','Drum check · '+p.name+': '+(light?'light':'heavy'));save();}
(function(){const H=SCREENS.home;SCREENS.home=m=>{H(m);const at=m.querySelector('.srch');const put=h=>{if(at)at.insertAdjacentHTML('afterend',h);else m.insertAdjacentHTML('afterbegin',h);};
  drumAsk().slice(0,2).reverse().forEach(p=>put(`<div class="drumask" data-dra="${p.id}"><b>🛢 ${T_('Shake the drum: light or heavy?')}</b><span>${esc(p.name)}</span><div class="two"><button class="btn ghost sm" data-drl="1">${T_('Light')}</button><button class="btn ghost sm" data-drl="0">${T_('Heavy')}</button></div></div>`));
  if(S.user&&S.user.role==='owner'){(DB.ws.drumMsg||[]).forEach(x=>{const p=byId('parts',x.part);if(!p)return;put(`<div class="drumask own" data-drm="${p.id}"><b>🛢 ${esc(p.name)}: ${T_('the drum is light')}</b><span>${esc(x.by||'')} · ${ago(x.t)} · ${drumAct(p)}</span><button class="lnk" data-drx="${p.id}">${T_('OK')}</button></div>`);});}
  m.querySelectorAll('[data-dra] [data-drl]').forEach(b=>b.onclick=e=>{e.stopPropagation();const p=byId('parts',b.closest('[data-dra]').dataset.dra);drumAnswer(p,b.dataset.drl==='1');toast(T_('Thanks'));render();});
  m.querySelectorAll('[data-drx]').forEach(b=>b.onclick=e=>{e.stopPropagation();DB.ws.drumMsg=(DB.ws.drumMsg||[]).filter(x=>x.part!==b.dataset.drx);save();render();});};})();
