/* 2.45.0 (20 Dec 2026): change the car of an open job card — tap the car name on the job.
   His cars, another car by plate (any customer), or a new car. Not after the invoice. Written in the job history. */
function jobCarMove(j,v){if(!j||!v||isInvoiced(j)||j.invEdit)return false;if(j.veh===v.id)return true;
  const ov=byId('vehicles',j.veh)||{},oc=byId('customers',j.cust)||{};const was=[carName(ov),ov.plate].filter(Boolean).join(' ')||'?';
  j.veh=v.id;if(v.cust&&v.cust!==j.cust)j.cust=v.cust;
  (DB.reminders||[]).forEach(r=>{if(r.job===j.id&&!r.sent){r.veh=v.id;r.cust=j.cust;}});
  if(S.freshKm&&S.freshKm.veh===ov.id)S.freshKm=null;
  const to=[carName(v),v.plate].filter(Boolean).join(' ');logJ(j,'Car changed: '+was+' → '+to+(j.cust!==oc.id?' ('+((byId('customers',j.cust)||{}).name||'')+')':''));
  try{audit('job','#'+j.no+' car changed: '+was+' → '+to);}catch(e){}save();return true;}
function jobCarSheet(id){const j=byId('jobs',id);if(!j||isInvoiced(j)||j.invEdit)return;const c=byId('customers',j.cust)||{};
  const mine=DB.vehicles.filter(v=>v.cust===j.cust);const row=v=>{const o=byId('customers',v.cust)||{};return `<button class="row${v.id===j.veh?' selr':''}" data-jcv="${v.id}"><div><b>${esc(carName(v)||T_('Car'))} ${v.plate?`<span class="pl">${esc(v.plate)}</span>`:''}</b><span>${v.cust!==j.cust?esc(o.name||'')+' · ':''}${v.km?'last '+kmU(v.km,v):''}</span></div><span class="v">${v.id===j.veh?'✓':'›'}</span></button>`;};
  openSheet(`<h3>🚗 ${T_('Change the car')}</h3><p class="hint">${T_('The job and its lines move to the car you choose.')}</p>
   <div class="list">${mine.map(row).join('')}<button class="row" id="jcnew"><div><b>＋ ${T_('New car for')} ${esc(c.name||'')}</b></div><span class="v">›</span></button></div>
   <input class="field" id="jcpl" placeholder="${T_('Another car: type its plate')}" autocomplete="off" style="text-transform:uppercase"><div id="jcfound" class="list"></div>`,el=>{
    const bind=()=>el.querySelectorAll('[data-jcv]').forEach(b=>b.onclick=()=>{const v=byId('vehicles',b.dataset.jcv);if(v.id===j.veh){closeSheet();return;}
      const oj=openJobs().find(x=>x.id!==j.id&&x.veh===v.id);const doit=()=>{if(jobCarMove(j,v)){closeSheet();toast(T_('Car changed'));render();}};
      if(oj)confirmSheet(T_('This car already has an open job card')+' #'+oj.no+'. '+T_('Move this job to it anyway?'),T_('Move the job'),doit);else doit();});
    bind();
    el.querySelector('#jcpl').oninput=e=>{const q=e.target.value.replace(/\s+/g,'').toUpperCase();const f=q.length>=2?DB.vehicles.filter(v=>v.cust!==j.cust&&(v.plate||'').replace(/\s+/g,'').toUpperCase().includes(q)).slice(0,5):[];el.querySelector('#jcfound').innerHTML=f.map(row).join('');bind();};
    el.querySelector('#jcnew').onclick=()=>{closeSheet();const d={};carPicker(d,r=>{Object.assign(d,r);jobCarNew(j,d);});};});}
function jobCarNew(j,d){openSheet(`<h3>🚗 ${esc([d.make,d.model,d.year].filter(Boolean).join(' '))}</h3><div class="in2"><input class="field" id="jnp" placeholder="Plate (12345 A)" autocomplete="off" style="text-transform:uppercase"><input class="field" id="jnk" inputmode="numeric" placeholder="Km now" value="${j.km||''}"></div><button class="btn" id="jnok">${T_('Save and move the job')}</button>`,el=>{
  el.querySelector('#jnok').onclick=()=>{const pl=el.querySelector('#jnp').value.trim().toUpperCase(),km=num(el.querySelector('#jnk').value);const pk=x=>(x||'').replace(/\s+/g,'').toUpperCase();
    const ex=pl&&DB.vehicles.find(v=>pk(v.plate)===pk(pl));if(ex){toast(T_('This plate is already in the app — type it in «Another car»'));return;}
    const v={id:uid('v'),cust:j.cust,make:(d.make||'').trim(),model:(d.model||'').trim(),year:(d.year||'').trim(),engine:d.engine||'',plate:pl,vin:'',km,t:now()};DB.vehicles.push(v);
    if(km)j.km=km;if(jobCarMove(j,v)){closeSheet();toast(T_('Car changed'));render();}};});}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-jcar]');if(b&&S.r==='job'){e.preventDefault();jobCarSheet(S.p.id);}},true);
