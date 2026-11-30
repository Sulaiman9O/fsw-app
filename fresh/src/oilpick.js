/* 2.43.5: an oil change asks which oil and which filter — nothing is guessed.
   Measured 30 Nov 2026: 31 of 50 auto-added oils were swapped or removed, 18 of 50 filters too; a returning car took the same oil as last time in only 30%.
   One tap on an oil adds the service + the chosen filter + the oil in the right litres. «No filter» / «No oil» cover the rest. */
function oilTop(v,vs){vs=vs||[];const fit=p=>vs.includes(viscOf(p))?1:0;const P=DB.parts.filter(p=>p.cat==='Engine oil');const since=now()-30*864e5;const cnt={};
  DB.jobs.forEach(j=>{if(!j.inv||j.inv.void||j.deleted||(+j.inv.t||0)<since)return;(j.items||[]).forEach(i=>{if(i.k==='part'&&i.ref)cnt[i.ref]=(cnt[i.ref]||0)+1;});});
  let last='';if(v&&v.id){const L=DB.jobs.filter(j=>j.veh===v.id&&j.inv&&!j.inv.void&&!j.deleted).sort((a,b)=>b.inv.t-a.inv.t);
    for(const j of L){const it=(j.items||[]).find(i=>i.k==='part'&&i.ref&&(byId('parts',i.ref)||{}).cat==='Engine oil');if(it){last=it.ref;break;}}}
  const inS=p=>(+p.stock||0)>0?1:0;
  return {last,list:P.slice().sort((a,b)=>((b.id===last)-(a.id===last))||(fit(b)-fit(a))||((cnt[b.id]||0)-(cnt[a.id]||0))||(inS(b)-inS(a))||String(a.name).localeCompare(String(b.name)))};}
function oilPick(j,s,after){const v=vehOf(j);let R=null;try{R=oilRecipe(v,'usual');}catch(e){}R=R||{};const VS=[...new Set([R.visc,...((R.spec&&R.spec.visc)||[])].filter(Boolean))];
  let qty=+R.qty||0;if(!qty&&typeof guessLitres==='function'){try{qty=guessLitres('oil',v);}catch(e){}}qty=Math.round((+qty||4)*10)/10;
  let fo=[];try{fo=(typeof filterOpts==='function'?filterOpts(v,R):[]).map(x=>x.p).filter(Boolean);}catch(e){}
  if(R.filter&&!fo.some(p=>p.id===R.filter.id))fo.unshift(R.filter);fo=fo.slice(0,4);
  let fsel=R.filter?R.filter.id:'',q='',all=false;const T=oilTop(v,VS);const hasF=(j.items||[]).some(i=>isFilterI(i,partOfItem(i)));if(hasF)fsel='';
  
  const oilRow=p=>{const lq=liqQ(p,qty);const tot=(+lq.q||0)*(+p.price||0);const low=(+p.stock||0)<(+lq.q||0);
    return `<button class="opt${p.id===T.last?' last':''}" data-oil="${p.id}"><div class="tx"><b>${p.id===T.last?'<small style="color:var(--ok);font-weight:700">'+T_('Last time')+' · </small>':''}${esc(p.name)}</b><span>${VS.includes(viscOf(p))?'<b style="color:var(--ok)">'+esc(viscOf(p))+' ✓</b> · ':''}${lq.L?lq.q+' L':lq.q+' × '+f3(p.price)}${lq.pk?' · '+T_('cans of')+' '+lq.pk+' L':''}${low?' · <b style="color:var(--bad)">'+T_('not enough in stock')+' ('+(+p.stock||0)+')</b>':''}</span></div><span class="v">${f3(tot)}</span></button>`;};
  const draw=el=>{const box=el.querySelector('#opb');const qq=q.trim().toLowerCase();
    const L=qq?T.list.filter(p=>String(p.name).toLowerCase().includes(qq)||String(p.num||'').toLowerCase().includes(qq)):T.list;
    const shown=(all||qq)?L:L.slice(0,6);
    box.innerHTML=`<div class="qrow"><span>${T_('Litres')} <small>${R.qsrc&&R.qsrc.guess?'· '+T_('a guess, check it'):R.qsrc?'· '+T_('learned for this car'):''}</small></span><div class="st"><button data-oq="-0.5">−</button><input class="qin" id="opq" inputmode="decimal" value="${qty}"><button data-oq="0.5">+</button></div></div>
     ${hasF?'':`<div class="field-l">${T_('Filter')}</div><div class="chips" id="opf">${fo.map(p=>`<button data-of="${p.id}" aria-pressed="${fsel===p.id}">${fsel===p.id?'✓ ':''}${esc(p.name)} · ${f3(p.price)}</button>`).join('')}<button data-of="" aria-pressed="${!fsel}">${!fsel?'✓ ':''}${T_('No filter')}</button></div>`}
     <div class="field-l">${T_('Which oil? Tap one to add')}</div>
     <div class="list">${shown.map(oilRow).join('')||`<p class="hint">${T_('Nothing found.')}</p>`}</div>
     ${!all&&!qq&&L.length>6?`<button class="btn ghost sm" id="opall">${T_('Other oil…')} (${L.length-6})</button>`:''}
     <button class="btn ghost" id="opno">${T_('No oil (customer brings it)')}</button>`;
    box.querySelectorAll('[data-oq]').forEach(b=>b.onclick=()=>{qty=Math.max(0.5,Math.round((qty+(+b.dataset.oq))*10)/10);draw(el);});
    const qi=box.querySelector('#opq');qi.onchange=()=>{const n=num(qi.value);if(n>0&&n<30)qty=Math.round(n*10)/10;draw(el);};
    box.querySelectorAll('[data-of]').forEach(b=>b.onclick=()=>{fsel=b.dataset.of;draw(el);});
    box.querySelectorAll('[data-oil]').forEach(b=>b.onclick=()=>add(b.dataset.oil));
    const oa=box.querySelector('#opall');if(oa)oa.onclick=()=>{all=true;draw(el);const s2=el.querySelector('#ops');if(s2)s2.focus();};
    box.querySelector('#opno').onclick=()=>add('');};
  const add=oilId=>{const b0=jobItemsSnap(j);const names=[];
    if(s&&!(j.items||[]).some(isOilSvc)){j.items.push(svcItem(s,v));names.push(s.name);}
    if(fsel){const p=byId('parts',fsel);if(p){j.items.push({k:'part',ref:p.id,d:p.name,num:p.num,q:1,u:p.unit==='L'?'L':'',p:+p.price,cost:+p.cost||0,by:S.user.name});names.push(p.name);}}else if(!hasF)names.push(T_('no filter'));
    if(oilId){const p=byId('parts',oilId);if(p){const lq=liqQ(p,qty);j.items.push({k:'part',ref:p.id,d:p.name,num:p.num,q:lq.q,u:lq.L?'L':'',p:+p.price,cost:+p.cost||0,by:S.user.name});names.push(qty+' L '+p.name);}}else names.push(T_('no oil'));
    logJ(j,'Oil change · '+names.join(' + '));save();closeSheet();render();jobUndo(j,b0,T_('Oil change'));if(after)after();};
  openSheet(`<h3>🛢 ${T_('Oil change')} · ${esc(carName(v)||'')}</h3><input class="field" id="ops" placeholder="${T_('Search oil')}" autocomplete="off" autocorrect="off" spellcheck="false"><div id="opb"></div>`,el=>{
    el.querySelector('#ops').oninput=e=>{q=e.target.value;draw(el);};draw(el);});}
