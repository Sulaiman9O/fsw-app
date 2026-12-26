/* ---------- PRIVACY: activity log + encrypted backups ---------- */
function audit(a,d){try{DB.audit=DB.audit||[];DB.audit.push({t:now(),u:S.user?S.user.name:'—',a,d:d||''});if(DB.audit.length>5000)DB.audit.splice(0,DB.audit.length-5000);}catch(e){}}
const AUD_IC={login:'🔑',fail:'⛔',delete:'🗑',price:'💲',invoice:'🧾',return:'↩️',pay:'💰',discount:'🏷',user:'👥',settings:'⚙️',backup:'⬇️',restore:'⬆️',wipe:'💣',demo:'🧪',close:'🔒',order:'🚚',stock:'📦'};
SCREENS.audit=m=>{if(!can.settings()){go('more');return;}const f=S.p.f||'',u=S.p.u||'';const L=(DB.audit||[]).slice().reverse();
  const users=[...new Set(L.map(x=>x.u))];const types=[...new Set(L.map(x=>x.a))];
  const R=L.filter(x=>(!f||x.a===f)&&(!u||x.u===u));
  m.innerHTML=head('Activity log',`${R.length}`)+`<p class="hint">Who did what, and when. Nobody can edit or delete this list (it keeps the last 5,000).</p>
  <div class="chips"><button data-af="" aria-pressed="${!f}">All</button>${types.map(t=>`<button data-af="${t}" aria-pressed="${f===t}">${AUD_IC[t]||'•'} ${t}</button>`).join('')}</div>
  ${users.length>1?`<div class="chips"><button data-au="" aria-pressed="${!u}">Everyone</button>${users.map(x=>`<button data-au="${esc(x)}" aria-pressed="${u===x}">${esc(x)}</button>`).join('')}</div>`:''}
  <div class="list">${R.slice(0,300).map(x=>`<div class="row"><div><b>${AUD_IC[x.a]||'•'} ${esc(x.d||x.a)}</b><span>${esc(x.u)} · ${fmtD(x.t)} ${hm(x.t)}</span></div></div>`).join('')||empty('📜','Nothing yet.')}</div>`;
  $$('[data-af]').forEach(b=>b.onclick=()=>{S.p.f=b.dataset.af;render();});$$('[data-au]').forEach(b=>b.onclick=()=>{S.p.u=b.dataset.au;render();});};
/* encrypted backup: AES-GCM 256, key from password with PBKDF2-SHA256 (250,000 rounds) */
const b64e=u=>{let s='';const a=new Uint8Array(u);for(let i=0;i<a.length;i+=0x8000)s+=String.fromCharCode.apply(null,a.subarray(i,i+0x8000));return btoa(s);};
const b64d=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function bkKey(pw,salt){const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
async function encBackup(obj,pw){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));const k=await bkKey(pw,salt);
  const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(JSON.stringify(obj)));return JSON.stringify({ws_backup:2,enc:'AES-GCM-256/PBKDF2-250k',made:new Date().toISOString(),salt:b64e(salt),iv:b64e(iv),data:b64e(ct)});}
async function decBackup(o,pw){const k=await bkKey(pw,b64d(o.salt));const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64d(o.iv)},k,b64d(o.data));return JSON.parse(new TextDecoder().decode(pt));}
function backupSheet(){openSheet(`<h3>⬇️ Make a backup</h3><p class="hint">The backup is locked with a password. Without it nobody can open the file, not even us. <b>Write the password down.</b> If you lose it, the backup cannot be opened.</p>
  <input class="field" id="bp1" type="password" placeholder="Password (at least 6)" autocomplete="new-password"><input class="field" id="bp2" type="password" placeholder="Type it again" autocomplete="new-password"><button class="btn" id="bpok">🔒 Make locked backup</button>`,el=>el.querySelector('#bpok').onclick=async()=>{
    const a=$('#bp1').value,b=$('#bp2').value;if(a.length<6){toast('Password: at least 6 letters or numbers');return;}if(a!==b){toast('The two passwords are not the same');return;}
    if(!(window.crypto&&crypto.subtle)){toast('This phone cannot lock files');return;}
    const btn=$('#bpok');btn.disabled=true;btn.textContent='Locking…';
    try{audit('backup','Locked backup made');DB.backups=(DB.backups||0)+1;save();const txt=await encBackup(DB,a);const name='workshop-backup-'+today()+'.wsb.json';closeSheet();
      try{if(navigator.canShare&&navigator.canShare({files:[new File([txt],name)]})){await navigator.share({files:[new File([txt],name,{type:'application/json'})],title:name});toast('Locked backup ready');return;}}catch(e){}
      try{const l=document.createElement('a');l.href=URL.createObjectURL(new Blob([txt],{type:'application/json'}));l.download=name;l.click();toast('Locked backup saved');}catch(e){toast('Could not save the file');}
    }catch(e){btn.disabled=false;btn.textContent='🔒 Make locked backup';toast('Could not make the backup');}});}
/* 2.46.2: with online sync, «replace everything» on one device rolled every device back to the day of the backup.
   Now it only brings back records that are missing; what is here stays as it is. Reminders come back only with their job
   (old ones would be sent to customers again); users, the activity log and stock movements are not touched. */
const restoreShared=()=>{try{return !!(DB.ws&&(SYNC.user||localStorage.getItem('ws_sync')==='1'));}catch(e){return false;}};
const RST_K=['customers','vehicles','jobs','parts','services','vendors','pos','expenses','closes','outPaid','canned','pkgs','photos','arc'];
function restoreMissing(d){const out={};RST_K.forEach(k=>{if(!Array.isArray(d[k]))return;const has=new Set((DB[k]||[]).map(x=>String(x.id||x._k)));const L=d[k].filter(x=>x&&(x.id||x._k)&&!has.has(String(x.id||x._k)));if(L.length)out[k]=L;});
  if(out.jobs){const ids=new Set(out.jobs.map(j=>j.id)),has=new Set((DB.reminders||[]).map(x=>String(x.id||x._k)));const R=(d.reminders||[]).filter(r=>r&&ids.has(r.job)&&!has.has(String(r.id||r._k)));if(R.length)out.reminders=R;}
  return out;}
function restoreAdd(M){let n=0;Object.keys(M).forEach(k=>{DB[k]=(DB[k]||[]).concat(M[k]);n+=M[k].length;});
  DB.ws.nextJob=Math.max(+DB.ws.nextJob||1,DB.jobs.reduce((m,j)=>Math.max(m,+j.no||0),0)+1);DB.ws.nextInv=Math.max(+DB.ws.nextInv||1,DB.jobs.reduce((m,j)=>j.inv?Math.max(m,+j.inv.no||0):m,0)+1);CSTAT=null;return n;}
function restoreSheet(){openSheet(`<h3>⬆️ Restore a backup</h3><p class="hint">${T_(restoreShared()?'Only what is missing is brought back. Nothing newer is deleted or changed, on any device.':'This replaces everything on this device.')}</p><input type="file" accept="application/json,.json" id="rf" class="field"><input class="field" id="rpw" type="password" placeholder="Backup password" autocomplete="off"><button class="btn" id="rok">Restore</button>`,el=>el.querySelector('#rok').onclick=async()=>{
    const f=$('#rf').files[0];if(!f){toast('Choose the backup file');return;}let o;try{o=JSON.parse(await f.text());}catch(e){toast('That is not a backup file');return;}
    let d=o;if(o.ws_backup===2){const pw=$('#rpw').value;if(!pw){toast('Type the backup password');return;}try{d=await decBackup(o,pw);}catch(e){toast('Wrong password');return;}}
    if(!d||!d.ws){toast('That is not a backup file');return;}
    if(restoreShared()){const M=restoreMissing(d),nm={customers:'customers',vehicles:'cars',jobs:'jobs'};const cnt=k=>(M[k]||[]).length,tot=Object.values(M).reduce((a,x)=>a+x.length,0);
      if(!tot){toast(T_('Nothing is missing. Everything in this backup is already here.'));return;}
      confirmSheet(`${T_('Bring back what is missing?')}<br><small class="hint">${Object.keys(nm).map(k=>cnt(k)+' '+T_(nm[k])).join(' · ')} · ${tot-cnt('customers')-cnt('vehicles')-cnt('jobs')} ${T_('other records')}<br>${T_('Records you deleted after this backup come back too. Nothing newer is deleted or changed.')}</small>`,T_('Bring back'),()=>{const n=restoreAdd(M);audit('restore','Backup: '+n+' missing records brought back');save();closeSheet();render();toast(T_('Restored'));});return;}
    confirmSheet('Replace everything on this device with this backup?','Restore',()=>{DB=Object.assign(blankDB(),d);audit('restore','Backup restored ('+(o.ws_backup===2?'locked':'old unlocked')+' file)');save();S.user=null;render();toast('Restored');});});}
/* ---------- import a services + parts list (replaces the ones on this device) ---------- */
function catalogSheet(){if(!can.settings())return;openSheet(`<h3>📥 Import services and parts</h3><p class="hint">Choose the list file. It <b>replaces all services and all parts</b> on this device, test ones too. Old jobs and invoices keep their lines.</p><input type="file" accept="application/json,.json" id="cf" class="field"><div id="cfi"></div><button class="btn" id="cfok" disabled>Import</button>`,el=>{let cat=null;
  el.querySelector('#cf').onchange=async e=>{const f=e.target.files[0];cat=null;el.querySelector('#cfok').disabled=true;if(!f)return;try{const o=JSON.parse(await f.text());if(o&&o.ws_catalog&&Array.isArray(o.services)&&Array.isArray(o.parts))cat=o;}catch(x){}
    el.querySelector('#cfi').innerHTML=cat?`<div class="card note"><b>${cat.services.length} services · ${cat.parts.length} parts</b><span class="sub">Now on this device: ${DB.services.length} services · ${DB.parts.length} parts. They will be removed.</span></div>`:'<p class="err">That is not a services and parts list.</p>';el.querySelector('#cfok').disabled=!cat;};
  el.querySelector('#cfok').onclick=()=>{if(!cat)return;const old={services:DB.services,parts:DB.parts,scats:DB.scats,pcats:DB.pcats};
    DB.services=cat.services;DB.parts=cat.parts;try{fitsFix();}catch(e){}if(cat.scats)DB.scats=cat.scats;try{mergeScats(true);}catch(e){}DB.pcats=[...new Set([...(cat.pcats||[]),...cat.parts.map(p=>p.cat)])];
    const ids=new Set(DB.parts.map(p=>p.id));(DB.pos||[]).forEach(o=>{if(o.status!=='received')o.items=(o.items||[]).filter(i=>ids.has(i.part)||i.np);});
    DB.ws.svcReviewed=true;audit('import','Imported '+cat.services.length+' services and '+cat.parts.length+' parts (replaced '+old.services.length+' services, '+old.parts.length+' parts)');save();closeSheet();render();
    undoBar('Imported '+cat.services.length+' services and '+cat.parts.length+' parts',()=>{Object.assign(DB,old);save();render();});};});}

/* customers, cars, past job cards/invoices and service reminders from the previous system (a file made for this workshop).
   Replaces the customers, cars, jobs and reminders on this device (undo is offered). Numbering continues after the last old number.
   A full file (ws_customers 3) also brings car pictures, messages, expenses, suppliers, inspection checklists and the archive:
   these replace what is here too, checklists are added. Services, parts, stock, packages, users and settings stay. */
const IMP_X=['photos','msglog','expenses','vendors','arc'];
function custImportSheet(){if(!can.settings())return;openSheet(`<h3>📥 ${T_('Import customers and history')}</h3><p class="hint">${T_('Choose the customers file. It replaces all customers, cars, job cards, invoices and reminders on this device. Services, parts, users and settings stay.')}</p><input type="file" accept="application/json,.json" id="ccf" class="field"><div id="ccfi"></div><button class="btn" id="ccok" disabled>${T_('Import')}</button>`,el=>{let o=null;
  el.querySelector('#ccf').onchange=async e=>{const f=e.target.files[0];o=null;el.querySelector('#ccok').disabled=true;if(!f)return;el.querySelector('#ccfi').innerHTML=`<p class="hint">${T_('Reading the file…')}</p>`;try{const x=JSON.parse(await f.text());if(x&&x.ws_customers&&Array.isArray(x.customers)&&Array.isArray(x.vehicles)&&Array.isArray(x.jobs))o=x;}catch(_){}
    const inv=o?o.jobs.filter(j=>j.inv&&!j.inv.void&&j.stage!=='estimate'):[];const due=inv.reduce((a,j)=>a+jobTotals(j).due,0),sales=inv.reduce((a,j)=>a+jobTotals(j).total,0);const full=o&&+o.ws_customers>=3;const n=k=>o&&Array.isArray(o[k])?o[k].length:0;
    el.querySelector('#ccfi').innerHTML=o?`<div class="card note"><b>${o.customers.length} ${T_('customers')} · ${o.vehicles.length} ${T_('cars')}</b><span class="sub">${inv.length} ${T_('invoices')} (${f3(sales)} ${esc(DB.ws.currency)}) · ${o.jobs.length-inv.length} ${T_('estimates and inspections')} · ${T_('due')} ${f3(due)} ${esc(DB.ws.currency)}</span><span class="sub">${(o.reminders||[]).length} ${T_('reminders')}${full?` · ${n('photos')} ${T_('car pictures')} · ${n('msglog')} ${T_('messages')} · ${n('expenses')} ${T_('expenses')} · ${n('vendors')} ${T_('suppliers')} · ${n('insp')} ${T_('checklists')} · ${n('arc')} ${T_('archive records')}`:''}</span><span class="sub" style="color:var(--bad)">${T_('Now on this device')}: ${DB.customers.length} ${T_('customers')} · ${DB.vehicles.length} ${T_('cars')} · ${DB.jobs.length} ${T_('jobs')}${full?` · ${(DB.expenses||[]).length} ${T_('expenses')} · ${(DB.vendors||[]).length} ${T_('suppliers')} · ${(DB.photos||[]).length} ${T_('pictures')}`:''}. ${T_('They will be removed.')}</span></div>`:`<p class="err">${T_('That is not a customers file.')}</p>`;el.querySelector('#ccok').disabled=!o;};
  el.querySelector('#ccok').onclick=()=>{if(!o)return;const full=+o.ws_customers>=3;const old={customers:DB.customers,vehicles:DB.vehicles,jobs:DB.jobs,reminders:DB.reminders,nextJob:DB.ws.nextJob,nextInv:DB.ws.nextInv,insp:DB.insp.slice()};IMP_X.forEach(k=>old[k]=DB[k]);
    /* clean the file: every job needs its lists and a known stage */
    o.jobs.forEach(j=>{j.items=Array.isArray(j.items)?j.items:[];j.pays=Array.isArray(j.pays)?j.pays:[];j.log=Array.isArray(j.log)?j.log:[];if(!STAGE[j.stage])j.stage=j.inv?'done':'new';j.disc=+j.disc||0;j.t=+j.t||now();if(!j.id)j.id=uid('j');});
    o.customers.forEach(c=>{c.name=c.name||'Customer';c.phone=c.phone||'';});o.vehicles.forEach(v=>{['make','model','year','plate','vin','engine'].forEach(k=>{v[k]=v[k]==null?'':String(v[k]);});});
    if(!o.maxJob)o.maxJob=o.jobs.reduce((m,j)=>Math.max(m,+j.no||0),0);if(!o.maxInv)o.maxInv=o.jobs.reduce((m,j)=>j.inv?Math.max(m,+j.inv.no||0):m,0);
    S3.allow=1;DB.customers=o.customers;DB.vehicles=o.vehicles;DB.jobs=o.jobs;DB.reminders=o.reminders||[];
    if(full){IMP_X.forEach(k=>{if(Array.isArray(o[k]))DB[k]=o[k];});(o.insp||[]).forEach(t=>{if(t&&t.name&&!DB.insp.some(x=>x.name===t.name||x.id===t.id))DB.insp.push(t);});
      (DB.expenses||[]).forEach(e=>{e.amt=+e.amt||0;e.t=+e.t||now();e.cat=e.cat||'Other';if(e.cat&&!DB.ecats.includes(e.cat))DB.ecats.push(e.cat);});}
    DB.ws.nextJob=Math.max(+DB.ws.nextJob||1,(+o.maxJob||0)+1);DB.ws.nextInv=Math.max(+DB.ws.nextInv||1,(+o.maxInv||0)+1);try{JBC=null;}catch(e){}
    audit('import','Imported '+o.customers.length+' customers, '+o.vehicles.length+' cars, '+o.jobs.length+' jobs'+(full?', '+(o.photos||[]).length+' pictures, '+(o.expenses||[]).length+' expenses, '+(o.arc||[]).length+' archive records':''));save();closeSheet();go('home');
    undoBar('Imported '+o.customers.length+' customers and '+o.jobs.length+' jobs',()=>{S3.allow=1;DB.customers=old.customers;DB.vehicles=old.vehicles;DB.jobs=old.jobs;DB.reminders=old.reminders;DB.ws.nextJob=old.nextJob;DB.ws.nextInv=old.nextInv;DB.insp=old.insp;IMP_X.forEach(k=>DB[k]=old[k]);try{JBC=null;}catch(e){}save();render();});};});}
