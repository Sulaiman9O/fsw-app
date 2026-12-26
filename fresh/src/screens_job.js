/* ---------- JOB ---------- */
const NEXT={estimate:['new','Customer agreed → job card'],new:['work','Start work'],work:['ready','Car is ready'],ready:['done','Delivered']};
function logJ(j,t){(j.log=j.log||[]).push([now(),t+' · '+((S.user&&S.user.name)||'')]);}
SCREENS.job=m=>{
  const j=byId('jobs',S.p.id);if(!j){go('work');return;}
  const v=vehOf(j),c=custOf(j),T=jobTotals(j),[sl,sc]=STAGE[j.stage];const nx=NEXT[j.stage];
  const stages=['new','work','ready','done'];const si=stages.indexOf(j.stage);
  m.innerHTML=head((j.stage==='estimate'?'Estimate':'Job')+' <bdi dir="ltr">#'+j.no+'</bdi>',`<span class="tag" style="background:${sc};color:#000">${sl}</span>`)+`
  <div class="card"><div class="h">${!isInvoiced(j)&&!j.invEdit?'<button class="jcar" data-jcar>':'<b>'}${esc(carName(v)||'Car')} ${v.plate?`<span class="pl">${esc(v.plate)}</span>`:''}${!isInvoiced(j)&&!j.invEdit?' <em>✎</em></button>':'</b>'}<button class="lnk" data-go="custd:${c.id}">${esc(c.name||'')} ›</button></div>
   <span class="sub">${v.engine?'⚙️ <bdi data-notr>'+esc(engShort(v.engine))+'</bdi><br>':''}${c.phone?'<bdi dir="ltr">'+esc(c.phone)+'</bdi> · ':''}<button class="kmchip" data-kmj>🛣 ${j.km?'<bdi>'+kmf(j.km)+'</bdi> '+odoU(v):T_('Add km')} ✎</button> · <bdi data-notr>${langPref()==='ar'?'فُتح '+dayH12(j.t)+' بواسطة '+esc(j.by)+(j.eta&&j.stage==='work'?' · جاهزة ~'+h12(j.eta):''):'opened '+dayH12(j.t)+' by '+esc(j.by)+(j.eta&&j.stage==='work'?' · ready ~'+h12(j.eta):'')}</bdi></span></div>
  ${j.stage!=='estimate'?`<div class="jb-steps">${stages.map((s,i)=>`<div class="${i<=si?'on':''}" style="--sc:${STAGE[s][1]}"><i></i><span>${STAGE[s][0]}</span></div>`).join('')}</div>`:''}
  ${nx?`<button class="btn okb" id="jnext">${nx[1]}</button>`:''}
  ${sec('Services & parts',`${(j.items||[]).length} items`)}
  ${S.selJ&&S.selJ.id===j.id?selBar(j):''}<div class="jb-list">${(j.items||[]).map((it,i)=>`<button class="jb-r it${it.pend?' pend':''}${S.selJ&&S.selJ.id===j.id?' selm'+(S.selJ.set.has(i)?' on':''):''}" data-it="${i}">${S.selJ&&S.selJ.id===j.id?'<i class="ck">'+(S.selJ.set.has(i)?'✓':'')+'</i>':''}<div>${(()=>{const N=itemName(it);return esc(N.main)+(N.sub?'<span class="en2" data-notr>'+esc(N.sub)+'</span>':'');})()}${it.custPart?' <span class="tg tgr">customer part</span>':''}${it.free?' <span class="tg tok">free</span>':''}${it.oldp?' <span class="tg tgw">'+T_('old price, check')+'</span>':''}<small>${it.k==='part'?T_('Part'):T_('Labour')}${it.num?' · <bdi dir="ltr" data-notr>'+esc(it.num)+'</bdi>':''}${it.q!==1||it.u?' · '+(+it.q)+(it.u?' '+esc(it.u):'')+' × '+f3(it.p):''}${it.outside?' · '+T_('bought outside'):''}${it.vend?' · 🏪 <span data-notr>'+esc(it.vend)+'</span>':''}${it.note?' · 📝 '+esc(it.note):''}</small></div><b>${it.pend?'Price?':f3(it.q*it.p)}</b></button>`).join('')}
   ${!isInvoiced(j)?`<button class="jb-r add" id="jadd"><span class="plus2">＋</span><div><b>Add service or part</b><small>Oil change, filters, brakes, labour…</small></div><em>›</em></button>`:''}
   ${T.disc?`<div class="jb-r"><div>Discount${j.discPct?` (${j.discPct}%)`:''}${j.discOn==='labour'?' · '+T_('on labour'):''}</div><b>−${f3(T.disc)}</b></div>`:''}
   ${T.wo?`<div class="jb-r"><div>${T_('Written off')}</div><b>${f3(T.wo)}</b></div>`:''}<div class="jb-r tot"><div>Total<small>Parts ${f3(T.parts)} · Labour ${f3(T.labour)}${showCost()&&T.parts?` · profit ${f3(T.profit)}`:''}</small></div><b>${eyeBtn()}${f3(T.total)} ${DB.ws.currency}</b></div></div>
  ${!isInvoiced(j)&&can.discount()?`<button class="btn ghost sm" id="jdisc">Discount</button>`:''}
  ${rxBar(j)}${chkBox(j)}
  ${sec('Inspection',j.insp?`${Object.values(j.insp.r||{}).filter(x=>x==='bad').length} red · ${Object.values(j.insp.r||{}).filter(x=>x==='warn').length} yellow`:'')}
  ${j.insp?`<button class="row" id="jinsp"><div><b>${esc(j.insp.name)}</b><span>${Object.keys(j.insp.r||{}).length}/${j.insp.items.length} checked</span></div><span class="v">Open ›</span></button>`:`<button class="btn ghost sm" id="jinsp">＋ Start an inspection</button>`}
  ${(j.ph||[]).length?`<div class="lbl">📎 ${T_('Pictures')}</div><div class="jph">${(j.ph||[]).map(id=>{const p=photoOf(id);return p?`<button data-jph="${id}"><img src="${p.img}" alt="" loading="lazy">${p.kind==='sig'?`<small>${T_('Customer signature')}</small>`:''}</button>`:'';}).join('')}</div>`:''}
  <label class="field-l">Notes<textarea class="field" id="jnotes" rows="2" placeholder="What the customer said, what we found…">${esc(j.notes||'')}</textarea></label>
  <div class="two">${j.stage==='estimate'?`<button class="btn ghost" id="jsendest">📤 Send estimate</button>`:isInvoiced(j)?`<button class="btn ghost" data-go="inv:${j.id}">🧾 Invoice #${j.inv.no}</button>`:can.invoice()?`<button class="btn ghost" id="jinv">✅ ${T_('Close, payment later')}</button>`:`<span></span>`}
   ${j.stage==='estimate'?'':'<button class="btn ghost" id="jstk">🏷️ Sticker</button>'}</div>
  ${c.phone&&(j.stage==='ready'||j.stage==='done')?`<button class="btn wa" id="jwa">WhatsApp: car is ready</button>`:''}
  ${sec('Timeline')}<div class="jb-log">${j.log.slice().reverse().map(l=>`<div><span>${hm(l[0])}</span>${esc(l[1])}</div>`).join('')}</div>
  ${can.del()&&!isInvoiced(j)?`<button class="btn ghost jb-del" id="jdel">Delete ${j.stage==='estimate'?'estimate':'job'}</button>`:''}`;
  const nb=$('#jnext');if(nb)nb.onclick=()=>{
    if(j.stage==='estimate'){if(j.inv){logJ(j,'Old estimate invoice #'+j.inv.no+' dropped');delete j.inv;delete j.invLink;delete j.nost;}j.stage='new';j.fromEst=true;logJ(j,'Customer agreed');save();render();return;}
    if(j.stage==='new'){const mins=(j.items||[]).reduce((a,i)=>a+(+i.min||0)*(i.k==='part'?0:Math.max(1,Math.round(+i.q||1))),0);openSheet(`<h3>How long will it take?</h3>${mins?`<p class="hint">The services on this job take about <b>${mins>=60?Math.floor(mins/60)+' h '+(mins%60?mins%60+' min':''):mins+' min'}</b>.</p>`:''}<div class="chips big">${mins?`<button data-eta="${mins}">≈ ${mins>=60?(Math.round(mins/6)/10)+' h':mins+' min'} (services)</button>`:''}${[[30,'30 min'],[60,'1 hour'],[120,'2 hours'],[180,'3 hours'],[1440,'Tomorrow']].map(([x,l])=>`<button data-eta="${x}">${l}</button>`).join('')}</div>`,el=>el.querySelectorAll('[data-eta]').forEach(b=>b.onclick=()=>{const x=+b.dataset.eta;j.eta=x>=1440?new Date(new Date().setHours(33,0,0,0)).getTime():now()+x*60e3;j.stage='work';logJ(j,'Working · ETA '+b.textContent);save();closeSheet();render();}));return;}
    if(j.stage==='ready'&&!isInvoiced(j)){/* a car is never handed over without closing its job */if(can.invoice())payNow(j);else toast(T_('Ask the manager to close the job first'));return;}
    const was=j.stage;j.stage=nx[0];logJ(j,STAGE[nx[0]][0]);if(j.stage==='done')makeReminders(j);save();render();if(was==='work'&&j.stage==='ready')undoBar(T_('Marked ready'),()=>{if(j.stage!=='ready'||isInvoiced(j))return;j.stage='work';logJ(j,'Back to working (undo)');save();render();});};
  const ad=$('#jadd');if(ad)ad.onclick=()=>addItemSheet(j);rxBind(j);
  $$('[data-sa]').forEach(b=>b.onclick=()=>selAct(j,b.dataset.sa));
  $$('[data-it]').forEach(b=>b.onclick=()=>{if(S.selJ&&S.selJ.id===j.id){const k=+b.dataset.it;S.selJ.set.has(k)?S.selJ.set.delete(k):S.selJ.set.add(k);render();return;}if(isInvoiced(j)){editInvAsk(j);return;}PRESS=null;itemMenu(j,+b.dataset.it);});
  const ds=$('#jdisc');if(ds)ds.onclick=()=>{let on=j.discOn==='labour'?'labour':'all';openSheet(`<h3>Discount</h3>
   <div class="chips"><button data-don="labour" aria-pressed="${on==='labour'}">On labour</button><button data-don="all" aria-pressed="${on==='all'}">On the whole invoice</button></div>
   <div class="in2"><input class="field" id="dam" inputmode="decimal" placeholder="Amount (${DB.ws.currency})" value="${j.discPct?'':j.disc||''}"><input class="field" id="dpc" inputmode="decimal" placeholder="or %" value="${j.discPct||''}"></div>
   <p class="hint">Leave both empty or 0 to remove the discount.</p><button class="btn" id="dok">Save</button>`,el=>{
    el.querySelectorAll('[data-don]').forEach(b=>b.onclick=()=>{on=b.dataset.don;el.querySelectorAll('[data-don]').forEach(x=>x.setAttribute('aria-pressed',x===b));});
    el.querySelector('#dok').onclick=()=>{const p=num($('#dpc').value),a=num($('#dam').value);const where=on==='labour'?' on labour':'';
      if(!(p>0)&&!(a>0)){const had=+j.disc||+j.discPct;j.disc=0;delete j.discPct;delete j.discOn;if(had){audit('discount','Discount removed on #'+j.no);logJ(j,'Discount removed');}save();closeSheet();render();return;}
      j.discPct=p>0?p:0;j.disc=p>0?0:a;if(on==='labour')j.discOn='labour';else delete j.discOn;if(!j.discPct)delete j.discPct;
      const T2=jobTotals(j);audit('discount','Discount on #'+j.no+': '+(p>0?p+'%':f3(a))+where+' = '+f3(T2.disc));logJ(j,'Discount '+(p>0?p+'%':f3(a))+where+' = '+f3(T2.disc));save();closeSheet();render();};});};
  {let n0=j.notes||'';$('#jnotes').onchange=e=>{const v=e.target.value,c=j.notes||'';/* someone wrote another note meanwhile: keep both */j.notes=c!==n0&&c!==v&&c?(v?v+'\n'+c:c):v;n0=j.notes;if(v!==j.notes)e.target.value=j.notes;save();};}
  $$('[data-jph]').forEach(b=>b.onclick=()=>{const p=photoOf(b.dataset.jph);if(p)openSheet(`<img src="${p.img}" style="width:100%;border-radius:14px;background:#fff">`);});
  $('#jinsp').onclick=()=>{if(j.insp)inspSheet(j);else openSheet(`<h3>Choose a checklist</h3><div class="list">${DB.insp.map(t=>`<button class="row" data-ti="${t.id}"><div><b>${esc(t.name)}</b><span>${t.items.length} items</span></div><span class="v">›</span></button>`).join('')}</div>`,el=>el.querySelectorAll('[data-ti]').forEach(b=>b.onclick=()=>{const t=DB.insp.find(x=>x.id===b.dataset.ti);j.insp={name:t.name,items:t.items.slice(),r:{}};logJ(j,'Inspection started');save();inspSheet(j);}));};
  const se=$('#jsendest');if(se)se.onclick=()=>sendEstimate(j);
  const iv=$('#jinv');if(iv)iv.onclick=()=>makeInvoice(j);
  if($('#jstk'))$('#jstk').onclick=()=>stickerSheet(j);
  const wa=$('#jwa');if(wa)wa.onclick=()=>shareText(c.phone,msg('ready',jobVars(j)));
  const dl=$('#jdel');if(dl)dl.onclick=()=>confirmSheet('Delete '+(j.stage==='estimate'?'estimate':'job')+' #'+j.no+'?','Delete',()=>{audit('delete',(j.stage==='estimate'?'Estimate':'Job')+' #'+j.no+' deleted ('+carName(vehOf(j))+')');DB.jobs=DB.jobs.filter(x=>x!==j);save();go('work');});
};
function shareText(phone,t){const u='https://wa.me/'+(phone?waNum(phone):'')+'?text='+encodeURIComponent(t);try{if(window.CapApp)location.href=u;else{const w=window.open(u,'_blank');if(w){try{w.opener=null;}catch(e){}}else location.href=u;}}catch(e){}if(navigator.clipboard)navigator.clipboard.writeText(t).catch(()=>{});}
function jobVars(j){const v=vehOf(j),c=custOf(j),T=jobTotals(j);const cur=DB.ws.currency==='OMR'?'ر.ع':DB.ws.currency;
  return {name:c.name||'',car:carName(v),plate:v.plate||'',no:isInvoiced(j)?j.inv.no:j.no,date:fmtD(isInvoiced(j)?j.inv.t:j.t),
    items:(j.items||[]).filter(i=>!i.pend).map(i=>'• '+(i.ar||i.d)+(i.q!==1||i.u?' '+(+i.q)+(i.u?' '+i.u:'')+' × '+f3(i.p):'')+': '+f3(i.q*i.p)).join('\n')+(T.disc?'\nخصم: −'+f3(T.disc):''),
    total:f3(T.total)+' '+cur,paid:f3(T.paid)+' '+cur,due:f3(T.due)+' '+cur,km:j.km?kmf(j.km)+(isMi(vehOf(j))?' ميل':''):'',warranty:DB.ws.warranty||''};}
function docText(j,kind){const x=jobVars(j);if(kind==='estimate')x.no=j.no;return msg(kind,x);}
/* add / edit items */
/* how often each service was used: by its id, or for old imported lines by the name ("Sedan Engine Oil Change Service" = "Engine Oil Change") */
let SVCU=null;const svcKey=x=>String(x||'').toLowerCase().replace(/\b(sedan|suv|4\s*[x×]\s*4|pick\s*-?up|small|big|large|car|service|services|for)\b/g,'').replace(/[^a-z0-9\u0600-\u06ff]/g,'');
function svcUse(){const k=DB.jobs.length+'|'+DB.services.length;if(SVCU&&SVCU.k===k)return SVCU.u;const u={},by={};DB.services.forEach(s=>{[s.name,s.ar].forEach(n=>{const t=svcKey(n);if(t&&!by[t])by[t]=s.id;});});
  DB.jobs.forEach(j=>(j.items||[]).forEach(i=>{if(i.k==='part')return;const id=(i.ref&&byId('services',i.ref))?i.ref:by[svcKey(i.d)]||by[svcKey(i.ar)];if(id)u[id]=(u[id]||0)+1;}));SVCU={k,u};return u;}
function svcItem(s,v){return {k:'labour',ref:s.id,d:s.name,ar:s.ar||'',q:1,u:'',p:svcPrice(s,v),tag:s.tag,war:s.war||'',min:+s.min||0,comm:+s.comm||0,by:S.user.name,lockP:!!s.lockP,from:!!s.from,out:s.out&&s.out.who?Object.assign({},s.out):null};}
/* search that forgives spaces, dashes and case: "5w30" finds "5W-30"; Arabic names count too */
const normQ=x=>String(x||'').toLowerCase().replace(/[\s\-_.\/]+/g,'');
const qHit=(q,...xs)=>{const n=normQ(q);if(!n)return true;return xs.some(x=>normQ(x).includes(n)||normQ(T_(x||'')).includes(n));};
function lastVisit(j){const v=vehOf(j);if(!v)return null;return DB.jobs.filter(x=>x.id!==j.id&&x.veh===v.id&&(x.items||[]).length).sort((a,b)=>b.t-a.t)[0]||null;}
/* an old line (often imported from the old system, with no link) → today's service or part, so the price is today's and stock is taken out */
/* old names from the previous system → today's service */
const SVC_OLD={'obdscannercheck':'OBD Scan','transmissionfluidcheck/replace':'ATF Drain & Refill','transmissionfluidrefill':'ATF Drain & Refill','transmissionfluiddrain&refill':'ATF Drain & Refill','transmissionfluid&filterreplace':'ATF & Filter Change','regularinspection':'Service Inspection','changesparkplugs6/8cylinderengine':'Spark Plugs – 6/8 Cyl','changesparkplugs4cylinderengine':'Spark Plugs – 4 Cyl','brakefluidflushmachine':'Brake Fluid Flush','throttlecleaningintakecleaner':'Throttle Cleaning','usedcarpresalesinspectionobdscanner':'Sales Inspection with OBD','usedcarpresalesinspection':'Sales Inspection','frontrotordiscturning':'Front Rotor Turning','rearrotordiscsturning':'Rear Rotor Turning','changecoolant':'Coolant Change','changefrontbrakepads':'Front Brake Pads','changerearbrakepads':'Rear Brake Pads','reardifferentialfluidcheck/replace':'Rear Differential Fluid Check','differentialfluidcheck/replace':'Differential Fluid Check','transfercasefluidcheck/replace':'Transfer Case Fluid Check','changeenginebelts':'Change Engine Belts','rodalignment':'Wheel Rod Alignment','stabilizerlinkrods':'Link Rod Replace','airfilter':'Air Filter Clean'};
const oldKey=x=>String(x||'').toLowerCase().replace(/\b(sedans?|suvs?|for|with|engine\s+oil)\b/g,m=>/engine/.test(m)?m:'').replace(/\bfor\b|\bwith\b/g,'').replace(/[^a-z0-9\/&]/g,'').replace(/\.$/,'');
function svcOfItem(i){if(i.ref){const s=byId('services',i.ref);if(s)return s;}
  const names=[i.d,i.ar,...String(i.d||'').split(' · ')].filter(Boolean);
  for(const n of names){const a=SVC_OLD[oldKey(n)];if(a){const s=DB.services.find(x=>x.name===a);if(s)return s;}}
  const ks=names.map(svcKey).filter(Boolean);if(!ks.length)return null;return DB.services.find(s=>!s.hidden&&ks.includes(svcKey(s.name)))||DB.services.find(s=>ks.includes(svcKey(s.name))||ks.includes(svcKey(s.ar)))||null;}
function repeatVisit(j,from){const v=vehOf(j);let n=0;(from.items||[]).forEach(i=>{
    if(i.k!=='part'){const sv=svcOfItem(i);if(sv){j.items.push(svcItem(sv,v));n++;return;}}
    if(i.k==='part'&&!i.custPart){const p=partOfItem(i);if(p){const L=p.unit==='L'||/\bL\b/.test(i.u||'')||p.cat==='Engine oil';j.items.push({k:'part',ref:p.id,d:p.name,num:p.num,q:+i.q||1,u:L?'L':'',p:+p.price,cost:+p.cost||0,by:S.user.name});n++;return;}}
    const c=Object.assign({},i);delete c.pend;c.by=S.user.name;c.oldp=1;j.items.push(c);n++;});   /* not in today's lists: kept with its old price, marked so it is checked */
  logJ(j,'Repeated visit #'+from.no);return n;}
function addItemSheet(j,opt){opt=opt||{};
  let q=opt.q||'',tab=opt.tab||'';const v=vehOf(j);const use=svcUse();const lv=lastVisit(j);let msel=null;/* long press = pick several, then add them together */
  const svRow=s=>`<button class="opt" data-sv="${s.id}"><div class="tx"><b>${scatIc(s.cat)} ${esc(s.name)}</b><span>${esc(s.cat)}${s.min?' · '+s.min+' min':''}${s.out&&s.out.who?' · at '+esc(s.out.who):''}${(s.parts||[]).length?' · + '+s.parts.length+' parts':''}</span></div><span class="v">${s.from?'<small>from</small>':''}${f3(svcPrice(s,v))}</span></button>`;
  const cjRow=c=>`<button class="opt" data-cj="${c.id}"><div class="tx"><b>${esc(c.name)}</b><span>${c.items.length} items</span></div><span class="v">${f3(c.items.reduce((a,i)=>a+i.q*i.p,0))}</span></button>`;
  const byUse=(a,b)=>(use[b.id]||0)-(use[a.id]||0);
  const draw=el=>{const sz=sizeOf(v);
    el.querySelector('#asz').innerHTML=DB.sizes.map((n,k)=>`<button data-sz="${k}" aria-pressed="${k===sz}">${esc(n)}</button>`).join('');
    const svAll=DB.services.filter(s=>!s.hidden);
    const gs=DB.scats.filter(g=>svAll.some(s=>s.cat===g.name));const pcs=DB.pcats.filter(c=>DB.parts.some(p=>p.cat===c));
    el.querySelector('#atabs').innerHTML=q?'':`<div class="atabs"><button data-tab="" aria-pressed="${!tab}">⭐ Most used</button>${gs.map(g=>`<button data-tab="s:${esc(g.name)}" aria-pressed="${tab==='s:'+g.name}">${g.ic} ${esc(g.name)}</button>`).join('')}${DB.canned.length?`<button data-tab="cj" aria-pressed="${tab==='cj'}">📋 Canned jobs</button>`:''}</div>
      ${pcs.length?`<div class="atabs pc"><span>Parts</span>${pcs.map(c=>`<button data-tab="p:${esc(c)}" aria-pressed="${tab==='p:'+c}">${esc(c)}</button>`).join('')}</div>`:''}`;
    let h='';
    if(q){const sv=svAll.filter(s=>qHit(q,s.name,s.ar,s.cat)).sort(byUse);const ps=DB.parts.filter(p=>qHit(q,p.name,p.num,p.cat,(p.codes||[]).join(' ')));const cj=DB.canned.filter(c=>qHit(q,c.name));
      /* 2.43.2: canned jobs come LAST in search (rarely used) — services and parts (oils) first */
      h=(sv.length?`<div class="lbl">Services</div>`+sv.slice(0,60).map(svRow).join(''):'')+(ps.length?`<div class="lbl">Parts</div>`+partOpts(v,ps.slice(0,80)):'')+(cj.length?`<div class="lbl">Canned jobs</div>`+cj.map(cjRow).join(''):'')+(!sv.length&&!ps.length&&!cj.length?`<p class="hint">Nothing found.</p>`+[["labour","as a service"],["part","as a part"]].map(([k,l])=>`<button class="opt" data-addx="${k}"><div class="tx"><b>＋ ${T_("Add")} “${esc(el.querySelector("#aq").value.trim())}” ${T_(l)}</b></div></button>`).join(""):'');}
    else if(tab==='cj')h=DB.canned.map(cjRow).join('');
    else if(tab.startsWith('s:')){const g=tab.slice(2);h=svAll.filter(s=>s.cat===g).sort(byUse).map(svRow).join('');}
    else if(tab.startsWith('p:')){const c=tab.slice(2);const ps=DB.parts.filter(p=>p.cat===c).sort((a,b)=>((+b.stock||0)>0)-((+a.stock||0)>0)||a.name.localeCompare(b.name));h=partOpts(v,ps);}
    else{const fit=sx('fits')&&v?DB.parts.filter(p=>fitsCar(p,v)).slice(0,6):[];
      if(v&&(lv||fit.length)){h+=`<div class="forcar"><div class="fh">🚗 For this car · ${esc(carName(v)||'')}</div>`;
        if(lv){const T=jobTotals(lv);h+=`<button class="rep" id="arep"><span class="ri">🔁</span><div><b>Repeat last visit</b><small>${fmtDs(lv.t)} · ${lv.items.length} items · ${esc(lv.items.slice(0,3).map(i=>i.d).join(', '))}${lv.items.length>3?'…':''}</small></div><em>${f3(T.total)}</em></button>`;}
        if(fit.length)h+=`<div class="lbl">Parts that fit this car</div>`+partOpts(v,fit);
        h+=`</div>`;}
      const top=svAll.slice().sort(byUse).slice(0,10);
      h+=`<div class="lbl">Services${Object.keys(use).length?' · most used first':''}</div>`+top.map(svRow).join('');
      if(!DB.parts.length)h+=`<p class="hint">No parts yet. Add them in Stock, or use “Something else”.</p>`;}
    el.querySelector('#alist').innerHTML=h;
    el.querySelectorAll('[data-addx]').forEach(b=>b.onclick=()=>{const d=el.querySelector('#aq').value.trim();j.items.push({k:b.dataset.addx,d,q:1,u:'',p:0,neu:1,by:S.user.name});editItemSheet(j,j.items.length-1,true);});
    el.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;draw(el);const a=el.querySelector('#alist');if(a)a.scrollIntoView({block:'nearest'});});
    const rp=el.querySelector('#arep');if(rp)rp.onclick=()=>{const n=repeatVisit(j,lv);save();closeSheet();render();toast('Added '+n+' items from the last visit. Check the prices.');};
    el.querySelectorAll('[data-sz]').forEach(b=>b.onclick=()=>{v.size=+b.dataset.sz;save();draw(el);});
    el.querySelectorAll('[data-sv]').forEach(b=>b.onclick=()=>{const s=byId('services',b.dataset.sv);if(!opt.manual&&rxOf(s)==='oil'&&!isEV(v)){oilPick(j,s);return;}if(!opt.manual&&smartOk(s)){smartSheet(j,s);return;}j.items.push(svcItem(s,v));const at=j.items.length-1;
      (s.parts||[]).forEach(x=>{const pt=byId('parts',x.ref);if(pt)j.items.push({k:'part',ref:pt.id,d:pt.name,num:pt.num,q:+x.q||1,u:pt.unit==='L'?'L':'',p:+pt.price,cost:+pt.cost||0});});
      logJ(j,'Added '+s.name);save();if(s.from){editItemSheet(j,at);return;}closeSheet();render();});
    el.querySelectorAll('[data-pt]').forEach(b=>b.onclick=()=>{const p=byId('parts',b.dataset.pt);const it={k:'part',ref:p.id,d:p.name,num:p.num,q:1,u:p.unit==='L'?'L':'',p:+p.price,cost:+p.cost||0};j.items.push(it);save();editItemSheet(j,j.items.length-1,true);});
    el.querySelectorAll('[data-cj]').forEach(b=>b.onclick=()=>{const c=DB.canned.find(x=>x.id===b.dataset.cj);c.items.forEach(i=>j.items.push(Object.assign({},i)));logJ(j,'Added '+c.name);save();closeSheet();render();});
    const key=b=>b.dataset.sv?'s:'+b.dataset.sv:b.dataset.pt?'p:'+b.dataset.pt:'c:'+b.dataset.cj;
    const rows=[...el.querySelectorAll('#alist [data-sv],#alist [data-pt],#alist [data-cj]')];
    rows.forEach(b=>longPress(b,()=>{if(msel)return;msel=new Set([key(b)]);draw(el);}));
    let mb=el.querySelector('#amsel');
    if(!msel){if(mb)mb.remove();return;}
    rows.forEach(b=>{b.classList.add('selm');b.classList.toggle('on',msel.has(key(b)));if(!b.querySelector('.ck'))b.insertAdjacentHTML('afterbegin','<i class="ck">✓</i>');
      b.onclick=()=>{const k=key(b);if(msel.has(k))msel.delete(k);else msel.add(k);b.classList.toggle('on');mbar();};});
    if(!mb){mb=document.createElement('div');mb.id='amsel';mb.className='amsel';el.querySelector('.pnl').appendChild(mb);}
    const priceOf=k=>{const [t,id]=[k[0],k.slice(2)];if(t==='s'){const sv=byId('services',id);return sv?svcPrice(sv,v)+(sv.parts||[]).reduce((a,x)=>{const pt=byId('parts',x.ref);return a+(pt?(+x.q||1)*(+pt.price||0):0);},0):0;}if(t==='p'){const p=byId('parts',id);return p?+p.price||0:0;}const c=DB.canned.find(x=>x.id===id);return c?c.items.reduce((a,i)=>a+i.q*i.p,0):0;};
    const mbar=()=>{const n=msel.size,tot=[...msel].reduce((a,k)=>a+priceOf(k),0);mb.innerHTML=`<button class="btn" id="amok" ${n?'':'disabled'}>＋ Add ${n} item${n===1?'':'s'} · ${f3(tot)}</button><button class="btn ghost sm" id="amx">✕ Cancel selecting</button>`;
      mb.querySelector('#amx').onclick=()=>{msel=null;draw(el);};
      mb.querySelector('#amok').onclick=()=>{let smart=null,rxs=null,n2=0;[...msel].forEach(k=>{const t=k[0],id=k.slice(2);
          if(t==='s'){const sv=byId('services',id);if(!sv)return;if(!opt.manual&&rxOf(sv)==='oil'&&!isEV(v)&&!rxs){rxs=sv;return;}if(!opt.manual&&smartOk(sv)&&!smart){smart=sv;return;}j.items.push(svcItem(sv,v));(sv.parts||[]).forEach(x=>{const pt=byId('parts',x.ref);if(pt)j.items.push({k:'part',ref:pt.id,d:pt.name,num:pt.num,q:+x.q||1,u:pt.unit==='L'?'L':'',p:+pt.price,cost:+pt.cost||0});});n2++;}
          else if(t==='p'){const p=byId('parts',id);if(!p)return;j.items.push({k:'part',ref:p.id,d:p.name,num:p.num,q:1,u:p.unit==='L'?'L':'',p:+p.price,cost:+p.cost||0});n2++;}
          else{const c=DB.canned.find(x=>x.id===id);if(c){c.items.forEach(i=>j.items.push(Object.assign({},i)));n2++;}}});
        const RR=null;
        logJ(j,'Added '+n2+' items');save();closeSheet();render();if(rxs){oilPick(j,rxs);if(n2)toast('Added '+n2+'. Now choose the oil');}else if(smart){smartSheet(j,smart);toast('Added '+n2+'. Now choose the oil for '+smart.name);}else toast('Added '+n2+' items');};};
    mbar();};
  openSheet(`<h3>Add to ${j.stage==='estimate'?'estimate':'job'} #${j.no}</h3>${opt.manual?`<div class="mbar">✋ Manual choice: pick the parts yourself</div>`:''}<div class="field-l">Car size</div><div class="chips" id="asz"></div><div class="srow"><input class="field" id="aq" placeholder="Search services and parts" autocomplete="off" autocorrect="off" spellcheck="false" value="${esc(q)}">${sx('scan')?'<button class="scanb" id="ascan">📷</button>':''}</div><button class="btn ghost sm" id="acust">✏️ Something else (type name and price)</button><div id="atabs"></div><p class="hint ahint">👆 Hold an item to pick several and add them together.</p><div id="alist"></div>`,el=>{
    el.querySelector('#aq').oninput=e=>{q=e.target.value;draw(el);};const asc=el.querySelector('#ascan');if(asc)asc.onclick=()=>scanSheet(c=>{const p=findByCode(c);if(!p){toast('No part with '+c);return;}j.items.push({k:'part',ref:p.id,d:p.name,num:p.num,q:1,u:p.unit==='L'?'L':'',p:+p.price,cost:+p.cost||0});save();editItemSheet(j,j.items.length-1,true);});
    /* 2.42.2: a typed item starts as Labour / service (parts are usually picked from the list): «Check for leak» and «معايرة زيت الجير» were saved as parts */
    el.querySelector('#acust').onclick=()=>{j.items.push({k:'labour',d:'',q:1,u:'',p:0,neu:1,by:S.user.name});editItemSheet(j,j.items.length-1,true);};
    draw(el);});
}
const isSuv=v=>/land cruiser|patrol|prado|fortuner|pajero|tahoe|yukon|suburban|lx|gx|range|x5|x7|gle|q7|explorer|expedition|sequoia|armada|4runner|fj|tundra|sierra|silverado|ram|f-150/i.test((v&&v.model)||'');
const isPickup=v=>/hilux|pickup|pick-up|navara|d-max|dmax|l200|triton|ranger|tacoma/i.test((v&&v.model)||'');
function sizeOf(v){const n=DB.sizes.length;if(v&&v.size!=null&&v.size<n)return v.size;const g=x=>{const i=DB.sizes.findIndex(s=>s.toLowerCase()===x);return i<0?null:i;};
  if(isPickup(v)&&g('pickup')!=null)return g('pickup');if(isSuv(v)&&g('suv')!=null)return g('suv');return g('sedan')!=null?g('sedan'):0;}
function svcPrice(s,v){const k=sizeOf(v);const p=s.p||[0];return +(p[k]!=null&&p[k]!==''?p[k]:p[p.length-1])||0;}
/* shown names: the engine in one short line; labour in Arabic when the app is in Arabic (English under it);
   the supplier of a part bought outside (it.vend) shows here for the staff only, never on the invoice */
function engShort(e){e=String(e||'').trim();if(!/\|/.test(e)||!/displacement|cylinders|fuel|configuration/i.test(e))return e;const seg=e.split('|').map(x=>x.trim());
  const code=seg.find(x=>!/:/.test(x))||'';const g=k=>{const x=seg.find(y=>new RegExp('^'+k,'i').test(y));return x?x.split(':').slice(1).join(':').trim():'';};
  const d=g('displacement'),cy=g('cylinders'),cf=g('configuration'),fu=g('fuel');const lay=/v/i.test(cf)?'V':/inline|straight|l-?shaped/i.test(cf)?'L':/flat|boxer/i.test(cf)?'H':'';
  const fuel=/gasoline|petrol/i.test(fu)?T_('Petrol'):/diesel/i.test(fu)?T_('Diesel'):/hybrid/i.test(fu)?T_('Hybrid'):/electric/i.test(fu)?T_('Electric'):fu;
  return [code,[d,cy?(lay||'')+cy:''].filter(Boolean).join(' '),fuel].filter(Boolean).join(' · ');}
function itemName(it){if(it.k!=='part'&&typeof I18N!=='undefined'&&I18N.lang==='ar'){const ar=it.ar||((svcOfItem(it)||{}).ar)||'';if(ar&&ar!==it.d)return {main:ar,sub:it.d};}return {main:it.d,sub:''};}
function editItemSheet(j,i,isNew,priceNow){
  const it=j.items[i];if(!it)return;const before=jobItemsSnap(j),was={q:+it.q,p:+it.p,pend:!!it.pend};
  openSheet(`<h3>${isNew&&!it.ref?'New item':'Item'}</h3>
   <input class="field" id="ed" placeholder="Name" value="${esc(it.d)}">
   ${isNew&&!it.ref?`<div class="field-l">${T_('What is it?')}</div>`:''}<div class="chips"><button data-k="labour" aria-pressed="${it.k!=='part'}">🔧 ${T_('Labour / service')}</button><button data-k="part" aria-pressed="${it.k==='part'}">⚙️ ${T_('Part')}</button></div>
   <div class="in2"><label class="field-l">Qty${it.u?' ('+esc(it.u)+')':''}<input class="field" id="eq" inputmode="decimal" value="${+it.q}"></label><label class="field-l">Price each${it.from?' (starts from '+f3(it.p)+')':''}<input class="field" id="ep" inputmode="decimal" value="${it.pend&&!(+it.p)?'':f3(it.p)}" ${it.lockP&&!can.discount()?'disabled':''}></label></div>
   ${showCost()&&it.k==='part'?`<label class="field-l" id="ecw" ${it.outside?'hidden':''}>Cost each (owner only)<input class="field" id="ec" inputmode="decimal" value="${it.cost?f3(it.cost):''}"></label>`:''}
   ${!it.ref?`<label class="chk"><input type="checkbox" id="eo" ${it.outside?'checked':''}> ${T_('From outside (bought or done outside)')}</label><label class="field-l" id="eocw" ${it.outside?'':'hidden'}>${T_('We paid (each)')} <small>${T_('same as the price = no profit')}</small><input class="field" id="eoc" inputmode="decimal" value="${it.outside&&+it.cost>0?f3(it.cost):''}" placeholder="${T_('same as the price')}"></label>`:''}
   <label class="chk"><input type="checkbox" id="epd" ${it.pend&&!priceNow?'checked':''}> Ask the owner for the price</label>
   <button class="btn" id="eok">Save</button><button class="btn ghost jb-del" id="edel">Remove</button>`,el=>{
    {const eo=el.querySelector('#eo'),w=el.querySelector('#eocw');if(eo&&w)eo.onchange=()=>{w.hidden=!eo.checked;{const cw=el.querySelector('#ecw');if(cw)cw.hidden=eo.checked;}if(eo.checked)setTimeout(()=>el.querySelector('#eoc').focus(),50);};}
    let k=it.k;el.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{k=b.dataset.k;el.querySelectorAll('[data-k]').forEach(x=>x.setAttribute('aria-pressed',x===b));});
    el.querySelector('#eok').onclick=()=>{const d=$('#ed').value.trim();if(!d){toast('Type a name');return;}{const qv=$('#eq').value.trim(),pv=$('#ep')?$('#ep').value.trim():'';if(qv&&!(num(qv)>0)){toast(T_('Type the quantity'));return;}if(!$('#epd').checked&&pv&&(num(pv)<0||!/\d/.test(pv)||/[a-z\u0621-\u064a]/i.test(pv))){toast(T_('Type the price'));return;}}it.d=d;it.k=k;it.q=num($('#eq').value)||1;it.pend=$('#epd').checked;it.p=it.pend?0:num($('#ep').value);const ec=$('#ec'),eo0=$('#eo');if(ec&&!(eo0&&eo0.checked)){const nc=num(ec.value);if(Math.abs(nc-(+it.cost||0))>0.0005)it.costSet=1;it.cost=nc;}const eo=$('#eo');if(eo){it.outside=eo.checked;if(it.outside){const oc=$('#eoc').value.trim();it.cost=oc!==''&&num(oc)>=0?num(oc):(+it.p||0);it.costSet=1;}}
      if(!can.discount()&&it.ref){const base=it.k==='part'?(byId('parts',it.ref)||{}).price:null;if(base!=null&&it.p<+base-0.0005){it.p=+base;toast('Workers cannot lower prices');}}
      if(!j.items.includes(it))j.items.push(it);/* the line was removed on another device while typing here: what was typed is kept */
      delete it.oldp;const neu=it.neu;logJ(j,(neu?'Added ':'Changed ')+d+(it.pend?' (price pending)':' '+f3(it.q*it.p))+(!neu&&(was.q!==+it.q||was.p!==+it.p||was.pend!==!!it.pend)?' (was '+was.q+' × '+(was.pend?'?':f3(was.p))+')':''));delete it.neu;save();closeSheet();render();if(!neu)jobUndo(j,before,d);};
    el.querySelector('#edel').onclick=()=>{{const x=j.items.indexOf(it);if(x>=0)j.items.splice(x,1);}logJ(j,'Removed '+(it.d||'item'));save();closeSheet();render();if(!it.neu)jobUndo(j,before,it.d);};
    el.querySelector('[data-close]').onclick=()=>{if(it.neu){const x=j.items.indexOf(it);if(x>=0)j.items.splice(x,1);}closeSheet();render();};});
}
/* inspection */
function inspSheet(j){const I=j.insp;
  openSheet(`<h3>${esc(I.name)}</h3><p class="hint">Green = good · Yellow = soon · Red = now</p><div class="insp">${I.items.map((x,i)=>`<div class="ir"><span>${esc(x)}</span><div>${['ok','warn','bad'].map(s=>`<button data-ir="${i}:${s}" class="s-${s}${I.r[i]===s?' on':''}"></button>`).join('')}</div></div>`).join('')}</div>
   <button class="btn" id="iok">Done</button>`,el=>{el.querySelectorAll('[data-ir]').forEach(b=>b.onclick=()=>{const [i,s]=b.dataset.ir.split(':');I.r[i]=I.r[i]===s?undefined:s;if(!I.r[i])delete I.r[i];save();el.querySelectorAll(`[data-ir^="${i}:"]`).forEach(x=>x.classList.toggle('on',x.dataset.ir===i+':'+I.r[i]));});
    el.querySelector('#iok').onclick=()=>{const red=Object.entries(I.r).filter(([,s])=>s==='bad').map(([i])=>I.items[i]);if(red.length)logJ(j,'Inspection: red '+red.join(', '));save();closeSheet();render();};});}
/* invoice */
function makeInvoice(j){
  const T=jobTotals(j);if(!(j.items||[]).length){toast('Add services or parts first');return;}
  if((j.items||[]).some(i=>i.pend)){toast('Some items have no price yet');return;}
  if(nameGate(j,()=>makeInvoice(j)))return;
  confirmSheet(`Make invoice for ${f3(T.total)} ${DB.ws.currency}?<br><small class="hint">Parts from stock will be taken out of the stock.</small>`,'Make invoice',()=>{issueInvoice(j);save();go('inv',{id:j.id});});
}
function issueInvoice(j){if(isInvoiced(j))return;/* already closed (maybe on another device): never a second number or the stock out twice */const T=jobTotals(j);
    delete j.returned;const re=j.invEdit;j.inv={no:re?re.no:DB.ws.nextInv++,t:re&&re.t?re.t:now(),by:S.user.name,dev:(typeof syncDev==='function'?syncDev():'')};if(re){j.inv.edited=(+re.edited||0)+1;delete j.invEdit;}audit('invoice','Invoice #'+j.inv.no+' · '+f3(T.total)+' · '+carName(vehOf(j)));(j.items||[]).forEach(it=>{if(it.k==='part'&&!it.custPart&&!it.outside){if(!it.ref){const p0=partOfItem(it);if(p0)it.ref=p0.id;}const p=it.ref&&byId('parts',it.ref);if(p){/* 2.43.4: a stock part takes the part's cost NOW (the average after the latest receipts), unless the cost was typed by hand on this line; a re-issued edited invoice keeps its costs */if(!re&&!it.costSet&&+p.cost>0)it.cost=+p.cost;mv(p,-(+it.q||0),'Invoice #'+j.inv.no,j.id);}}});
    /* 2.43.4: a stock part with no cost shows as all profit — note it on the job and tell the owner */{const z=(j.items||[]).filter(it=>(it.k==='part'||it.outside)&&!it.custPart&&!(+it.cost>0)&&(+it.p||0)>0);if(z.length){logJ(j,'No cost: '+z.map(it=>it.d).join(', '));audit('price','Invoice #'+j.inv.no+' · part without cost: '+z.map(it=>it.d).join(', '));if(S.user&&S.user.role==='owner')setTimeout(()=>toast(T_('Part without cost — its profit will look too high')+': '+z[0].d),400);}}
    if(j.stage==='new'||j.stage==='work')j.stage='ready';if(j.stage==='done'){try{makeReminders(j);}catch(e){}}logJ(j,'Invoice #'+j.inv.no);}
/* paid in full, or left as a debt: the car has left, so the job is done and its reminders are made (no extra "Delivered" tap) */
function closeJob(j){if(j.stage==='done')return;j.stage='done';logJ(j,STAGE.done[0]);try{makeReminders(j);}catch(e){}}
SCREENS.inv=m=>{
  const j=byId('jobs',S.p.id);if(!j||!j.inv){go('work');return;}const T=jobTotals(j),c=custOf(j);
  m.innerHTML=head('Invoice <bdi dir="ltr">#'+j.inv.no+'</bdi>',j.returned?'<span class="tag t-bad">Returned</span>':T.wo&&T.due<=0.0005?'<span class="tag t-warn">'+T_('Written off')+'</span>':T.due<=0.0005?'<span class="tag t-ok">Paid</span>':`<span class="tag t-warn">Due ${f3(T.due)}</span>`)+`
  <div class="inv-pv">${invoiceHtml(j)}</div>
  ${!j.returned&&T.due>0.0005&&(can.invoice()||can.money())?`${sec('Take payment',`due ${f3(T.due)}`)}<div class="chips big">${DB.ws.pay.map(p=>`<button data-pay="${esc(p)}">${esc(p)}</button>`).join('')}</div>`:''}
  ${(j.pays||[]).length?sec('Payments')+`<div class="jb-list">${j.pays.map((p,i)=>`<div class="jb-r" data-pyi="${i}"><div>${esc(T_(p.m))}<small>${fmtD(p.t)} ${hm(p.t)} · ${esc(p.by)}</small></div><b>${f3(p.amt)}</b></div>`).join('')}</div>${S.user&&S.user.role==='owner'?`<p class="hint">${T_('Wrong payment? Press and hold it to cancel.')}</p>`:''}`:''}
  ${DB.ws.stamp&&invS().stamp&&invS().t!=='classic'?`<label class="chk inv-stp"><input type="checkbox" id="istp" ${j.nost?'':'checked'}> 🔵 ${T_('Stamp on this invoice')}</label>`:''}
  <div class="two"><button class="btn wa" id="iwa">📄 WhatsApp PDF</button><button class="btn ghost" id="ipr">🖨 Print</button></div>
  <button class="btn ghost" data-go="job:${j.id}">Back to the job</button>
  ${(can.invoice()||can.del())&&!j.returned?`<button class="btn ghost jb-del" id="iret">Return / cancel invoice</button>`:''}`;
  $$('[data-pay]').forEach(b=>b.onclick=()=>{const mth=b.dataset.pay;if(isCreditM(mth)){j.credit=now();logJ(j,'On credit (to pay later) · due '+f3(T.due));audit('pay','On credit · invoice #'+j.inv.no+' · '+f3(T.due));closeJob(j);save();toast(T_('Kept as a debt on the customer'));render();return;}jobPaySheet(j,mth);});
  $('#iwa').onclick=()=>sendInvoicePdf(j);
  $('#ipr').onclick=()=>printHtml(invPrintDoc(j,12),210,297,'Invoice '+j.inv.no);
  const stp=$('#istp');if(stp)stp.onchange=()=>{if(stp.checked)delete j.nost;else j.nost=1;logJ(j,stp.checked?'Stamp on':'Stamp off');save();render();};
  const rt=$('#iret');if(rt)rt.onclick=()=>confirmSheet('Return invoice #'+j.inv.no+'? Parts go back to stock.','Return',()=>{(j.items||[]).forEach(it=>{if(it.k==='part'&&it.ref&&!it.custPart){const p=byId('parts',it.ref);if(p)mv(p,+it.q||0,'Return of invoice #'+j.inv.no,j.id);}});j.returned=now();audit('return','Invoice #'+j.inv.no+' returned');j.inv.void=true;const byM={};(j.pays||[]).forEach(p=>{if(!isCreditM(p.m))byM[p.m]=(byM[p.m]||0)+(+p.amt||0);});const back=Object.values(byM).reduce((a,x)=>a+Math.max(0,x),0);if(back>0.0005){Object.entries(byM).forEach(([m,a])=>{if(a>0.0005)j.pays.push({m,amt:-r3(a),t:now(),by:S.user.name,refund:1});});logJ(j,'Refund '+f3(back));}DB.reminders=DB.reminders.filter(r=>r.job!==j.id);j.stage='done';logJ(j,'Invoice returned');save();render();});
};
function invoiceHtml(j,print){const v=vehOf(j),c=custOf(j),T=jobTotals(j);let n=0;
  const tr=k=>(j.items||[]).filter(i=>(k==='part'?i.k==='part':i.k!=='part')&&!i.pend).map(i=>{n++;return `<tr><td class="n">${n}</td><td>${esc(i.d)}${i.num?`<small>${esc(i.num)}</small>`:''}${i.ar?`<div class="ar" style="font-size:2.7mm;color:#444">${esc(i.ar)}</div>`:''}${i.war?`<div style="font-size:2.4mm;color:#555">Warranty: ${esc(i.war)}</div>`:''}${i.note?`<div style="font-size:2.4mm;color:#555">${esc(i.note)}</div>`:''}${i.custPart?`<div style="font-size:2.4mm;color:#555">Customer's own part</div>`:''}</td><td class="q">${+i.q}${i.u?' '+esc(i.u):''}</td><td class="u">${f3(i.p)}</td><td class="a">${f3(i.q*i.p)}</td></tr>`;}).join('');
  const pa=tr('part'),la=tr('labour');
  return `<div class="inv"><div class="inv-hd">${DB.ws.logo?`<img src="${DB.ws.logo}" alt="">`:`<b style="font-size:6mm">${esc(DB.ws.name)}</b>`}<div class="inv-ws"><b>${esc(DB.ws.name)}</b><span>${[DB.ws.addr,DB.ws.phone,DB.ws.cr?'CR '+DB.ws.cr:''].filter(Boolean).map(esc).join(' · ')}</span></div></div>
  <div class="inv-ttl"><b>INVOICE <span class="ar">فاتورة</span></b><span>#${j.inv.no} · ${fmtD(j.inv.t)}</span></div>
  <div class="inv-meta"><div><small>Customer</small>${esc(c.name||'—')}</div><div><small>Phone</small>${esc(c.phone||'—')}</div><div><small>Car</small>${esc(carName(v)||'—')}</div><div><small>Plate</small>${esc(v.plate||'—')}</div><div><small>Km</small>${j.km?kmU(j.km,v):'—'}</div><div><small>VIN</small><span class="mono">${esc(v.vin||'—')}</span></div></div>
  <table class="inv-t"><thead><tr><th>#</th><th>Description</th><th class="q">Qty</th><th class="u">Unit</th><th class="a">${DB.ws.currency}</th></tr></thead><tbody>${pa?`<tr class="grp"><td colspan="5">Parts · <span class="ar0">قطع</span></td></tr>${pa}`:''}${la?`<tr class="grp"><td colspan="5">Labour · <span class="ar0">أجرة</span></td></tr>${la}`:''}</tbody></table>
  <div class="inv-sum">${T.parts&&T.labour?`<div><span>Parts</span><span>${f3(T.parts)}</span></div><div><span>Labour</span><span>${f3(T.labour)}</span></div>`:''}${T.disc?`<div><span>${j.discOn==='labour'?'Discount on labour · خصم على الأجور':'Discount · خصم'}</span><span>−${f3(T.disc)}</span></div>`:''}<div class="tot"><span>Total <span class="ar">المجموع</span></span><span>${f3(T.total)} ${DB.ws.currency}</span></div>${T.paid?`<div><span>Paid</span><span>${f3(T.paid)}</span></div><div><span>Due</span><span>${f3(T.due)}</span></div>`:''}${T.wo?`<div><span>Written off · مشطوب</span><span>${f3(T.wo)}</span></div>`:''}</div>
  ${j.returned?'<div class="inv-paid">RETURNED · مرتجع</div>':T.wo&&T.due<=0.0005?'<div class="inv-paid">WRITTEN OFF · مشطوب</div>':T.due<=0.0005&&T.total>0?`<div class="inv-paid">PAID · مدفوع</div>`:''}
  <div class="inv-ft">${esc(DB.ws.warranty||'Thank you · شكراً لزيارتكم')}</div></div>`;}
/* doc can be a Promise (the invoice is measured first): a phone browser opens its tab right away, on the tap */
function printHtml(doc,w,h,name){const P=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.FswPrint;
  if(doc&&typeof doc.then==='function'){toast(T_('Preparing to print…'));let pw=null;if(!P&&matchMedia('(pointer:coarse)').matches){try{pw=window.open('','_blank');}catch(e){}}
    doc.then(d=>{if(pw){pw.document.open();pw.document.write(d.replace('</body>','<script>setTimeout(function(){print()},500)<\/script></body>'));pw.document.close();return;}printHtml(d,w,h,name);}).catch(e=>{if(pw)pw.close();toast('Could not print: '+(e&&e.message||e));});return;}
  if(P){P.printHtml({html:doc,widthMm:w,heightMm:h,name}).catch(e=>toast('Could not print: '+(e&&e.message||e)));return;}
  /* phone and tablet browsers do not print from a hidden frame: open the page in its own tab and print it there */
  if(matchMedia('(pointer:coarse)').matches){try{const w=window.open('','_blank');if(w){w.document.open();w.document.write(doc.replace('</body>','<script>setTimeout(function(){print()},500)<\/script></body>'));w.document.close();return;}}catch(e){}}
  const f=document.createElement('iframe');f.style.cssText='position:fixed;width:0;height:0;border:0';document.body.appendChild(f);f.contentDocument.open();f.contentDocument.write(doc);f.contentDocument.close();setTimeout(()=>{try{f.contentWindow.print();}catch(e){}setTimeout(()=>f.remove(),1000);},300);}
/* reminders */
function makeReminders(j){const v=vehOf(j);(j.items||[]).forEach(it=>{const s=it.ref&&byId('services',it.ref);const tag=it.tag||(s&&s.tag)||'';
  if(tag==='oil'||tag==='gear'){const mo=tag==='gear'?36:(+DB.ws.remMonths||6),km=tag==='gear'?70000:(oilKm(j)||+it.nextKm||+DB.ws.remKm||7000);const d=new Date(j.inv?j.inv.t:now());d.setMonth(d.getMonth()+mo);
    DB.reminders=DB.reminders.filter(r=>!(r.veh===v.id&&r.kind===tag));DB.reminders.push({id:uid('r'),veh:v.id,cust:j.cust,kind:tag,due:d.getTime(),dueKm:j.km?j.km+intU(km,v):0,job:j.id,sent:0});}});}
function remindersDue(){const t=now(),D=864e5;return DB.reminders.filter(r=>!r.sent&&r.due<=t+7*D&&r.due>=t-31*D);}
/* sticker */
function stickerSheet(j){const v=vehOf(j);const has=k=>(j.items||[]).some(i=>(i.tag||'')===k);let kind=has('gear')&&!has('oil')?'gear':'oil';
  let step=kind==='gear'?70000:(oilKm(j)||((j.items||[]).find(i=>i.nextKm)||{}).nextKm||(+DB.ws.remKm||7000));
  const draw=el=>{const d=new Date();d.setMonth(d.getMonth()+(kind==='gear'?36:(+DB.ws.remMonths||6)));el.querySelector('#spv').innerHTML=stickerHtml(kind,j.km,j.km?j.km+step:0,d.getTime());
    el.querySelector('#sst').innerHTML=(kind==='gear'?[40000,50000,60000,70000,80000]:[5000,7000,10000]).map(x=>`<button data-s="${x}" aria-pressed="${step===x}">+${x>=40000?x/1000+'k':kmf(x)} km</button>`).join('');
    el.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{step=+b.dataset.s;draw(el);});el.querySelectorAll('[data-kind]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.kind===kind));};
  openSheet(`<h3>Service sticker</h3><div class="chips"><button data-kind="oil">Engine oil</button><button data-kind="gear">Gearbox oil</button></div><div class="stk-pv" id="spv"></div><div class="chips" id="sst"></div>${j.km?'':`<p class="hint">Add the km on the job to print the next km.</p>`}<button class="btn" id="sgo">🖨 Print sticker</button><p class="hint">In the print screen pick paper 2.4" x 39" (62 mm roll).</p>`,el=>{
    el.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{kind=b.dataset.kind;step=kind==='gear'?70000:(+DB.ws.remKm||7000);draw(el);});draw(el);
    el.querySelector('#sgo').onclick=()=>{const d=new Date();d.setMonth(d.getMonth()+(kind==='gear'?36:(+DB.ws.remMonths||6)));printHtml('<!doctype html><html><head><meta charset="utf-8"><style>@page{margin:0}html,body{margin:0;background:#fff}'+STK_CSS+'</style></head><body>'+stickerHtml(kind,j.km,j.km?j.km+step:0,d.getTime())+'</body></html>',62,990,'Sticker');logJ(j,'Sticker printed');save();};});}
function stickerHtml(kind,km,nk,next){const G=kind==='gear';return `<div class="wstk"><div class="wh">${DB.ws.logo?`<img src="${DB.ws.logo}" alt="">`:''}<b>${esc(DB.ws.name)}</b></div><div class="wbar">${G?'GEARBOX OIL · زيت ناقل الحركة':'NEXT SERVICE · الصيانة القادمة'}</div><div class="wtwo"><div><small>DATE · التاريخ</small><b>${fmtD(next)}</b></div><em>أو</em><div><small>KM · الكيلومتر</small><b>${nk?kmf(nk):'—'}</b></div></div><div class="wft"><span>${fmtD(now())}${km?' · '+kmf(km)+' km':''}</span><span>${esc(DB.ws.phone||'')}</span></div></div>`;}

const rxToast=R=>T_(R.mode==='maker'?'Maker recommendation added':'Usual oil change added')+': '+[R.filter&&R.filter.num||R.filter&&R.filter.name,R.oil&&(R.qty+' L '+R.visc)].filter(Boolean).join(' + ');
function rxDone(j,R){undoBar(rxToast(R),()=>{rxCancel(j);save();render();});}
/* a job opened without a name (walk-in): add the customer later, right from the job card */
(function(){const J=SCREENS.job;SCREENS.job=m=>{J(m);const j=byId('jobs',S.p&&S.p.id);if(!j)return;const c=custOf(j);if(!c||!isWalk(c))return;const card=m.querySelector('.card');if(!card)return;
  const b=document.createElement('button');b.className='btn ghost sm jaddc';b.innerHTML='👤 '+T_('Add the customer name');card.after(b);b.onclick=()=>jobCustSheet(j);};})();
function jobCustSheet(j){const v=vehOf(j),old=custOf(j);
  openSheet(`<h3>👤 ${T_('Add the customer name')}</h3><input class="field" id="jcp" inputmode="tel" placeholder="${T_('Phone')}"><input class="field" id="jcn" placeholder="${T_('Name')}"><div id="jcs"></div><button class="btn" id="jcok">${T_('Save')}</button>`,el=>{
    const P=el.querySelector('#jcp'),N=el.querySelector('#jcn'),box=el.querySelector('#jcs');let pick=null;
    const use=c=>{if(v&&(!v.cust||v.cust===old.id))v.cust=c.id;j.cust=c.id;logJ(j,'Customer set: '+(c.name||c.phone));save();closeSheet();render();toast(T_('Saved'));};
    const sug=()=>{const f=custSug(P.value,N.value);
      box.innerHTML=f.length?`<div class="sug"><div class="sh">🔎 ${T_('Already in the app · tap to use')}</div>${f.map(c=>`<button class="row" data-jc="${c.id}"><div><b>${esc(c.name)}</b><span>${esc(c.phone||'')}</span></div><span class="v">›</span></button>`).join('')}</div>`:'';
      box.querySelectorAll('[data-jc]').forEach(x=>x.onclick=()=>use(byId('customers',x.dataset.jc)));};P.oninput=sug;N.oninput=sug;
    el.querySelector('#jcok').onclick=()=>{const ph=P.value.replace(/[^\d+]/g,''),nm=N.value.trim();if(!nm&&!ph){toast(T_('Type a phone or name'));return;}
      const ex=custByPhone(ph);if(ex&&!isWalk(ex)&&(!nm||lc(ex.name).trim()===lc(nm)))return use(ex);
      const c={id:uid('c'),name:nm||'Walk-in',phone:ph,t:now()};DB.customers.push(c);use(c);};
    setTimeout(()=>P.focus(),80);});}

/* Back from a job card opened just now (by mistake?): ask once — keep it, or delete it. A job with an invoice or a payment is always kept. */
function freshJobAsk(){const j=byId('jobs',S.freshJ);if(!j||isInvoiced(j)||(j.pays||[]).length||(j.stage!=='new'&&j.stage!=='estimate')){S.freshJ=null;return false;}
  const est=j.stage==='estimate',n=(j.items||[]).length;
  openSheet(`<h3>${T_(est?'Keep this estimate?':'Keep this job card?')} #${j.no}</h3><p class="hint">${n?n+' '+T_('items')+' · ':''}${T_('You opened it just now. If it was a mistake, delete it.')}</p>
   <div class="two"><button class="btn" id="fjkeep">💾 ${T_('Keep it')}</button><button class="btn ghost" id="fjdel" style="color:var(--bad)">🗑 ${T_('Delete it')}</button></div>`,el=>{
    S.sheetBack=()=>{S.freshJ=null;closeSheet();back();return true;};   /* Back again on the question: keep it and leave */
    el.querySelector('#fjkeep').onclick=()=>{S.freshJ=null;closeSheet();back();};
    el.querySelector('#fjdel').onclick=()=>{S.freshJ=null;DB.jobs=DB.jobs.filter(x=>x!==j);DB.reminders=(DB.reminders||[]).filter(r=>r.job!==j.id);
      if(+j.no===(+DB.ws.nextJob||0)-1)DB.ws.nextJob=+j.no;
      if(S.freshKm&&S.freshKm.veh===j.veh){const v=byId('vehicles',j.veh);if(v)v.km=S.freshKm.km;}S.freshKm=null;   /* the number is free again when it was the last one */
      audit('delete',(est?'Estimate':'Job')+' #'+j.no+' deleted right after opening');save();closeSheet();
      /* start clean: the counter forgets that car, so a new job begins from an empty search */
      S.ctr={q:'',vid:null,km:''};(S.hist||[]).forEach(h=>{if(h.r==='counter')h.p={};});back();toast(T_('Deleted'));};});
  return true;}

/* 8 Dec 2026 (Sulaiman): a job with a service can't be invoiced while the customer is still «Walk-in» / no name — the name is asked right there,
   while the customer is still at the counter (8 of 10 walk-in invoices since 14 Nov had a service). Parts-only sales and re-issued invoices are not asked.
   A phone that belongs to a customer we already know offers to put the car under that customer. */
function nameGate(j,go2){if(j.invEdit||j.inv||S._ckOk===j.id)return false;if(!(j.items||[]).some(i=>i.k==='labour'))return false;let c=byId('customers',j.cust);if(c&&!isWalk(c))return false;
  const v=vehOf(j);openSheet(`<h3>👤 ${T_('Customer name')}</h3><p class="hint">${T_('Write the customer’s name before the invoice, so the service reminder reaches him and you know him next time.')}</p>
   <input class="field" id="ngn" placeholder="${T_('Name')}" autocomplete="off"><input class="field" id="ngp" inputmode="tel" placeholder="${T_('Phone')}" value="${esc((c&&c.phone)||'')}" dir="ltr"><div id="ngm"></div>
   <button class="btn" id="ngok" disabled>✓ ${T_('Save and continue')}</button><button class="btn ghost" id="ngwalk">${T_('Continue as walk-in')}</button>`,el=>{const n=el.querySelector('#ngn'),ph=el.querySelector('#ngp'),ok=el.querySelector('#ngok'),mb=el.querySelector('#ngm');
   const chk=()=>{ok.disabled=n.value.trim().length<2;const f=custSug(ph.value,n.value).filter(x=>x.id!==(c&&c.id));mb.innerHTML=f.length?`<div class="sug"><div class="sh">🔎 ${T_('Already in the app · tap to use')}</div>${f.map(x=>`<button class="row" data-ngk="${x.id}"><div><b>${esc(x.name)}</b><span>${esc(x.phone||'')}</span></div><span class="v">›</span></button>`).join('')}</div>`:'';
     mb.querySelectorAll('[data-ngk]').forEach(b=>b.onclick=()=>{const kc=byId('customers',b.dataset.ngk);if(v)v.cust=kc.id;j.cust=kc.id;logJ(j,'Customer → '+kc.name);save();closeSheet();render();go2();});};
   n.oninput=chk;ph.oninput=chk;chk();setTimeout(()=>n.focus(),80);
   /* 2.45.1 (22 Dec 2026): a walk-in can be closed without a name; a reminder says the oil reminder reaches nobody */
   el.querySelector('#ngwalk').onclick=()=>{closeSheet();confirmSheet(T_('Continue without the customer’s name?')+'<br><small>'+T_('The oil reminder will not reach this customer.')+'</small>',T_('Continue as walk-in'),()=>{logJ(j,'Closed as walk-in (no name)');S._ckOk=j.id;go2();});};
   ok.onclick=()=>{const nm=n.value.trim();if(nm.length<2)return;if(!c){c={id:uid('c'),t:now()};DB.customers.push(c);j.cust=c.id;if(v)v.cust=c.id;}c.name=nm;const p2=ph.value.trim();if(p2)c.phone=p2;logJ(j,'Customer name · '+nm);save();closeSheet();render();go2();};});
  return true;}

/* 9 Dec 2026 (Sulaiman: «لما ابحث بالاسم ما يطلع»): customers already in the app, matched by phone digits or by name (every word typed),
   most recent visit first — used by the «Add the customer name» sheet and the name check before the invoice */
function custSug(ph,nm){const k=phoneKey(ph||'');const w=lc(nm||'').trim().split(/\s+/).filter(x=>x.length>=2);if(k.length<4&&!w.length)return [];
  const last={};DB.jobs.forEach(j=>{if(j.cust&&(!last[j.cust]||last[j.cust]<j.t))last[j.cust]=j.t;});
  return DB.customers.filter(c=>!isWalk(c)&&((k.length>=4&&phoneKey(c.phone).includes(k))||(w.length&&w.every(x=>lc(c.name).includes(x))))).sort((a,b)=>(last[b.id]||0)-(last[a.id]||0)).slice(0,5);}
