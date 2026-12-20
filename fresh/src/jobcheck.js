/* ---------- 2.45.0 (20 Dec 2026): job card checks (worker sushan's ideas, approved by Sulaiman) ----------
   Jobs were closed with no phone, plate or km, or left as Walk-in, so the oil reminder reached nobody.
   1) phone must be 8 digits (spaces, +968 / 00968 / 968 don't count): a warning under the field, saving is allowed.
   2) on the job card a «Missing:» line names what is empty (phone, plate, current km, car photo); each opens its place.
   3) before closing: Walk-in, no name, or no/wrong phone → a reminder sheet with «Fix now» and «Close anyway». Never blocks.
   A sale without a car only asks for the phone. */
function phoneOk(s){let d=String(s||'').replace(/[\s\-().]/g,'');if(d.startsWith('+'))d=d.slice(1);if(d.startsWith('00'))d=d.slice(2);if(d.length===11&&d.startsWith('968'))d=d.slice(3);return /^\d{8}$/.test(d);}
/* 1) live warning under phone fields */
function phoneWarn(inp){if(!inp)return;const host=inp.closest('.in2')||inp;let w=host.nextElementSibling;if(!(w&&w.classList.contains('phw'))){w=document.createElement('div');w.className='phw';w.setAttribute('role','alert');host.after(w);}
  const bad=inp.value.trim()!==''&&!phoneOk(inp.value);w.textContent=bad?T_('Phone number must be 8 digits'):'';w.hidden=!bad;inp.classList.toggle('phbad',bad);}
const PH_SEL='#nphone,#cp,#ngp';
document.addEventListener('input',e=>{if(e.target&&e.target.matches&&e.target.matches(PH_SEL))phoneWarn(e.target);},true);
document.addEventListener('focusout',e=>{if(e.target&&e.target.matches&&e.target.matches(PH_SEL))phoneWarn(e.target);},true);
/* 2) what is missing on a job */
function jobMissing(j){const c=byId('customers',j.cust)||{},v=vehOf(j)||{};const out=[];
  if(!phoneOk(c.phone))out.push(['phone',c.phone?T_('phone (8 digits)'):T_('phone')]);
  if(!isSale(j)&&v.id){if(!String(v.plate||'').trim())out.push(['plate',T_('plate')]);if(!(+j.km>0))out.push(['km',T_('current km')]);if(!(v.ph||[]).length)out.push(['photo',T_('car photo')]);}
  return out;}
function jobFix(j,what){const c=byId('customers',j.cust),v=vehOf(j);
  if(what==='phone'||what==='name'){if(c)custSheet(c);setTimeout(()=>{const e=$(what==='name'?'#cn':'#cp');if(e){e.focus();phoneWarn($('#cp'));}},250);}
  else if(what==='plate'){if(v&&v.id)vehSheet(c,v);setTimeout(()=>{const e=$('#vp');if(e)e.focus();},250);}
  else if(what==='km')jobKmSheet(j);
  else if(what==='photo'&&v&&v.id)vehAddPhotos(v,()=>render());}
(function(){const J=SCREENS.job;SCREENS.job=m=>{J(m);const j=byId('jobs',S.p&&S.p.id);if(!j||j.stage==='estimate'||j.returned)return;const L=jobMissing(j);if(!L.length)return;
  const card=m.querySelector('.card');if(!card)return;
  card.insertAdjacentHTML('beforebegin',`<div class="jmiss" role="status"><b>${T_('Missing:')}</b> ${L.map(([k,t])=>`<button class="jm" data-jmiss="${k}">${esc(t)}</button>`).join(' ')}</div>`);
  m.querySelectorAll('[data-jmiss]').forEach(b=>b.onclick=e=>{e.stopPropagation();jobFix(j,b.dataset.jmiss);});};})();
/* 3) before closing (every path to the invoice goes through nameGate: Close & take payment, Close payment later, Delivered, Invoice) */
function closeCheck(j,go2){if(!j||j.inv||j.invEdit)return false;if(S._ckOk===j.id){S._ckOk=null;return false;}
  const c=byId('customers',j.cust);const miss=[];if(!c||isWalk(c))miss.push(['name',T_('Customer name (it is Walk-in)')]);if(!c||!phoneOk(c.phone))miss.push(['phone',c&&c.phone?T_('Phone number is not 8 digits'):T_('No phone number')]);
  if(!miss.length)return false;
  openSheet(`<h3>⚠️ ${T_('Before closing')}</h3><p class="hint">${T_('Without these the oil reminder reaches nobody.')}</p><div class="list">${miss.map(([k,t])=>`<div class="row"><div><b>${esc(t)}</b></div></div>`).join('')}</div>
   <button class="btn" id="ckfix">${T_('Fix now')}</button><button class="btn ghost" id="ckany">${T_('Close anyway')}</button>`,el=>{
   el.querySelector('#ckfix').onclick=()=>{closeSheet();jobFix(j,miss[0][0]);};
   el.querySelector('#ckany').onclick=()=>{closeSheet();S._ckOk=j.id;try{logJ(j,'Closed with missing: '+miss.map(x=>x[0]).join(', '));}catch(e){}go2();};});
  return true;}
(function(){const G=nameGate;nameGate=function(j,go2){if(G(j,go2))return true;return closeCheck(j,go2);};})();
