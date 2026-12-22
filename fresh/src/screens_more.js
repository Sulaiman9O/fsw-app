/* ---------- CUSTOMERS ---------- */
function custRow(c){const vs=DB.vehicles.filter(v=>v.cust===c.id);const due=DB.jobs.filter(j=>j.cust===c.id&&isInvoiced(j)).reduce((a,j)=>a+jobTotals(j).due,0);
  return `<button class="row" data-go="custd:${c.id}" data-s="${esc((c.name||'')+' '+(c.phone||'')+' '+vs.map(v=>(v.plate||'')+' '+carName(v)).join(' '))}"><div><b>${esc(c.name)}</b><span>${esc(c.phone||'no phone')} · ${vs.map(v=>esc(carName(v))).join(', ')||'no car'}</span></div><span class="v">${due>0.0005?`<em style="color:var(--warn)">${f3(due)}</em>`:'›'}</span></button>`;}
SCREENS.cust=m=>{
  const rd=remindersDue();const q=(S.p.q||'').toLowerCase();
  const list=DB.customers.slice().sort((a,b)=>b.t-a.t);
  m.innerHTML=head('Customers',`<button class="lnk" id="cadd">＋ Add</button>`)+`
  ${sec('Due for a reminder · '+rd.length,'30 days late → next 7 days')}
  ${rd.length?`<div class="list">${rd.map(r=>{const v=byId('vehicles',r.veh)||{},c=byId('customers',r.cust)||{};const d=Math.round((r.due-now())/864e5);return `<div class="card"><div class="h"><b>${esc(c.name||'')}</b><span>${d<0?'due '+(-d)+' days ago':d===0?'due today':'due in '+d+' days'}</span></div><span class="sub">${esc(carName(v))} · ${r.kind==='other'&&r.name?esc(r.name):r.kind==='gear'?'gearbox oil':'engine oil'}${r.dueKm?' · at '+kmU(r.dueKm,v):''}</span><div class="two"><button class="btn wa sm" data-rwa="${r.id}">WhatsApp</button><button class="btn ghost sm" data-rs="${r.id}">Mark sent</button></div></div>`;}).join('')}</div>`:empty('🔔','No reminders due. They are made when a job with an oil service is delivered.')}
  ${sec('All customers · '+DB.customers.length)}
  <input class="field" id="cq" placeholder="Search name or phone" value="${esc(S.p.q||'')}">
  ${list.length?`<div class="list" id="clist">${list.slice(0,600).map(custRow).join('')}</div><p class="hint" id="cnone" hidden>Nothing found.</p>`:empty('👥','No customers yet.')}`;
  liveFilter($('#cq'),'#clist>.row',q=>{const n=$('#cnone');if(n)n.hidden=!q||!!document.querySelector('#clist>.row:not([hidden])');});
  $$('[data-rs]').forEach(b=>b.onclick=()=>{const r=DB.reminders.find(x=>x.id===b.dataset.rs);r.sent=now();save();render();});
  $$('[data-rwa]').forEach(b=>b.onclick=()=>{const r=DB.reminders.find(x=>x.id===b.dataset.rwa);const v=byId('vehicles',r.veh)||{},c=byId('customers',r.cust)||{};
    const t=msg('remind',{name:c.name||'',car:carName(v),plate:v.plate||'',service:r.kind==='other'&&r.name?r.name:r.kind==='gear'?'تغيير زيت ناقل الحركة':'تغيير زيت المحرك'});shareText(c.phone,t);r.sent=now();save();});
  $('#cadd').onclick=()=>custSheet();
};
function custSheet(c){const isNew=!c;c=c||{};openSheet(`<h3>${isNew?'New customer':'Edit customer'}</h3><input class="field" id="cn" placeholder="Name" value="${esc(c.name||'')}"><input class="field" id="cp" inputmode="tel" placeholder="Phone" value="${esc(c.phone||'')}"><textarea class="field" id="cnt" rows="2" placeholder="Notes">${esc(c.notes||'')}</textarea><button class="btn" id="cok">Save</button>`,el=>el.querySelector('#cok').onclick=()=>{const n=$('#cn').value.trim();if(!n){toast('Type a name');return;}
  if(isNew){c={id:uid('c'),t:now()};DB.customers.push(c);}c.name=n;c.phone=$('#cp').value.replace(/[^\d+]/g,'');c.notes=$('#cnt').value;save();closeSheet();isNew?go('custd',{id:c.id}):render();});}
function vehSheet(cust,v,dr){const isNew=!v;v=v||{};const d=dr||v;openSheet(`<h3>${isNew?'Add car':'Edit car'}</h3><button class="carpick" id="vcp"></button><input type="hidden" id="vm" value="${esc(d.make||'')}"><input type="hidden" id="vmo" value="${esc(d.model||'')}"><input type="hidden" id="vy" value="${esc(d.year||'')}"><input type="hidden" id="veng" value="${esc(d.engine||'')}"><div class="in2"><input class="field" id="vp" placeholder="Plate" value="${esc(d.plate||'')}" style="text-transform:uppercase"><input class="field" id="vk" inputmode="numeric" placeholder="Km" value="${d.km||''}"></div><select class="field" id="vodo"><option value="">${T_('Odometer')}: km</option><option value="mi" ${d.odo==='mi'?'selected':''}>${T_('Odometer')}: ${T_('miles')}</option></select><select class="field" id="vsz"><option value="">Car size: guess from model</option>${DB.sizes.map((z,k)=>`<option value="${k}" ${d.size===k?'selected':''}>Car size: ${esc(z)}</option>`).join('')}</select><input class="field" id="vv" placeholder="VIN" maxlength="17" value="${esc(d.vin||'')}" style="text-transform:uppercase"><button class="btn" id="vok">Save</button>`,el=>{const cp=el.querySelector('#vcp');const lab=()=>{cp.innerHTML=d.make?`<b>${esc([d.make,d.model,d.year].filter(Boolean).join(' '))}</b><span>${d.engine?esc(d.engine):'Tap to choose the engine'}</span><em>›</em>`:'<b>🚗 Choose make, model, year, engine</b><span>Type “toy” for Toyota…</span><em>›</em>';};lab();
  cp.onclick=()=>{const g=id=>{const e=el.querySelector(id);return e?e.value:'';};const dd=Object.assign({},d,{plate:g('#vp'),km:num(g('#vk')),odo:g('#vodo')||undefined,vin:g('#vv'),size:g('#vsz')===''?null:+g('#vsz')});carPicker(dd,r=>vehSheet(cust,isNew?null:v,Object.assign(dd,r)));};
  el.querySelector('#vok').onclick=()=>{
  if(isNew){v={id:uid('v'),cust:cust.id,t:now()};DB.vehicles.push(v);}v.make=$('#vm').value.trim();v.model=$('#vmo').value.trim();v.year=$('#vy').value.trim();v.engine=$('#veng').value.trim();v.plate=$('#vp').value.trim().toUpperCase();{const k0=+v.km||0,k1=num($('#vk').value);v.km=k1;if(!isNew&&k1&&k1!==k0)DB.jobs.forEach(j=>{if(j.veh===v.id&&!isInvoiced(j)&&(!j.km||+j.km===k0)){j.km=k1;logJ(j,'Km → '+k1);}});}v.vin=$('#vv').value.trim().toUpperCase();if($('#vodo').value==='mi')v.odo='mi';else delete v.odo;const z=$('#vsz').value;v.size=z===''?null:+z;save();closeSheet();render();if(isNew&&S.r==='custd')newCarAsk(v);};});}
/* 3 Dec 2026: a car added on the customer page asks straight away to open a job for it */
function newCarAsk(v){openSheet(`<h3>🚗 ${esc([carName(v),v.plate].filter(Boolean).join(' · ')||T_('New car'))}</h3><p class="hint">${T_('Car saved. Open a job for it now?')}</p><button class="btn" id="ncj">🔧 ${T_('Open a job')}</button>`,el=>{el.querySelector('#ncj').onclick=()=>{closeSheet();go('counter',{vid:v.id});};});}
SCREENS.custd=m=>{
  const c=byId('customers',S.p.id);if(!c){go('cust');return;}const vs=DB.vehicles.filter(v=>v.cust===c.id);const js=DB.jobs.filter(j=>j.cust===c.id).sort((a,b)=>b.t-a.t);
  const spent=js.filter(isInvoiced).reduce((a,j)=>a+jobTotals(j).total,0),due=js.filter(isInvoiced).reduce((a,j)=>a+jobTotals(j).due,0);
  m.innerHTML=head(esc(c.name),`<button class="lnk" id="cedit">Edit</button>`)+`
  <div class="card"><span class="sub">${esc(c.phone||'no phone')}${c.notes?' · '+esc(c.notes):''}</span>${c.phone?`<div class="two"><button class="btn wa sm" id="cwa">WhatsApp</button><a class="btn ghost sm" href="tel:${esc(c.phone)}">Call</a></div>`:''}</div>
  <div class="kpis3">${can.money()?`<div class="kpi"><b>${f3(spent)}</b><span>Spent</span></div><div class="kpi ${due>0?'org':''}"><b>${f3(due)}</b><span>Due</span></div>`:''}<div class="kpi"><b>${js.length}</b><span>Visits</span></div></div>
  ${can.money()?debtBox(c):''}
  ${sec('Cars · '+vs.length,`<button class="lnk" id="vadd">＋ Add car</button>`)}
  <div class="list">${vs.map(v=>`<button class="row" data-ve="${v.id}"><div><b>${esc(carName(v))} ${v.plate?`<span class="pl">${esc(v.plate)}</span>`:''}</b><span>${v.km?kmU(v.km,v):''}${v.vin?' · '+esc(v.vin):''}</span></div><span class="v">Edit</span></button>`).join('')||empty('🚗','No cars yet.')}</div>
  ${sec('History · '+js.length)}<div class="list">${js.map(carRow).join('')||empty('🧾','No visits yet.')}</div>
  ${can.del()&&!js.length?`<button class="btn ghost jb-del" id="cdel">Delete customer</button>`:''}`;
  $('#cedit').onclick=()=>custSheet(c);$('#vadd').onclick=()=>vehSheet(c);
  $$('[data-ve]').forEach(b=>b.onclick=()=>vehSheet(c,byId('vehicles',b.dataset.ve)));
  const w=$('#cwa');if(w)w.onclick=()=>shareText(c.phone,msg('hello',{name:c.name||''}));
  debtBind(c);
  const d=$('#cdel');if(d)d.onclick=()=>confirmSheet('Delete '+esc(c.name)+'?','Delete',()=>{audit('delete','Customer '+c.name);DB.customers=DB.customers.filter(x=>x!==c);DB.vehicles=DB.vehicles.filter(v=>v.cust!==c.id);save();go('cust');});
};
/* ---------- STOCK ---------- */
/* daily count */
function countToday(){const done=new Set(DB.counts.filter(c=>c.date===today()).map(c=>c.part));const last={};DB.counts.forEach(c=>last[c.part]=Math.max(last[c.part]||0,c.t));
  const pick=DB.parts.slice().sort((a,b)=>(last[a.id]||0)-(last[b.id]||0)).slice(0,5);return pick.filter(p=>!done.has(p.id)).concat(DB.parts.filter(p=>done.has(p.id)));}
SCREENS.count=m=>{const list=countToday().slice(0,Math.max(5,DB.counts.filter(c=>c.date===today()).length));const done=DB.counts.filter(c=>c.date===today());
  m.innerHTML=head('Daily count',`${done.length}/${list.length}`)+`<p class="hint">Count the shelf first, then type the number. The system number shows after you save, so the count stays honest.</p>
  ${list.length?`<div class="list">${list.map(p=>{const c=done.find(x=>x.part===p.id);return `<div class="card cnt${c?' done':''}${c&&Math.abs(c.counted-c.sys)>0.0005?' diff':''}"><b>${esc(p.name)}</b><span class="sub">${sx('loc')&&p.loc?'📍 '+esc(p.loc)+' · ':''}${esc(p.num||p.cat)}</span>${c?`<span class="sub">Counted <b>${c.counted}</b> · system ${c.sys}${Math.abs(c.counted-c.sys)>0.0005?` · <b style="color:var(--bad)">difference ${(c.counted-c.sys).toFixed(2).replace(/\.00$/,'')}</b>`:' ✓'}</span>${Math.abs(c.counted-c.sys)>0.0005&&!c.adj&&can.del()?`<button class="btn ghost sm" data-adj="${c.id}">Set stock to ${c.counted}</button>`:c.adj?'<span class="sub" style="color:var(--ok)">Stock fixed</span>':''}`:`<div class="row2"><input class="field" inputmode="decimal" placeholder="How many on the shelf?" id="cn_${p.id}"><button class="btn okb" data-cs="${p.id}">Save</button></div>`}</div>`;}).join('')}</div>`:empty('📦','Add parts first, then the app picks 5 to count every day.')}`;
  $$('[data-cs]').forEach(b=>b.onclick=()=>{const p=byId('parts',b.dataset.cs);const v=$('#cn_'+p.id).value.trim();if(v==='')return;DB.counts.push({id:uid('k'),date:today(),t:now(),part:p.id,sys:+p.stock||0,counted:num(v),by:S.user.name});save();render();});
  $$('[data-adj]').forEach(b=>b.onclick=()=>{const c=DB.counts.find(x=>x.id===b.dataset.adj);const p=byId('parts',c.part);if(p)mv(p,c.counted-(+p.stock||0),'Count by '+c.by);c.adj=now();save();render();});};
/* suppliers + orders */
SCREENS.vendors=m=>{/* an order left with no parts is removed — 2.45.1 (22 Dec 2026): only after 12 hours. It used to remove the order another
   device had JUST made (still empty), whenever this screen redrew, so that device jumped back to Suppliers by itself (sushan, 3 times) */
  const mine=S.poLeft;const emp=DB.pos.filter(p=>p.status==='open'&&!(p.items||[]).length&&!(S.r==='po'&&S.p&&S.p.id===p.id)&&(p.id===mine||(+p.t||0)<now()-12*36e5));   /* this device's own empty order: removed when left, as before */if(emp.length){emp.forEach(p=>{DB.pos.splice(DB.pos.indexOf(p),1);audit('order','Empty order #'+p.no+' removed');});save();}
  const pos=DB.pos.slice().sort((a,b)=>b.t-a.t);
  m.innerHTML=head('Suppliers',`<button class="lnk" id="vadd">＋ Supplier</button>`)+`
  ${DB.vendors.length>6?`<input class="field" id="vq" placeholder="🔍 ${T_('Search suppliers…')}" autocomplete="off">`:''}<div class="list" id="vlist">${DB.vendors.map(v=>`<button class="row" data-ve="${v.id}" data-vs="${esc((v.name+' '+(v.phone||'')+' '+(v.what||'')+' '+(v.rep||'')).toLowerCase())}"><div><b>${esc(v.name)}</b><span>${esc(v.phone||'')}${v.rep?' · '+esc(v.rep):''}${v.what?' · '+esc(v.what):''}</span></div><span class="v">${(()=>{const ow=vendOwed(v.id);return ow>0.0005?`<small class="bad">${T_('Owed')} ${f3(ow)}</small>`:'Edit';})()}</span></button>`).join('')||empty('🚚','No suppliers yet.')}</div>
  ${sec('Orders · '+pos.length,DB.vendors.length?'<button class="lnk" id="poadd">＋ New order</button>':'')}
  <div class="list">${pos.map(p=>{const v=byId('vendors',p.vendor)||{};return `<button class="row" data-go="po:${p.id}"><div><b>#${p.no} · ${esc(v.name||'')}</b><span>${p.items.length} items · ${fmtD(p.t)}</span></div><span class="v">${p.status==='received'?'<span class="tag t-ok">Received</span>':p.status==='partial'?'<span class="tag t-warn">Part received</span>':'<span class="tag t-warn">Open</span>'}</span></button>`;}).join('')||empty('📄','No orders yet.')}</div>`;
  $('#vadd').onclick=()=>vendorSheet();const vq=$('#vq');if(vq)vq.oninput=()=>{const w=vq.value.toLowerCase().trim().split(/\s+/).filter(Boolean);$$('#vlist [data-vs]').forEach(r=>{r.style.display=w.every(t=>r.dataset.vs.includes(t))?'':'none';});};$$('[data-ve]').forEach(b=>b.onclick=()=>vendorSheet(byId('vendors',b.dataset.ve)));
  const pa=$('#poadd');if(pa)pa.onclick=()=>{const p=newPo(DB.vendors[0].id);go('po',{id:p.id});};};
const vendOwed=id=>DB.expenses.filter(e=>e.vend===id).reduce((a,e)=>a+expOwed(e),0);
function vendorSheet(v){const isNew=!v;v=v||{};openSheet(`<h3>${isNew?'New supplier':'Edit supplier'}</h3><input class="field" id="vn" placeholder="Name" value="${esc(v.name||'')}"><div class="in2"><input class="field" id="vph" inputmode="tel" placeholder="Phone" value="${esc(v.phone||'')}"><input class="field" id="vr" placeholder="Sales rep" value="${esc(v.rep||'')}"></div><input class="field" id="vw" placeholder="What they supply (oils, filters…)" value="${esc(v.what||'')}"><div class="in2"><input class="field" id="vd" placeholder="Delivery (e.g. next day)" value="${esc(v.del||'')}"><input class="field" id="vpay" placeholder="Pay (cash / 30 days)" value="${esc(v.pay||'')}"></div>${isNew?'':(()=>{const E=DB.expenses.filter(e=>e.vend===v.id);if(!E.length)return '';const ow=vendOwed(v.id);return `<button class="row xvexp" id="vexp"><div><b>🧾 ${T_('Expenses')} · ${E.length}</b><span>${f3(E.reduce((a,e)=>a+e.amt,0))}${ow>0.0005?` · <span class="bad">${T_('Still owed')} ${f3(ow)}</span>`:''}</span></div><span class="v">›</span></button>`;})()}<button class="btn" id="vok">Save</button>${isNew?'':`<button class="btn ghost jb-del" id="vdel">🗑 ${T_('Delete supplier')}</button>`}`,el=>{const ve=el.querySelector('#vexp');if(ve)ve.onclick=()=>{closeSheet();go('exp',{vend:v.id});};const vd=el.querySelector('#vdel');if(vd)vd.onclick=()=>{const n=DB.pos.filter(o=>o.vendor===v.id).length;if(n){toast(T_('This supplier has orders')+' ('+n+') — '+T_('it stays so the orders keep their supplier'));return;}confirmSheet(T_('Delete supplier')+' '+esc(v.name)+'?',T_('Delete supplier'),()=>{audit('delete','Supplier '+v.name);DB.vendors=DB.vendors.filter(x=>x!==v);save();render();});};
  el.querySelector('#vok').onclick=()=>{const n=$('#vn').value.trim();if(!n){toast('Type a name');return;}{const ph=$('#vph').value.replace(/\D/g,'');const dv=DB.vendors.find(x=>x!==v&&(x.name.trim().toLowerCase()===n.toLowerCase()||(ph.length>=7&&String(x.phone||'').replace(/\D/g,'').endsWith(ph.slice(-8)))));if(dv&&!el._dupOk){el._dupOk=1;toast(T_('There is already a supplier like this')+': '+dv.name+' — '+T_('press Save again to add anyway'));return;}}if(isNew){v={id:uid('d'),t:now()};DB.vendors.push(v);}Object.assign(v,{name:n,phone:$('#vph').value.trim(),rep:$('#vr').value.trim(),what:$('#vw').value.trim(),del:$('#vd').value.trim(),pay:$('#vpay').value.trim()});save();closeSheet();render();};});}
/* a list you can search: type any part of the name / number / phone */
function searchPick(title,items,cb,top){const L=items.map(x=>Object.assign({},x,{_s:(x.name+' '+(x.sub||'')+' '+(x.key||'')).toLowerCase()}));
  openSheet(`<h3>${title}</h3><input class="field" id="spq" placeholder="🔍 ${T_('Search…')}" autocomplete="off">${top?`<button class="row" id="sptop"><div><b>${top.name}</b></div><span class="v">›</span></button>`:''}<div class="list" id="spl"></div>`,el=>{
    const q=el.querySelector('#spq'),box=el.querySelector('#spl');
    const draw=()=>{const w=q.value.toLowerCase().trim().split(/\s+/).filter(Boolean);const R=L.filter(x=>w.every(t=>x._s.includes(t))).slice(0,80);
      box.innerHTML=R.map(x=>`<button class="row" data-sp="${esc(x.id)}"><div><b>${esc(x.name)}</b>${x.sub?`<span>${esc(x.sub)}</span>`:''}</div><span class="v">›</span></button>`).join('')||`<p class="hint">${T_('Nothing found.')}</p>`;
      box.querySelectorAll('[data-sp]').forEach(b=>b.onclick=()=>{closeSheet();cb(b.dataset.sp);});};
    q.oninput=draw;draw();const tb=el.querySelector('#sptop');if(tb)tb.onclick=()=>{closeSheet();top.fn();};setTimeout(()=>{try{q.focus();}catch(e){}},150);});}
function newPo(vendor,items){const mx=(DB.pos.length?Math.max(...DB.pos.map(x=>+x.no||0)):0)+1;DB.ws.nextPo=Math.max(+DB.ws.nextPo||0,mx);const p={id:uid('o'),no:DB.ws.nextPo++,vendor,items:items||[],status:'open',t:now(),by:S.user.name};DB.pos.push(p);save();return p;}
function newPoFromLow(){if(!DB.vendors.length){toast('Add a supplier first');go('vendors');return;}const it=lowParts().filter(p=>!(isDrum(p)&&(+p.store||0)>0)).map(p=>isDrum(p)?{part:p.id,q:1,cost:Math.round((+p.cost||0)*(+p.drumL)*1000)/1000}:({part:p.id,q:Math.max(1,Math.round(((+p.reorder||0)*2-(+p.stock||0)))),cost:+p.cost||0}));if(!it.length){toast(T_('Bring a drum from the store'));return;}const p=newPo(DB.vendors[0].id,it);go('po',{id:p.id});}
/* order page: remember how it was when opened, so back can ask "save?" and "don't save" puts it back */
const poState=p=>JSON.stringify({v:p.vendor,i:p.items});
function poLeave(){const s=S.poSnap;if(!s||S.r!=='po')return false;const p=byId('pos',s.id);if(!p||p.status!=='open'){S.poSnap=null;return false;}if(poState(p)===s.s){S.poSnap=null;return false;}
  openSheet(`<h3>${T_('You changed this order. Save the changes?')}</h3><p class="hint">#${p.no} · ${esc((byId('vendors',p.vendor)||{}).name||'')}</p>
   <button class="btn" id="plsv">${T_('Save')}</button><button class="btn ghost" id="plno">${T_("Don't save (put it back as it was)")}</button><button class="lnk" id="plk">${T_('Keep editing')}</button>`,el=>{
   el.querySelector('#plsv').onclick=()=>{S.poSnap=null;closeSheet();back();};
   el.querySelector('#plno').onclick=()=>{const o=JSON.parse(s.s);p.vendor=o.v;p.items=o.i;audit('order','Order #'+p.no+' · changes not saved (put back)');save();S.poSnap=null;closeSheet();back();};
   el.querySelector('#plk').onclick=()=>closeSheet();});return true;}
SCREENS.po=m=>{const p=byId('pos',S.p.id);if(!p){go('vendors');toast(T_('This order was deleted'));return;}if(!S.poSnap||S.poSnap.id!==p.id)S.poSnap={id:p.id,s:poState(p)};const v=byId('vendors',p.vendor)||{};const tot=p.items.reduce((a,i)=>a+i.q*(i.cost||0),0);const rec=p.status==='received',part=p.status==='partial';
  m.innerHTML=head('Order #'+p.no,rec?'<span class="tag t-ok">Received</span>':part?'<span class="tag t-warn">Part received</span>':'<span class="tag t-warn">Open</span>')+`
  <label class="field-l">Supplier<button class="field selb" id="pov" ${rec?'disabled':''}>${esc(v.name||T_('Choose a supplier'))}<span>▾</span></button></label>
  <div class="list">${p.items.map((i,k)=>{const pt=poPart(i)||{name:i.name||'(deleted part)'};return `<div class="oi"><div class="oie" role="button" data-ol="${k}"><b>${esc(pt.name)} <span class="oied">✏️</span>${i.np?` <span class="tag t-warn">${T_('new')}</span>`:''}</b><span>stock ${+pt.stock||0}${i.rec?' · got '+i.rec:''}${can.costIn()?' · cost '+f3(i.cost||0):''}${(()=>{if(!sx('vprices')||!can.cost())return '';const bv=bestVendor(pt);return bv&&bv.v!==p.vendor&&bv.cost<(+i.cost||Infinity)-0.0005?` · <b style="color:var(--ok)">cheaper: ${esc(byId('vendors',bv.v).name)} ${f3(bv.cost)}</b>`:'';})()}</span></div>${rec?`<em>${i.q}</em>`:`<div class="st"><button data-q="${k}|-1">−</button><input class="qin" data-qi="${k}" inputmode="decimal" value="${i.q}"><button data-q="${k}|1">+</button></div>`}</div>`;}).join('')||empty('📄','No items. Add parts below.')}</div>
  ${rec?'':`<button class="field selb" id="poadd">＋ Add a part… <span>🔍</span></button>`}
  ${can.costIn()?`<div class="card"><div class="h"><b>Total (cost)</b><b id="potot">${f3(tot)} ${DB.ws.currency}</b></div></div>`:''}
  <div class="two"><button class="btn ghost" id="pomsg">📤 Send to supplier</button>${rec?'<span></span>':`<button class="btn okb" id="porec">✓ Received</button>`}</div>
  ${!rec?`<p class="hint">“Received” adds the quantities to stock${can.costIn()?' and updates the cost':''}.</p>`:''}
  ${!rec&&can.del()?'<button class="btn ghost jb-del" id="podel">Delete order</button>':''}`;
  /* tap a line: change everything about it — quantity, price, the part itself, or take it out */
  $$('[data-ol]').forEach(b=>b.onclick=e=>{if(e.target.closest('button,input'))return;const k=+b.dataset.ol,i=p.items[k];const pt=poPart(i);if(!pt)return;
    if(rec){openSheet(`<h3>✏️ ${esc(pt.name)}</h3><p class="hint">${T_('This order is received: the stock is already in. Quantity and price of the order stay as they were; you can still fix the part itself.')}</p><button class="btn" id="olpt">🛠 ${T_('Edit the part (name, number, selling price, category…)')}</button>`,el=>{el.querySelector('#olpt').onclick=()=>{closeSheet();partSheet(pt,()=>{render();});};});return;}
    openSheet(`<h3>✏️ ${esc(pt.name)}</h3>
     <div class="in2"><label class="field-l">${T_('Quantity')}<input class="field" id="olq" inputmode="decimal" value="${i.q}"></label>${can.costIn()?`<label class="field-l">${T_('Cost each (what the supplier charges)')}<input class="field" id="olc" inputmode="decimal" value="${f3(i.cost||0)}"></label>`:'<span></span>'}</div>
     <p class="hint">${T_('Part')}: ${esc(pt.cat||'')}${pt.num?' · '+esc(pt.num):''} · ${T_('selling price')} ${f3(pt.price||0)} · ${T_('stock')} ${+pt.stock||0}</p>
     <button class="btn" id="olok">${T_('Save')}</button>
     <button class="btn ghost" id="olpt">🛠 ${T_('Edit the part (name, number, selling price, category…)')}</button>
     <button class="btn ghost" id="olsw">🔁 ${T_('Swap for another part')}</button>
     <button class="btn ghost jb-del" id="oldel">🗑 ${T_('Remove from this order')}</button>`,el=>{
      el.querySelector('#olok').onclick=()=>{const q=num(el.querySelector('#olq').value);if(!(q>0)){toast(T_('Type how many'));return;}if(+i.rec>0&&q<+i.rec){toast(T_('Already received')+': '+i.rec);return;}const ce=el.querySelector('#olc');const ch=[];
        if(q!==i.q){ch.push('qty '+i.q+' → '+q);i.q=q;}if(ce){const c=num(ce.value);if(Math.abs(c-(+i.cost||0))>0.0005){ch.push('cost '+f3(i.cost||0)+' → '+f3(c));i.cost=c;}}
        if(ch.length)audit('order','Order #'+p.no+' · '+pt.name+' · '+ch.join(', '));save();closeSheet();render();};
      el.querySelector('#olpt').onclick=()=>{closeSheet();if(i.np)partSheet(i.np,t=>{i.np=t;save();render();},false,null,{draft:true});else partSheet(pt,()=>{render();});};
      el.querySelector('#olsw').onclick=()=>{closeSheet();searchPick(T_('Swap for another part'),DB.parts.filter(x=>x.id!==pt.id).map(x=>({id:x.id,name:x.name,sub:T_('stock')+' '+(+x.stock||0),key:(x.num||'')+' '+(x.fits||'')})),id=>{const np=byId('parts',id);delete i.np;const ex=p.items.find(x=>x!==i&&x.part===id);if(ex){ex.q=r2(ex.q+i.q);p.items.splice(p.items.indexOf(i),1);audit('order','Order #'+p.no+' · '+pt.name+' → '+np.name+' (joined)');save();render();return;}i.part=id;i.cost=+(((np.vprices||{})[p.vendor]||{}).cost||np.cost||0);audit('order','Order #'+p.no+' · '+pt.name+' → '+np.name);save();render();});};
      el.querySelector('#oldel').onclick=()=>{if(+i.rec>0){toast(T_('Part of it was already received — it stays on the order'));return;}p.items.splice(k,1);audit('order','Order #'+p.no+' · removed '+pt.name);save();closeSheet();render();};});});
  $$('[data-qi]').forEach(b=>{b.onfocus=()=>b.select();b.onchange=()=>{const i=p.items[+b.dataset.qi];const q=num(b.value);if(+i.rec>0&&q<+i.rec){toast(T_('Already received')+': '+i.rec);b.value=i.q;return;}if(q<=0){p.items.splice(+b.dataset.qi,1);save();setTimeout(render,0);return;}i.q=q;save();/* no full redraw here: the change fires on blur, often from tapping “Received” — a redraw would swallow that tap */const tt=$('#potot');if(tt)tt.textContent=f3(p.items.reduce((a,x)=>a+x.q*(x.cost||0),0))+' '+DB.ws.currency;};b.onkeydown=e=>{if(e.key==='Enter')b.blur();};});
  const sv=$('#pov');if(sv&&!rec)sv.onclick=()=>searchPick(T_('Supplier'),DB.vendors.map(x=>({id:x.id,name:x.name,sub:[x.phone,x.what].filter(Boolean).join(' · ')})),id=>{p.vendor=id;save();render();},{name:'＋ '+T_('New supplier'),fn:()=>vendorSheet()});
  $$('[data-q]').forEach(b=>b.onclick=()=>{const [k,d]=b.dataset.q.split('|');const i=p.items[+k];const nq=Math.max(+i.rec||0,i.q+(+d));if(nq===i.q&&+i.rec>0){toast(T_('Already received')+': '+i.rec);return;}i.q=nq;if(!i.q)p.items.splice(+k,1);save();render();});
  const pa=$('#poadd');const addNew=()=>partSheet(null,pt=>{const real=byId('parts',pt.id);const ex=p.items.find(i=>i.part===pt.id);if(ex)ex.q=r2(ex.q+1);else if(real)p.items.push({part:pt.id,q:1,cost:+(((pt.vprices||{})[p.vendor]||{}).cost||pt.cost||0)});else p.items.push({part:pt.id,np:pt,q:1,cost:+(((pt.vprices||{})[p.vendor]||{}).cost||pt.cost||0)});save();render();toast(T_('Added to this order')+': '+pt.name);},false,null,{draft:true});
  if(pa)pa.onclick=()=>searchPick(T_('Add a part'),DB.parts.map(x=>({id:x.id,name:x.name,sub:T_('stock')+' '+(+x.stock||0)+(x.num&&!x.name.includes(x.num)?' · '+x.num:''),key:(x.num||'')+' '+(x.fits||'')+' '+(x.cat||'')})),id=>{const pt=byId('parts',id);if(!pt)return;const ex=p.items.find(i=>i.part===id);if(ex)ex.q=r2(ex.q+1);else p.items.push({part:pt.id,q:1,cost:+(((pt.vprices||{})[p.vendor]||{}).cost||pt.cost||0)});save();render();},{name:'✏️ '+T_('New part (not in the list yet)…'),fn:addNew});
  
  $('#pomsg').onclick=()=>!p.items.length?toast(T_('Add parts to the order first')):shareText(v.phone,msg('po',{supplier:v.name||'',no:p.no,items:p.items.map(i=>{const pt=poPart(i)||{};return '• '+(pt.name||'')+(pt.num?' ('+pt.num+')':'')+' × '+i.q+(pt.unit&&pt.unit!=='pc'?' '+pt.unit:'');}).join('\n')}));
  const rc=$('#porec');if(rc)rc.onclick=()=>{S.poSnap=null;receivePo(p);};
  const dl=$('#podel');if(dl)dl.onclick=()=>confirmSheet(T_('Delete order')+' #'+p.no+'?'+(p.status==='partial'?'<br><small>'+T_('What was already received stays in stock.')+'</small>':''),T_('Delete order'),()=>{S.poSnap=null;audit('delete','Supplier order #'+p.no);DB.pos=DB.pos.filter(x=>x!==p);save();go('vendors');});};
/* ---------- SERVICES (2.14): one list, group chips filter it, most used first, details folded ---------- */
const SCAT_MERGE=[['Engine','🔧',['Engine','Tune up','Belts']],['Brakes','🛑',['Brakes','Turning']],['Transmission','⚙️',['Transmission']],['Suspension & tires','🛞',['Suspension','Tires','Alignment']],['Electrical & checks','⚡',['Electrical','Inspection','Scanner','Sensor']],['Cooling & AC','❄️',['Cooling','AC']],['Detailing & other','🧽',['Detailing','Cover','Other']]];
function mergeScats(force){if(!DB.ws||(!force&&DB.ws.scatV>=1))return 0;const lc2=x=>String(x||'').trim().toLowerCase();let ch=0;
  const known=new Set(SCAT_MERGE.flatMap(([,,L])=>L.map(lc2)));if(!DB.scats.some(g=>known.has(lc2(g.name))&&!SCAT_MERGE.some(([t])=>lc2(t)===lc2(g.name)))){DB.ws.scatV=1;return 0;}
  SCAT_MERGE.forEach(([to,ic,from])=>{const src=DB.scats.filter(g=>from.map(lc2).includes(lc2(g.name)));if(!src.length)return;
    let tg=DB.scats.find(g=>lc2(g.name)===lc2(to));if(!tg){tg={id:uid('g'),name:to,ic};DB.scats.splice(DB.scats.indexOf(src[0]),0,tg);}else tg.ic=tg.ic||ic;
    src.forEach(g=>{DB.services.forEach(x=>{if(lc2(x.cat)===lc2(g.name)){x.cat=to;ch++;}});if(g!==tg)DB.scats=DB.scats.filter(y=>y!==g);});});
  DB.ws.scatV=1;save();return ch;}
const svcPrices=s=>DB.sizes.map((z,k)=>+(s.p[k]??s.p[s.p.length-1])||0);
const svcBySize=s=>DB.sizes.length>1&&new Set(svcPrices(s).map(f3)).size>1;
SCREENS.svc=m=>{const fc=S.p.g||'';const own=perm('svcEdit');const hidV=!!S.p.hid;
  const hid=DB.services.filter(s=>s.hidden);const ar=I18N.lang==='ar';
  const tags=s=>[s.from?'<span class="tg tgr">FROM</span>':'',s.out&&s.out.who?'<span class="tg tb">OUTSIDE</span>':''].join('');
  const row=s=>{const a=ar&&s.ar?s.ar:s.name,b2=ar&&s.ar?s.name:(s.ar||'');const z=sizeOf(null);const pv=svcPrices(s);
    return `<button class="row srow2" data-se="${s.id}"><div><b>${esc(a)}${tags(s)}</b>${b2?`<span><bdi>${esc(b2)}</bdi></span>`:''}</div><span class="v">${f3(pv[z??0]??pv[0])}${svcBySize(s)?'<small>by size</small>':''}</span></button>`;};
  const groups=DB.scats.filter(g=>DB.services.some(s=>s.cat===g.name&&!s.hidden));
  m.innerHTML=head(hidV?'Hidden services':'Services',`${own&&!hidV?'<button class="lnk" id="smore" aria-label="More">⋯</button>':''}${own&&!hidV?`<button class="lnk" id="sadd">＋ Service</button>`:''}`)+`
  ${!DB.ws.svcReviewed&&own&&!hidV?`<div class="card note"><b>These are starter services.</b><span class="sub">Check the prices, delete what you won't do, add your own, and change the groups as you like. Then tap “Prices checked”.</span><button class="btn okb sm" id="srev">Prices checked ✓</button></div>`:''}
  <input class="field ssrch" id="sq" placeholder="Search services" value="${esc(S.p.q||'')}" autocomplete="off" autocorrect="off" spellcheck="false">
  ${hidV?'':`<div class="chips pcatc"><button data-g="" aria-pressed="${!fc}">All <small>${DB.services.length-hid.length}</small></button>${groups.map(g=>`<button data-g="${g.id}" aria-pressed="${fc===g.id}">${g.ic} ${esc(g.name)} <small>${DB.services.filter(s=>s.cat===g.name&&!s.hidden).length}</small></button>`).join('')}</div>
  <div class="chips sortc">${[['use','Most used'],['az','A–Z']].map(([k,t])=>`<button data-so="${k}" aria-pressed="${(S.p.so||'use')===k}">${t}</button>`).join('')}</div>`}
  <div class="list" id="slist"></div><p class="hint" id="snone" hidden>Nothing found.</p>`;
  const draw=()=>{if(!$('#sq'))return;const q=(S.p.q||'').trim().toLowerCase();const g=DB.scats.find(x=>x.id===S.p.g);
    let L=DB.services.filter(s=>hidV?s.hidden:(!s.hidden&&(!g||s.cat===g.name)));
    if(q){const w=q.split(/\s+/);L=L.filter(s=>{const t=(s.name+' '+(s.ar||'')+' '+T_(s.name)+' '+s.cat).toLowerCase();return w.every(x=>t.includes(x));});}
    if((S.p.so||'use')==='az')L.sort((a,b)=>(ar&&a.ar?a.ar:a.name).localeCompare(ar&&b.ar?b.ar:b.name));else{const u=svcUse();L.sort((a,b)=>(u[b.id]||0)-(u[a.id]||0)||a.name.localeCompare(b.name));}
    const box=$('#slist');box.innerHTML=L.map(row).join('');$('#snone').hidden=!!L.length;
    box.querySelectorAll('[data-se]').forEach(b=>b.onclick=()=>{if(S.sel)return;if(!own){toast('Not allowed for '+S.user.name);return;}svcSheet(byId('services',b.dataset.se));});if(drawn&&typeof attachPress==='function')attachPress(box);drawn=true;};let drawn=false;
  const inp=$('#sq');let tm=0;inp.oninput=()=>{S.p.q=inp.value;clearTimeout(tm);tm=setTimeout(draw,120);};draw();
  $$('[data-g]').forEach(b=>b.onclick=()=>{S.p.g=b.dataset.g;$$('[data-g]').forEach(x=>x.setAttribute('aria-pressed',x===b));draw();});
  $$('[data-so]').forEach(b=>b.onclick=()=>{S.p.so=b.dataset.so;$$('[data-so]').forEach(x=>x.setAttribute('aria-pressed',x===b));draw();});
  const rv=$('#srev');if(rv)rv.onclick=()=>{DB.ws.svcReviewed=true;save();render();};
  const sa=$('#sadd');if(sa)sa.onclick=()=>svcSheet(null,(DB.scats.find(g=>g.id===S.p.g)||DB.scats[0]||{}).name);
  const sm=$('#smore');if(sm)sm.onclick=()=>actionSheet(T_('Services'),'',[
    {ic:'📁',t:'Groups',s:'Groups',fn:()=>go('list',{id:'scat'})},
    {ic:'🚙',t:'Car sizes',s:'Sizes',fn:()=>go('list',{id:'size'})},
    {ic:'🙈',t:'Hidden services',s:String(hid.length),hide:!hid.length,fn:()=>go('svc',{hid:1})}]);};
function svcSheet(s0,cat){if(!perm('svcEdit')){toast(T_('Ask the manager to change services'));return;}const isNew=!s0;const s=JSON.parse(JSON.stringify(s0||{cat:cat||(DB.scats[0]||{}).name||'Other',p:[0],tag:''}));
  s.out=s.out||{who:'',mode:'pass',amt:0};s.parts=s.parts||[];let outOn=!!s.out.who;
  const partners=(DB.mlists.find(L=>/partner|workshop/i.test(L.name))||{items:[]}).items.map(i=>i.name);
  const pr=k=>s.p[k]!=null?s.p[k]:s.p[s.p.length-1];const bySz=DB.sizes.length>1&&new Set(DB.sizes.map((z,k)=>f3(pr(k)))).size>1;
  openSheet(`<h3>${isNew?'New service':'Edit service'}</h3>
  <input class="field" id="sn" placeholder="Name" value="${esc(s.name||'')}">
  <input class="field ar" id="sar" dir="rtl" placeholder="الاسم بالعربية (يظهر في الفاتورة)" value="${esc(s.ar||'')}">
  <select class="field" id="sc">${DB.scats.map(g=>`<option value="${esc(g.name)}" ${g.name===s.cat?'selected':''}>${g.ic} ${esc(g.name)}</option>`).join('')}<option value="__new">＋ New group…</option></select>
  <input class="field" id="scn" placeholder="New group name" hidden>
  <label class="field-l" id="sp1w" ${bySz?'hidden':''}>Price<input class="field" id="sp1" inputmode="decimal" value="${f3(pr(0))}"></label>
  ${DB.sizes.length>1?`<label class="chk"><input type="checkbox" id="sbz" ${bySz?'checked':''}> Different price by car size</label>`:''}
  <div id="szw" ${bySz?'':'hidden'}><div class="field-l" style="display:flex;justify-content:space-between;align-items:center">Price by car size <button class="lnk" data-go2="list:size" style="min-height:0;padding:0">Edit sizes ›</button></div>
  <div class="szg" style="grid-template-columns:repeat(${Math.min(DB.sizes.length,4)},minmax(0,1fr))">${DB.sizes.map((z,k)=>`<label class="field-l">${esc(z)}<input class="field" data-sp="${k}" inputmode="decimal" value="${f3(pr(k))}"></label>`).join('')}</div></div>
  <div class="field-l">⏰ ${T_('Reminder to the customer')}</div><div class="chips">${[['','None'],['oil','Engine oil'],['gear','Gearbox oil'],['rem','After a time or km']].map(([k,l])=>`<button data-t="${k}" aria-pressed="${(s.tag||(s.rem?'rem':''))===k}">${T_(l)}</button>`).join('')}</div>
  <div class="in2" id="sremw" ${(s.tag||(s.rem?'rem':''))==='rem'?'':'hidden'}><label class="field-l">${T_('After (months)')}<input class="field" id="srmo" inputmode="numeric" value="${s.rem&&s.rem.mo||''}" placeholder="6"></label><label class="field-l">${T_('or after (km)')}<input class="field" id="srkm" inputmode="numeric" value="${s.rem&&s.rem.km||''}" placeholder="10000"></label></div>
  <details class="pmore"><summary>More details</summary>
  <label class="chk"><input type="checkbox" id="sfr" ${s.from?'checked':''}> Price “starts from” (set the real price on the job)</label>
  <div class="in2"><label class="field-l">Time it takes (min)<input class="field" id="smin" inputmode="numeric" value="${s.min||''}" placeholder="e.g. 30"></label><label class="field-l">Warranty<input class="field" id="swar" value="${esc(s.war||'')}" placeholder="e.g. 3 months"></label></div>
  ${sx('smart')?`<label class="field-l">✨ Smart compare when adding to a job<select class="field" id="srx"><option value="auto" ${s.rx===undefined?'selected':''}>Auto${rxGuess(s)?' ('+RX[rxGuess(s)].t+')':' (none)'}</option><option value="" ${s.rx===''?'selected':''}>Off for this service</option>${Object.entries(RX).map(([k,r])=>`<option value="${k}" ${s.rx===k?'selected':''}>${r.ic} ${r.t}</option>`).join('')}</select></label>`:''}
  <div class="field-l">Parts that come with it</div><div class="list" id="spl"></div>
  <select class="field" id="spa"><option value="">＋ Add a part…</option>${DB.parts.map(p=>`<option value="${p.id}">${esc(p.name)} · ${f3(p.price)}</option>`).join('')}</select>
  <div class="obox"><label class="chk" style="min-height:0"><input type="checkbox" id="soo" ${outOn?'checked':''}> <b>🏪 Done at another workshop</b></label><div id="sob"></div></div>
  ${can.cost()?`<label class="field-l">Worker commission each time (${DB.ws.currency})<input class="field" id="scm" inputmode="decimal" value="${s.comm?f3(s.comm):''}" placeholder="0.000"></label>`:''}
  <label class="chk"><input type="checkbox" id="slk" ${s.lockP?'checked':''}> Workers can't change the price</label>
  <label class="chk"><input type="checkbox" id="shd" ${s.hidden?'checked':''}> Hide (not shown when adding to a job)</label></details>
  <button class="btn" id="sok">Save</button>${!isNew?'<button class="btn ghost jb-del" id="sdel">Delete service</button>':''}`,el=>{
  const sp1=el.querySelector('#sp1'),sbz=el.querySelector('#sbz'),szw=el.querySelector('#szw');const spAll=()=>[...el.querySelectorAll('[data-sp]')];
  sp1.oninput=()=>{if(!sbz||!sbz.checked)spAll().forEach(i=>i.value=sp1.value);};
  if(sbz)sbz.onchange=()=>{szw.hidden=!sbz.checked;el.querySelector('#sp1w').hidden=sbz.checked;if(!sbz.checked)spAll().forEach(i=>i.value=sp1.value);else spAll().forEach(i=>{if(!num(i.value))i.value=sp1.value;});};
  const sp0=spAll()[0];if(sp0)sp0.addEventListener('input',()=>{sp1.value=sp0.value;});
  let tag=s.tag||(s.rem?'rem':'');el.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{tag=b.dataset.t;el.querySelectorAll('[data-t]').forEach(x=>x.setAttribute('aria-pressed',x===b));const w=el.querySelector('#sremw');if(w)w.hidden=tag!=='rem';});
  const sc=el.querySelector('#sc'),scn=el.querySelector('#scn');sc.onchange=()=>{scn.hidden=sc.value!=='__new';if(!scn.hidden)scn.focus();};
  el.querySelectorAll('[data-go2]').forEach(b=>b.onclick=()=>{closeSheet();go('list',{id:'size'});});
  const drawP=()=>{el.querySelector('#spl').innerHTML=s.parts.map((x,k)=>{const p=byId('parts',x.ref)||{name:'(deleted part)'};return `<div class="oi"><div><b>${esc(p.name)}</b><span>${p.unit==='L'?'litres':'qty'}</span></div><div class="st"><button data-pq="${k}|-1">−</button><em>${x.q}</em><button data-pq="${k}|1">+</button></div></div>`;}).join('')||'<p class="hint">None. Example: oil change → oil + filter.</p>';
    el.querySelectorAll('[data-pq]').forEach(b=>b.onclick=()=>{const [k,d]=b.dataset.pq.split('|');const x=s.parts[+k];const p=byId('parts',x.ref)||{};const st=p.unit==='L'?0.5:1;x.q=Math.round((x.q+st*(+d))*10)/10;if(x.q<=0)s.parts.splice(+k,1);drawP();});};
  el.querySelector('#spa').onchange=e=>{const p=byId('parts',e.target.value);if(p)s.parts.push({ref:p.id,q:p.unit==='L'?4:1});e.target.value='';drawP();};drawP();
  const drawO=()=>{const b=el.querySelector('#sob');if(!outOn){b.innerHTML='<p class="hint" style="margin-top:6px">For work you send out, like car wash or tyre repair.</p>';return;}
    b.innerHTML=`<input class="field" id="sow" placeholder="Which workshop" value="${esc(s.out.who)}" list="sowl" style="margin-top:8px"><datalist id="sowl">${partners.map(x=>`<option>${esc(x)}</option>`).join('')}</datalist>
    <div class="seg">${[['pass','Not in our sales'],['share','We keep a share'],['pay','We pay them']].map(([k,l])=>`<button data-om="${k}" class="${s.out.mode===k?'on':''}">${l}</button>`).join('')}</div>
    ${s.out.mode!=='pass'?`<label class="field-l">${s.out.mode==='share'?'We keep each time':'We pay them each time'} (${DB.ws.currency})<input class="field" id="soa" inputmode="decimal" value="${s.out.amt?f3(s.out.amt):''}"></label>`:''}
    <p class="hint">${{pass:'The customer pays us and sees it on the invoice. It is not counted in our sales or profit. The app keeps what we owe them.',share:'Counted in sales. Our profit is only the share we keep; the rest is owed to them.',pay:'Counted in sales. What we pay them is the cost, so profit is the difference.'}[s.out.mode]}</p>`;
    b.querySelectorAll('[data-om]').forEach(x=>x.onclick=()=>{keepO();s.out.mode=x.dataset.om;drawO();});};
  const keepO=()=>{const w=el.querySelector('#sow');if(w)s.out.who=w.value.trim();const a=el.querySelector('#soa');if(a)s.out.amt=num(a.value);};
  el.querySelector('#soo').onchange=e=>{keepO();outOn=e.target.checked;drawO();};drawO();
  el.querySelector('#sok').onclick=()=>{const n=$('#sn').value.trim();if(!n){toast('Type a name');return;}keepO();if(outOn&&!s.out.who){toast('Type which workshop does it');return;}let g=sc.value;
    if(g==='__new'){g=scn.value.trim();if(!g){toast('Type the group name');return;}const ex=DB.scats.find(x=>x.name.toLowerCase()===g.toLowerCase());if(ex)g=ex.name;else DB.scats.push({id:uid('g'),name:g,ic:'🔧'});}
    if(!sbz||!sbz.checked)spAll().forEach(i=>i.value=sp1.value);
    if(s0){const np=[...el.querySelectorAll('[data-sp]')].map(i=>num(i.value));if(np.some((x,i)=>Math.abs(x-(+s0.p[i]||0))>0.0005))audit('price','Service '+s0.name+': '+s0.p.map(f3).join('/')+' → '+np.map(f3).join('/'));}
    const t=s0||{id:uid('s'),custom:true};if(!s0)DB.services.push(t);
    Object.assign(t,{name:n,ar:$('#sar').value.trim(),cat:g,p:[...el.querySelectorAll('[data-sp]')].map(i=>num(i.value)),from:$('#sfr').checked,min:parseInt($('#smin').value)||0,war:$('#swar').value.trim(),tag:tag==='rem'?'':tag,rem:tag==='rem'&&(num($('#srmo').value)||num($('#srkm').value))?{mo:num($('#srmo').value)||0,km:num($('#srkm').value)||0}:null,parts:s.parts,out:outOn?s.out:null,lockP:$('#slk').checked,hidden:$('#shd').checked});
    const cm=$('#scm');if(cm)t.comm=num(cm.value);const rxe=$('#srx');if(rxe){if(rxe.value==='auto')delete t.rx;else t.rx=rxe.value;}
    if(outOn&&!partners.includes(s.out.who)){let L=DB.mlists.find(L=>/partner|workshop/i.test(L.name));if(!L){L={id:uid('ml'),name:'Partner workshops',ic:'🏪',note:'Workshops that do work for us.',items:[],inMenu:true};DB.mlists.push(L);}L.items.push({id:uid('li'),name:s.out.who,note:''});}
    save();closeSheet();render();};
  const d=el.querySelector('#sdel');if(d)d.onclick=()=>confirmSheet(`Delete “${esc(s0.name)}”? Old invoices keep it.`,'Delete service',()=>{audit('delete','Service '+s0.name);DB.services=DB.services.filter(x=>x!==s0);save();render();});});}
/* canned jobs */
SCREENS.canned=m=>{m.innerHTML=head('Canned jobs',`<button class="lnk" id="cjadd">＋ New</button>`)+`<p class="hint">A canned job is a set you add in one tap, e.g. “Camry 2.5 oil service” = oil 4.4 L + filter + labour.</p>
  <div class="list">${DB.canned.map(c=>`<button class="row" data-cj="${c.id}"><div><b>${esc(c.name)}</b><span>${c.items.map(i=>esc(i.d)).join(' + ')}</span></div><span class="v">${f3(c.items.reduce((a,i)=>a+i.q*i.p,0))}</span></button>`).join('')||empty('📦','No canned jobs yet.')}</div>`;
  $('#cjadd').onclick=()=>cannedSheet();$$('[data-cj]').forEach(b=>b.onclick=()=>cannedSheet(DB.canned.find(x=>x.id===b.dataset.cj)));};
function cannedSheet(c){const isNew=!c;c=c||{name:'',items:[]};const items=c.items.map(i=>Object.assign({},i));
  const draw=el=>{el.querySelector('#cji').innerHTML=items.map((i,k)=>`<div class="oi"><div><b>${esc(i.d)}</b><span>${i.k==='part'?'Part':'Labour'} · ${f3(i.p)}${i.u?'/'+i.u:''}</span></div><div class="st"><button data-cq="${k}|-1">−</button><em>${i.q}</em><button data-cq="${k}|1">+</button></div></div>`).join('')+`<div class="card"><div class="h"><b>Total</b><b>${f3(items.reduce((a,i)=>a+i.q*i.p,0))}</b></div></div>`;
    el.querySelectorAll('[data-cq]').forEach(b=>b.onclick=()=>{const [k,d]=b.dataset.cq.split('|');const i=items[+k];const st=i.u==='L'?0.1:1;i.q=Math.round((i.q+st*(+d))*10)/10;if(i.q<=0)items.splice(+k,1);draw(el);});};
  openSheet(`<h3>${isNew?'New canned job':'Edit canned job'}</h3><input class="field" id="cjn" placeholder="Name (e.g. Camry 2.5 oil service)" value="${esc(c.name)}"><div id="cji" class="list"></div>
   <select class="field" id="cjs"><option value="">＋ Add a service…</option>${DB.services.map(s=>`<option value="${s.id}">${esc(s.name)} · ${f3(s.p[0])}</option>`).join('')}</select>
   <select class="field" id="cjp"><option value="">＋ Add a part…</option>${DB.parts.map(p=>`<option value="${p.id}">${esc(p.name)} · ${f3(p.price)}</option>`).join('')}</select>
   <button class="btn" id="cjok">Save</button>${!isNew?'<button class="btn ghost jb-del" id="cjdel">Delete</button>':''}`,el=>{draw(el);
   el.querySelector('#cjs').onchange=e=>{const s=byId('services',e.target.value);if(s)items.push({k:'labour',ref:s.id,d:s.name,q:1,u:'',p:s.p[0],tag:s.tag});e.target.value='';draw(el);};
   el.querySelector('#cjp').onchange=e=>{const p=byId('parts',e.target.value);if(p)items.push({k:'part',ref:p.id,d:p.name,num:p.num,q:p.unit==='L'?4:1,u:p.unit==='L'?'L':'',p:+p.price,cost:+p.cost||0});e.target.value='';draw(el);};
   el.querySelector('#cjok').onclick=()=>{const n=$('#cjn').value.trim();if(!n||!items.length){toast('Name and at least one item');return;}if(isNew){c.id=uid('t');DB.canned.push(c);}c.name=n;c.items=items;save();closeSheet();render();};
   const d=el.querySelector('#cjdel');if(d)d.onclick=()=>{audit('delete','Canned job '+c.name);DB.canned=DB.canned.filter(x=>x!==c);save();closeSheet();render();};});}
/* inspections */
SCREENS.insp=m=>{m.innerHTML=head('Inspection checklists',`<button class="lnk" id="iadd">＋ New</button>`)+`<p class="hint">Keep them short: 15 to 20 items. Workers tap green, yellow or red.</p><div class="list">${DB.insp.map(t=>`<button class="row" data-ie="${t.id}"><div><b>${esc(t.name)}</b><span>${t.items.length} items</span></div><span class="v">Edit</span></button>`).join('')}</div>`;
  const edit=t=>{const isNew=!t;t=t||{name:'',items:[]};openSheet(`<h3>${isNew?'New checklist':'Edit checklist'}</h3><input class="field" id="in" placeholder="Name" value="${esc(t.name)}"><label class="field-l">One item per line<textarea class="field" id="ii" rows="10">${esc(t.items.join('\n'))}</textarea></label><button class="btn" id="iok">Save</button>${!isNew?'<button class="btn ghost jb-del" id="idel">Delete</button>':''}`,el=>{
   el.querySelector('#iok').onclick=()=>{const n=$('#in').value.trim();const it=$('#ii').value.split('\n').map(x=>x.trim()).filter(Boolean);if(!n||!it.length){toast('Name and items');return;}if(isNew){t.id=uid('i');DB.insp.push(t);}t.name=n;t.items=it;save();closeSheet();render();};
   const d=el.querySelector('#idel');if(d)d.onclick=()=>{audit('delete','Checklist '+t.name);DB.insp=DB.insp.filter(x=>x!==t);save();closeSheet();render();};});};
  $('#iadd').onclick=()=>edit();$$('[data-ie]').forEach(b=>b.onclick=()=>edit(DB.insp.find(x=>x.id===b.dataset.ie)));};

/* ---------- money owed: on the customer page, when the customer comes back, and the Debts list ---------- */
function debtText(c){const d=custDebt(c.id),cur=DB.ws.currency==='OMR'?'ر.ع':DB.ws.currency;const items=d.list.map(x=>{const v=vehOf(x.j);return '• فاتورة رقم '+x.j.inv.no+' · '+fmtD(x.j.inv.t||x.j.t)+(v&&v.make?' · '+carName(v):'')+': '+f3(x.due)+' '+cur;}).join('\n');
  return msg('payreq',{name:c.name||'',due:f3(d.due)+' '+cur,items});}
function debtBox(c){const d=custDebt(c.id);if(!d.list.length)return '';
  return `<div class="debtbox"><div class="dh"><b>⚠️ ${T_('Owes '+f3(d.due)+' OMR')}</b>${c.payRem?`<span>${T_('Reminded')} ${fmtD(c.payRem)}</span>`:''}</div>
   ${d.list.map(x=>`<button class="row" data-go="inv:${x.j.id}"><div><b>#${x.j.inv.no} · ${f3(x.due)}</b><span>${fmtD(x.j.inv.t||x.j.t)} · ${T_(x.days+' days')}${vehOf(x.j).make?' · '+esc(carName(vehOf(x.j))):''}</span></div><span class="v">${T_('Record payment')} ›</span></button>`).join('')}
   <div class="two">${can.invoice()||can.money()?`<button class="btn sm" id="dbpay">💵 ${T_('Take a payment')}</button>`:'<span></span>'}${c.phone?`<button class="btn wa sm" id="dbrem">💳 ${T_('Payment reminder')}</button>`:'<span></span>'}</div></div>`;}
function debtBind(c){const b=$('#dbrem');if(b)b.onclick=()=>{shareText(c.phone,debtText(c));c.payRem=now();audit('money','Payment reminder · '+(c.name||''));save();render();};
  const p=$('#dbpay');if(p)p.onclick=()=>debtPaySheet(c);}
/* one payment for the whole debt (or part of it): goes to the oldest invoices first */
function debtPaySheet(c){const d=custDebt(c.id);if(!d.list.length)return;const pm=(DB.ws.pay||['Cash','Card','Transfer']).filter(m=>!isCreditM(m));let m=pm[0];
  openSheet(`<h3>💵 ${T_('Take a payment')}</h3><p class="hint">${esc(c.name||'')} · ${T_('owes')} <bdi>${f3(d.due)}</bdi> · ${d.list.length} ${T_('invoices')}. ${T_('The oldest invoices are paid first.')}</p>
   <input class="field" id="dpa" inputmode="decimal" value="${f3(d.due)}"><div class="chips" id="dpm">${pm.map(x=>`<button data-m="${esc(x)}" aria-pressed="${x===m}">${esc(T_(x))}</button>`).join('')}</div><button class="btn" id="dpok">${T_('Save payment')}</button>`,el=>{
    el.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{m=b.dataset.m;el.querySelectorAll('[data-m]').forEach(x=>x.setAttribute('aria-pressed',x===b));});
    el.querySelector('#dpok').onclick=()=>{let a=Math.round(num($('#dpa').value)*1000)/1000;if(!(a>0)){toast(T_('Type the amount'));return;}if(a>d.due+0.0005){toast(T_('More than the debt'));return;}
      const t=now(),by=S.user.name,done=[];for(const x of custDebt(c.id).list){if(a<=0.0005)break;const amt=Math.round(Math.min(a,x.due)*1000)/1000;x.j.pays.push({m,amt,t,by});a=Math.round((a-amt)*1000)/1000;
        logJ(x.j,'Payment '+f3(amt)+' · '+m);if(jobTotals(x.j).due<=0.0005)closeJob(x.j);done.push('#'+x.j.inv.no+' '+f3(amt));}
      audit('pay','Debt payment · '+(c.name||'')+' · '+done.join(', '));save();closeSheet();render();toast(T_('Saved')+' · '+done.length+' '+T_('invoices'));};});}
/* 2.42.2: take a payment on ONE invoice straight from a list (home, work, debts, the job) — before, a "pay later"
   invoice had to be opened, then the invoice page, then the payment chips at the bottom (Sulaiman 18 Nov). */
const canPay=()=>can.invoice()||can.money();
const jobDue=j=>j&&isInvoiced(j)&&!j.returned?Math.round(jobTotals(j).due*1000)/1000:0;
function jobPaySheet(j,m0){if(!j)return;const due=jobDue(j);if(!(due>0.0005)){toast(T_('Paid in full'));return;}if(!canPay())return;
  const pm=(DB.ws.pay||['Cash','Card','Transfer']).filter(m=>!isCreditM(m));let m=pm.includes(m0)?m0:pm[0];const v=vehOf(j)||{},c=custOf(j)||{};
  try{trail('pay','sheet #'+j.inv.no);}catch(e){}
  openSheet(`<h3>💵 ${T_('Take payment')} · #${j.inv.no}</h3><p class="hint"><b>${esc(c.name||'Walk-in')}</b> · ${esc(carName(v)||'')}${v.plate?' · '+esc(v.plate):''}<br>${fmtD(j.inv.t||j.t)} · ${T_('due')} <b class="bad"><bdi>${f3(due)}</bdi></b></p>
   <div class="chips big" id="jpm">${pm.map(x=>`<button data-m="${esc(x)}" aria-pressed="${x===m}">${esc(T_(x))}</button>`).join('')}</div>
   <input class="field" id="jpa" inputmode="decimal" value="${f3(due)}" aria-label="${T_('Amount')}"><button class="btn okb" id="jpok">💵 ${T_('Save payment')}</button>
   <button class="btn ghost" data-go="inv:${j.id}">🧾 ${T_('Open the invoice')}</button>`,el=>{
    el.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{m=b.dataset.m;el.querySelectorAll('[data-m]').forEach(x=>x.setAttribute('aria-pressed',x===b));});
    el.querySelector('#jpok').onclick=()=>{const d=jobDue(j);let a=Math.round(numDec(el.querySelector('#jpa').value)*1000)/1000;if(!(a>0)){toast(T_('Type the amount'));return;}if(a>d+0.0005){toast(T_('More than what is owed')+' ('+f3(d)+')');return;}
      j.pays=j.pays||[];j.pays.push({m,amt:a,t:now(),by:S.user.name});audit('pay','Payment '+f3(a)+' '+m+' · invoice #'+j.inv.no);logJ(j,'Paid '+f3(a)+' · '+m);
      const left=jobDue(j);if(left<=0.0005)closeJob(j);save();closeSheet();render();toast(left>0.0005?T_('Saved')+' · '+T_('still due')+' '+f3(left):T_('Paid in full')+' ✓');};});}
/* 2.42.2: a payment saved by mistake — the owner presses and holds it on the invoice page (no extra button) */
function payCancel(j,i){const p=j&&(j.pays||[])[i];if(!p||!(S.user&&S.user.role==='owner'))return;const day=dayKey(p.t);const closed=(DB.closes||[]).some(c=>c.date===day);
  confirmSheet(`${T_('Cancel this payment?')}<br><small>#${j.inv?j.inv.no:j.no} · ${esc(T_(p.m))} · <bdi>${f3(p.amt)}</bdi> · ${fmtD(p.t)} ${hm(p.t)} · ${esc(p.by||'')}</small>${closed&&p.m==='Cash'?`<br><small class="bad">⚠️ ${T_('That day was already closed — the counted cash will not match.')}</small>`:''}`,'✕ '+T_('Cancel the payment'),()=>{
    const x=j.pays.indexOf(p);if(x<0)return;j.pays.splice(x,1);audit('pay','Payment cancelled '+f3(p.amt)+' '+p.m+' · invoice #'+(j.inv?j.inv.no:j.no)+' (was by '+(p.by||'')+' '+fmtD(p.t)+')');logJ(j,'Payment cancelled '+f3(p.amt)+' · '+p.m);
    save();render();toast(T_('Payment cancelled'));});}
(function(){const I=SCREENS.inv;if(!I)return;SCREENS.inv=m=>{I(m);const j=byId('jobs',S.p&&S.p.id);if(!j||!(S.user&&S.user.role==='owner'))return;m.querySelectorAll('[data-pyi]').forEach(r=>longPress(r,()=>payCancel(j,+r.dataset.pyi)));};})();
function debtNote(cid){if(!can.money())return '';const d=custDebt(cid);if(!d.list.length)return '';const o=d.list[0];
  return `<div class="debtnote">⚠️ ${T_('This customer owes '+f3(d.due)+' OMR')} · ${T_('invoice')} #${o.j.inv.no}${d.list.length>1?' +'+(d.list.length-1):''} · ${T_(o.days+' days')}</div>`;}
SCREENS.debts=m=>{if(!can.money()){go('home');return;}
  const rows=DB.customers.map(c=>({c,d:custDebt(c.id)})).filter(x=>x.d.list.length).sort((a,b)=>b.d.list[0].days-a.d.list[0].days);
  const tot=totalDue();const sel=S.debtSel||(S.debtSel=null);
  m.innerHTML=head('Debts',rows.length?`<button class="lnk" id="dsel">${sel?'Cancel':'Select'}</button>`:'')+`
  <div class="kpis2"><div class="kpi org"><b>${f3(tot)}</b><span>Due · ${esc(DB.ws.currency)}</span></div><div class="kpi"><b>${rows.length}</b><span>Customers</span></div></div>
  ${rows.length?`<div class="list">${rows.map(({c,d})=>`<div class="drow${sel&&sel.has(c.id)?' on':''}" data-dc="${c.id}">${sel?`<i class="ck">${sel.has(c.id)?'✓':''}</i>`:''}<div class="dt"><b>${esc(c.name||'')}</b><span>${d.list.length} ${T_(d.list.length===1?'invoice':'invoices')} · ${T_('oldest')} ${T_(d.list[0].days+' days')}${c.payRem?' · '+T_('Reminded')+' '+fmtD(c.payRem):''}</span></div><b class="da">${f3(d.due)}</b>${!sel&&c.phone?`<button class="btn wa sm" data-dw="${c.id}">💳</button>`:''}</div>`).join('')}</div>`:empty('✅','Nobody owes money.')}
  ${sel?`<div class="selb2"><b>${sel.size} ${T_('selected')}</b><button class="btn sm" id="dsend" ${sel.size?'':'disabled'}>💳 ${T_('Send reminders')}</button></div>`:''}`;
  const ds=$('#dsel');if(ds)ds.onclick=()=>{S.debtSel=sel?null:new Set();render();};
  $$('[data-dc]').forEach(r=>{let tm=0,long=false;const id=r.dataset.dc;
    r.onclick=e=>{if(e.target.closest('[data-dw],[data-dpay]'))return;if(long){long=false;return;}if(S.debtSel){S.debtSel.has(id)?S.debtSel.delete(id):S.debtSel.add(id);render();}else go('custd',{id});};
    r.addEventListener('pointerdown',()=>{tm=setTimeout(()=>{long=true;if(!S.debtSel)S.debtSel=new Set();S.debtSel.add(id);try{navigator.vibrate&&navigator.vibrate(15);}catch(e){}render();},500);});
    ['pointerup','pointerleave','pointercancel'].forEach(ev=>r.addEventListener(ev,()=>clearTimeout(tm)));});
  $$('[data-dw]').forEach(b=>b.onclick=()=>{const c=byId('customers',b.dataset.dw);shareText(c.phone,debtText(c));c.payRem=now();save();render();});
  const sd=$('#dsend');if(sd)sd.onclick=()=>{if(!S.debtSel)return;const cs=[...S.debtSel].map(id=>byId('customers',id)).filter(c=>c&&c.phone);
    openSheet(`<h3>💳 ${T_('Send reminders')}</h3><p class="hint">${T_('Tap each one. WhatsApp opens with the message ready; come back for the next.')}</p><div class="list">${cs.map(c=>`<button class="row" data-ds="${c.id}"><div><b>${esc(c.name)}</b><span>${f3(custDebt(c.id).due)} ${esc(DB.ws.currency)}</span></div><span class="v">${c.payRem&&now()-c.payRem<36e5?'✓':T_('Send')+' ›'}</span></button>`).join('')}</div>`,el=>{
      el.querySelectorAll('[data-ds]').forEach(b=>b.onclick=()=>{const c=byId('customers',b.dataset.ds);shareText(c.phone,debtText(c));c.payRem=now();save();b.querySelector('.v').textContent='✓';b.classList.add('done');});});
    S.debtSel=null;render();};
};
