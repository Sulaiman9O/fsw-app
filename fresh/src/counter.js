/* ---------- COUNTER: the car in front of you is the centre.
   Type the plate (or phone, or name) → the car's card: last visit, what it usually needs, today's price →
   one tap opens the job with it → "Invoice & pay" at the bottom takes the money and closes the job. ---------- */
function newJobFor(v,km){const j={id:uid('j'),no:DB.ws.nextJob++,dev:(typeof syncDev==='function'?syncDev():''),cust:v.cust,veh:v.id,km:num(km)||0,stage:'new',items:[],disc:0,t:now(),by:S.user.name,log:[[now(),'Job opened · '+S.user.name]],pays:[]};
  S.freshKm={veh:v.id,km:v.km};
  /* a typo like one 0 too many: ask before it goes on the car for good */
  const kn=num(km),last=+v.km||0;let carKm=kn>last;if(carKm&&last&&(kn>last*3||kn-last>150000)&&!confirm(T_('That is much more than the last km')+' ('+kmf(last)+'). '+T_('Save anyway?')))carKm=false;
  if(carKm)v.km=kn;else if(kn>last)j.km=kn;DB.jobs.push(j);S.freshJ=j.id;return j;}
const openJobOf=v=>DB.jobs.filter(j=>j.veh===v.id&&!isInvoiced(j)&&j.stage!=='done'&&j.stage!=='estimate').sort((a,b)=>b.t-a.t)[0]||null;
/* 26 Dec 2026 (Subaru #1279/#1280): «Same as last visit» and «Oil change» opened a second card while the first was still open, with no question;
   the spare card was closed the next day as if the car had not paid. Every way to open a card now asks, like «New car in». */
function openJobAsk(v,goNew){const o=v&&openJobOf(v);if(!o){goNew();return;}
  openSheet(`<h3>${T_('This car already has an open job card')}</h3><p class="hint"><bdi dir="ltr">#${o.no}</bdi> · ${(o.items||[]).length} ${T_('items')} · ${f3(jobTotals(o).total)} · ${fmtD(o.t)}</p>
   <button class="btn" id="ojo">🔧 ${T_('Open job')} <bdi dir="ltr">#${o.no}</bdi></button><button class="btn ghost" id="ojn">＋ ${T_('Open a new job card anyway')}</button>`,el=>{
   el.querySelector('#ojo').onclick=()=>{closeSheet();go('job',{id:o.id});};el.querySelector('#ojn').onclick=()=>{closeSheet();goNew();};});}
/* a price preview without touching the real jobs */
function ctrPreview(v,fill){const t={id:'_ctr',veh:v.id,cust:v.cust,items:[],log:[],pays:[],disc:0};try{fill(t);}catch(e){return null;}return (t.items||[]).length?t:null;}
function ctrFind(q){const n=lc(q).replace(/\s/g,'');if(n.length<2)return [];const dig=/^[\s+\d()-]+$/.test(q)?phoneKey(q):q.replace(/\D/g,'');/* +968 9… or 00968… finds 9… */
  const cs=new Set(DB.customers.filter(c=>lc(c.name).includes(lc(q).trim())||(dig.length>=4&&phoneKey(c.phone).includes(dig))).map(c=>c.id));
  const last={};DB.jobs.forEach(j=>{if(!last[j.veh]||last[j.veh]<j.t)last[j.veh]=j.t;});
  const dupGone=v=>realCar(v)!==v;   /* the empty duplicate is not listed beside the real car */
  return DB.vehicles.filter(v=>!dupGone(v)).filter(v=>lc(v.plate).replace(/\s/g,'').includes(n)||lc(v.vin).includes(n)||cs.has(v.cust)||lc(carName(v)).replace(/\s/g,'').includes(n)).sort((a,b)=>(last[b.id]||0)-(last[a.id]||0)).slice(0,12).map(v=>({v,last:last[v.id]}));}
/* 8 Dec 2026: the home search also finds customers (by name or phone, even with no car) — call / WhatsApp from the row, tap the name for his page */
function ctrCust(q){const t=lc(q).trim();if(t.length<2)return [];const dig=/^[\s+\d()-]+$/.test(q)?phoneKey(q):'';const last={};DB.jobs.forEach(j=>{if(j.cust&&(!last[j.cust]||last[j.cust]<j.t))last[j.cust]=j.t;});
  return DB.customers.filter(c=>!isWalk(c)&&(lc(c.name).includes(t)||(dig.length>=4&&phoneKey(c.phone).includes(dig)))).sort((a,b)=>(last[b.id]||0)-(last[a.id]||0)).slice(0,5);}
/* 27 Dec 2026: «1295» = the job card with that number, or the invoice with that number (whole number only) */
function ctrJobs(q){const n=q.trim().replace(/^#\s*/,'');if(!/^\d+$/.test(n))return [];const is=j=>String(j.no)===n;
  return DB.jobs.filter(j=>is(j)||(j.inv&&String(j.inv.no)===n)).sort((a,b)=>is(b)-is(a)||b.t-a.t);}
/* 2.45.0 (20 Dec 2026, Lexus 67199): an old duplicate of a car (same plate, no customer, no visits) stands for the real one,
   so History never lands on an empty customer list; History opens this car's visits straight away */
const plateK=x=>String(x||'').replace(/\s+/g,'').toUpperCase();
function realCar(v){if(!v||v.cust||!plateK(v.plate)||DB.jobs.some(j=>j.veh===v.id))return v;return DB.vehicles.find(x=>x!==v&&x.cust&&plateK(x.plate)===plateK(v.plate))||v;}
SCREENS.counter=m=>{const C=S.ctr||(S.ctr={q:'',vid:null,km:''});if(S.p&&S.p.vid&&S.p.vid!==C.vid){C.vid=S.p.vid;C.km='';}
  {const v0=C.vid&&byId('vehicles',C.vid),rv=realCar(v0);if(rv&&rv!==v0)C.vid=rv.id;}
  const v=C.vid&&byId('vehicles',C.vid);
  if(!v){C.vid=null;
    m.innerHTML=head('Counter')+`<input class="field ctrq" id="cq" placeholder="${T_('Plate, phone or name…')}" value="${esc(C.q)}" autocomplete="off" autocorrect="off" spellcheck="false"><div id="cres"></div>
     <button class="btn ghost" id="cnew">＋ ${T_('New customer or car')}</button>`;
    const inp=$('#cq');const draw=()=>{C.q=inp.value;const q=digEn(inp.value);const R=ctrFind(q);const box=$('#cres');const CU=ctrCust(q),JB=ctrJobs(q);
      box.innerHTML=(JB.length?`<div class="field-l">${T_('Job')}</div><div class="list">${JB.map(j=>carRow(j)).join('')}</div>`:'')+(CU.length?`<div class="field-l">${T_('Customers')}</div><div class="chits">${CU.map(c=>{const nv=DB.vehicles.filter(v=>v.cust===c.id).length;return `<div class="chit"><button class="chit-go" data-cu="${c.id}"><div><b>${esc(c.name)}</b><span>${c.phone?'<bdi dir="ltr">'+esc(c.phone)+'</bdi> · ':''}${nv} ${T_(nv===1?'car':'cars')}</span></div></button>${c.phone?`<a class="chit-b" href="tel:${esc(c.phone)}" aria-label="${T_('Call')}">📞</a><button class="chit-b wa" data-cwa="${c.id}" aria-label="WhatsApp">💬</button>`:''}</div>`;}).join('')}</div>`:'')+(R.length&&(CU.length||JB.length)?`<div class="field-l">${T_('Cars')}</div>`:'')+(R.length?`<div class="list">${R.map(({v,last})=>{const c=byId('customers',v.cust)||{};return `<button class="row" data-cv="${v.id}">${typeof vehThumb==='function'?vehThumb(v):''}<div><b>${esc(carName(v)||T_('Car'))} ${v.plate?`<span class="pl"><bdi>${esc(v.plate)}</bdi></span>`:''}</b><span>${esc(c.name||'')}${c.phone?' · <bdi dir="ltr">'+esc(c.phone)+'</bdi>':''}${last?' · '+T_('last visit')+' '+fmtDs(last):''}</span></div><span class="v">›</span></button>`;}).join('')}</div>`:(q.trim().length>=2&&!CU.length&&!JB.length?`<p class="hint">${T_('Not found. Tap “New customer or car”.')}</p>`:''));
      box.querySelectorAll('[data-cv]').forEach(b=>b.onclick=()=>{C.vid=b.dataset.cv;C.km='';render();});
      box.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go('job',{id:b.dataset.go.slice(4)}));
      box.querySelectorAll('[data-cu]').forEach(b=>b.onclick=()=>go('custd',{id:b.dataset.cu}));box.querySelectorAll('[data-cwa]').forEach(b=>b.onclick=()=>{const c=byId('customers',b.dataset.cwa);if(c)shareText(c.phone,'');});};
    inp.oninput=draw;draw();setTimeout(()=>inp.focus(),60);
    $('#cnew').onclick=()=>{const q=inp.value.trim(),dig=q.replace(/\D/g,'');const isPh=dig.length>=7&&dig.length===q.replace(/[\s+]/g,'').length;
      go('newjob',{n:{phone:isPh?q:'',name:'',plate:isPh?'':q.toUpperCase(),make:'',model:'',year:'',km:'',vin:'',engine:'',est:false,custId:null,vehId:null}});};
    return;}
  const c=byId('customers',v.cust)||{};const oj=openJobOf(v);const lv=DB.jobs.filter(j=>j.veh===v.id&&(j.items||[]).length).sort((a,b)=>b.t-a.t)[0];
  const rep=lv&&ctrPreview(v,t=>repeatVisit(t,lv));const oil=!isEV(v)&&ctrPreview(v,t=>applyOilRecipe(t,(DB.ws.rxMode)||'usual'));
  const oilR=oil&&oilRecipe(v,(DB.ws.rxMode)||'usual');const guess=oilR&&oilR.qsrc&&oilR.qsrc.guess;
  /* 27 Dec 2026 (Sulaiman: simpler, fewer buttons): a car with an open card shows that card only, not two more ways to open another;
     and the buttons say the oil, the litres and last time's price in full, so nobody opens a card just to look */
  const sum=t=>t.items.map(i=>{const q=+i.q||1,n=esc(i.d.replace(/\s+F\/S.*$/i,''));return '<span class="ln"><bdi>'+n+'</bdi>'+(i.u==='L'?' · <bdi>'+q+' L</bdi>':q!==1?' · <bdi>× '+q+'</bdi>':'')+'</span>';}).join('');
  m.innerHTML=head('Counter',`<button class="lnk" id="cchg">${T_('Change')}</button>`)+`
   <div class="card ctrcar"><div class="h">${typeof vehThumb==='function'?vehThumb(v,'big'):''}<b>${esc(carName(v)||T_('Car'))}</b>${v.plate?`<span class="pl"><bdi>${esc(v.plate)}</bdi></span>`:''}</div>
    <span class="sub">${v.engine?'⚙️ '+esc(effEng(v)||v.engine)+' · ':''}${esc(isWalk(c)?T_('Walk-in'):c.name||'')}${c.phone?' · <bdi dir="ltr">'+esc(c.phone)+'</bdi>':''}${v.km?' · '+T_('last km')+' <bdi>'+kmU(v.km,v)+'</bdi>':''}</span>
    <label class="field-l">${T_('Km now (optional)')}<input class="field" id="ckm" inputmode="numeric" value="${esc(C.km)}" placeholder="${v.km?kmf(v.km):''}"></label></div>
   ${debtNote(v.cust)}
   ${!oj&&estOf(v)?(e=>`<button class="ctra main" id="cest"><span class="ic">📋</span><div><b>${T_('Estimate')} #${e.no} · ${T_('customer agreed?')}</b><small>${(e.items||[]).length} ${T_('items')} · ${f3(jobTotals(e).total)} · ${T_('tap to turn it into the job card')}</small></div><em>›</em></button>`)(estOf(v)):''}
   ${oj?`<button class="ctra main" id="coj"><span class="ic">🔧</span><div><b>${T_('Open job')} #${oj.no}</b><small class="full">${(oj.items||[]).length?sum(oj):T_('No items yet')}</small></div><em>${f3(jobTotals(oj).total)}</em></button>`:''}
   ${rep&&!oj?`<button class="ctra main" id="crep"><span class="ic">🔁</span><div><b>${T_('Same as last visit')}</b><small class="full">${sum(rep)}</small><small class="full">${fmtDs(lv.t)} · ${T_('last time')} <bdi>${f3(jobTotals(lv).total)}</bdi></small></div><em>${f3(jobTotals(rep).total)}</em></button>`:''}
   ${oil&&!oj?`<button class="ctra${rep?'':' main'}" id="coil"><span class="ic">🛢</span><div><b>${T_('Oil change')}</b><small class="full">${sum(oil)}</small>${guess?`<small class="gw">⚠️ ${T_('Litres are a guess, check them')}</small>`:''}</div><em>${f3(jobTotals(oil).total)}</em></button>`:''}
   <div class="two"><button class="btn ghost" id="cadd">＋ ${T_('Other work')}</button><button class="btn ghost" id="cqp">💬 ${T_('Other brands')}</button></div>
   <div class="two">${v.cust?`<button class="btn ghost" id="chist">📋 ${T_('History')}</button>`:'<span></span>'}${c.phone?`<button class="btn ghost" id="cwa">WhatsApp</button>`:'<span></span>'}</div>`;
  $('#cchg').onclick=()=>{C.vid=null;C.q='';render();};
  const km=$('#ckm');km.oninput=()=>{C.km=km.value;};
  const start=fill=>openJobAsk(v,()=>estGuard(v,()=>{const j=newJobFor(v,C.km);if(fill)fill(j);save();C.km='';go('job',{id:j.id});S.hist=(S.hist||[]).filter(h=>h.r!=='counter');}));
  const ce=$('#cest');if(ce)ce.onclick=()=>{const e=estOf(v);if(!e)return;const x=num(C.km);if(x>0){e.km=x;if(x>(+v.km||0))v.km=x;}C.km='';estAgree(e,v);};
  const o1=$('#coj');if(o1)o1.onclick=()=>{const x=num(C.km);if(x>0){oj.km=x;if(x>(+v.km||0))v.km=x;save();}C.km='';go('job',{id:oj.id});};
  const r1=$('#crep');if(r1)r1.onclick=()=>start(j=>{repeatVisit(j,lv);});
  const o2=$('#coil');if(o2)o2.onclick=()=>start(j=>{applyOilRecipe(j,(DB.ws.rxMode)||'usual');});
  $('#cadd').onclick=()=>start(j=>{setTimeout(()=>addItemSheet(j),120);});
  $('#cqp').onclick=()=>{S.quote={vid:v.id,car:null,kind:'oil',vf:'auto',cv:false,q:'',km:C.km};C.km='';go('quote');};
  const wa=$('#cwa');if(wa)wa.onclick=()=>shareText(c.phone,'');
  const ch=$('#chist');if(ch)ch.onclick=()=>go('custd',{id:v.cust,tab:'visits',veh:v.id});};

/* the job card: total + "Close & take payment" always at the bottom, by the thumb (12 Dec 2026: it said «Invoice & pay», and staff
   thought it was only for customers who want an invoice — cars left paid but never closed, so not in profit or stock) */
/* the job changed on another device while the payment sheet was open here: closed or deleted there, or another total */
function payMoved(j,total){if(byId('jobs',j.id)!==j){closeSheet();toast(T_('This job was deleted on another device'));go('work');return true;}
  if(isInvoiced(j)){closeSheet();toast(T_('This job was already closed on another device. Check the payment here.'));go('inv',{id:j.id});return true;}
  if(Math.abs(jobTotals(j).total-total)>0.0005){payNow(j);toast(T_('The job changed on another device. Check the new total.'));return true;}
  return false;}
function payNow(j){const T=jobTotals(j);if(!(j.items||[]).length){toast('Add services or parts first');return;}if((j.items||[]).some(i=>i.pend)){toast('Some items have no price yet');return;}if(nameGate(j,()=>payNow(j)))return;
  openSheet(`<h3>✅ ${T_('Close the job')} · ${f3(T.total)} ${esc(DB.ws.currency)}</h3><p class="hint">${T_('How is the customer paying? The job is closed: it counts in sales and profit, and the parts are taken out of stock. Nothing is sent to the customer.')}</p>
   <div class="paym">${DB.ws.pay.map(p=>`<button class="btn${isCreditM(p)?' ghost':''}" data-pm="${esc(p)}">${esc(T_(p))}</button>`).join('')}</div>
   <button class="btn ghost" id="pmlater">${T_('Close, payment later')}</button>`,el=>{
    el.querySelectorAll('[data-pm]').forEach(b=>b.onclick=()=>{const mth=b.dataset.pm;if(payMoved(j,T.total))return;issueInvoice(j);const T2=jobTotals(j);
      if(isCreditM(mth)){j.credit=now();logJ(j,'On credit (to pay later) · due '+f3(T2.due));audit('pay','On credit · invoice #'+j.inv.no+' · '+f3(T2.due));}
      else if(T2.due>0){j.pays.push({m:mth,amt:T2.due,t:now(),by:S.user.name});audit('pay','Payment '+f3(T2.due)+' '+mth+' · invoice #'+j.inv.no);logJ(j,'Paid '+f3(T2.due)+' · '+mth);}
      closeJob(j);save();closeSheet();go('inv',{id:j.id});toast(T_('Done ✓'));});
    el.querySelector('#pmlater').onclick=()=>{if(payMoved(j,T.total))return;payLaterAsk(j);};});}
/* 2.46.4: on a phone a slow second press on «Close & take payment» landed on «Close, payment later» and made an unpaid invoice with
   no question. Ask first, with who and how much. Back is the lowest button, so the same finger never lands on «Yes». */
function payLaterAsk(j){const T=jobTotals(j),c=byId('customers',j.cust)||{},v=byId('vehicles',j.veh);
  const who=[c.name||T_('Walk-in'),carName(v)].filter(Boolean).map(esc);
  openSheet(`<h3>${T_('Close without payment?')}</h3><p dir="${I18N.lang==='ar'?'rtl':'ltr'}" style="unicode-bidi:isolate;text-align:start"><b style="display:block;unicode-bidi:isolate;direction:inherit;text-align:start">${who.map(x=>`<bdi>${x}</bdi>`).join(' · ')}</b><span style="display:block;unicode-bidi:isolate;direction:inherit;text-align:start">${T_('Not paid yet')}: <b class="bad"><bdi>${f3(T.due)} ${esc(T_(DB.ws.currency))}</bdi></b></span></p><p class="hint">${T_('An invoice is made and this amount stays as a debt on the customer.')}</p>
   <button class="btn" id="plok">${T_('Yes, payment later')}</button><button class="btn ghost" id="plback">${T_('Back')}</button>`,el=>{let done=false;
    el.querySelector('#plok').onclick=()=>{if(done||payMoved(j,T.total))return;done=true;issueInvoice(j);save();closeSheet();go('inv',{id:j.id});};
    el.querySelector('#plback').onclick=()=>payNow(j);});}
Object.assign(AR_DICT,{'Close without payment?':'إقفال بدون دفع؟','An invoice is made and this amount stays as a debt on the customer.':'ستصدر فاتورة ويبقى هذا المبلغ ديناً على العميل.','Yes, payment later':'نعم، الدفع لاحقاً'});
/* 2.42.2: an invoice not paid yet («pay later») gets the same bar: due + 💵 Take payment */
(function(){const J=SCREENS.job;SCREENS.job=m=>{J(m);const j=byId('jobs',S.p&&S.p.id);if(!j||!isInvoiced(j)||!canPay())return;const d=jobDue(j);if(!(d>0.0005))return;
  const tot=m.querySelector('.jb-r.tot');const bar=document.createElement('div');bar.className='paybar due';
  bar.innerHTML=`<div><small>${T_('Not paid yet')} · #${j.inv.no}</small><b class="bad">${f3(d)} <span>${esc(DB.ws.currency)}</span></b></div><button class="btn okb" id="jtake">💵 ${T_('Take payment')}</button>`;
  const list=tot&&tot.closest('.jb-list');(list||m).after(bar);bar.querySelector('#jtake').onclick=()=>jobPaySheet(j);};})();
(function(){const J=SCREENS.job;SCREENS.job=m=>{J(m);const j=byId('jobs',S.p&&S.p.id);if(!j||isInvoiced(j)||!can.invoice()||!(j.items||[]).length)return;const T=jobTotals(j);
  const tot=m.querySelector('.jb-r.tot');const bar=document.createElement('div');bar.className='paybar';
  /* 2.42.3: an ESTIMATE is not invoiced or paid — its bar sends the estimate (it said «Invoice & pay») */
  const est=j.stage==='estimate';
  bar.innerHTML=`<div><small>${T_(est?'Estimate total':'Total')}</small><b>${f3(T.total)} <span>${esc(DB.ws.currency)}</span></b></div>${est?`<button class="btn okb" id="jsendest2">📄 ${T_('Estimate')}</button>`:`<button class="btn okb" id="jpay">✅ ${T_('Close & take payment')}</button>`}`;
  const list=tot&&tot.closest('.jb-list');(list||m).after(bar);
  if(est){bar.querySelector('#jsendest2').onclick=()=>go('estv',{id:j.id});   /* 2.42.6: opens the estimate sheet (look · print · send) */const o=m.querySelector('#jsendest');if(o)o.style.display='none';}
  else bar.querySelector('#jpay').onclick=()=>payNow(j);
  /* the total shows once (in the bar): the list's last row keeps only parts · labour (and the profit eye) */
  if(tot){tot.classList.add('tot2');const b=tot.querySelector('b');if(b)[...b.childNodes].forEach(n=>{if(n.nodeType===3)n.remove();});const d=tot.querySelector('div');if(d)[...d.childNodes].forEach(n=>{if(n.nodeType===3)n.remove();});}
  /* the old "Make invoice" button stays for "invoice now, payment later", but quieter */
  const iv=m.querySelector('#jinv');if(iv)iv.classList.add('quiet');
  /* "Start work" is for the workers' board: still there, but the money button is the big one */
  const nx=m.querySelector('#jnext');if(nx&&j.stage==='new'){nx.classList.remove('okb');nx.classList.add('ghost','sm');}};})();

/* customer page: tap a car = its counter card; Edit stays as a link */
(function(){const CD=SCREENS.custd;SCREENS.custd=m=>{CD(m);m.querySelectorAll('[data-ve]').forEach(b=>{const id=b.dataset.ve;const v=b.querySelector('.v');if(v)v.outerHTML=`<span class="v"><i class="lnk" data-vedit="${id}">${T_('Edit')}</i> <i class="ctrgo">${T_('Car in')} ›</i></span>`;
    b.onclick=e=>{if(e.target.closest('[data-vedit]')){const c=byId('customers',S.p.id);vehSheet(c,byId('vehicles',id));return;}go('counter',{vid:id});};});};})();
Object.assign(AR_DICT,{'last time':'المرة الماضية','No items yet':'لا توجد بنود بعد'});
