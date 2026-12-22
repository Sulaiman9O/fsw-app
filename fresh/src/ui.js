/* ---------- state + shell ---------- */
const S={user:null,r:'home',p:{},sheet:null,q:''};
const AUTO={
 profile:()=>DB.ws&&DB.ws.name&&DB.ws.phone,logo:()=>DB.ws&&DB.ws.logo,cur:()=>!!DB.ws,vat:()=>DB.ws&&DB.ws.vatDecided,invno:()=>DB.ws&&DB.ws.invStart,warranty:()=>DB.ws&&DB.ws.warranty,
 pay:()=>DB.ws&&DB.ws.pay&&DB.ws.pay.length,cred:()=>DB.ws&&DB.ws.credDays,owner:()=>DB.users.some(u=>u.role==='owner'),manager:()=>DB.users.some(u=>u.role==='manager'),worker:()=>DB.users.some(u=>u.role==='worker'),
 remind:()=>DB.ws&&DB.ws.remMonths,remmsg:()=>DB.ws&&(DB.ws.remMsg||(DB.ws.msgs&&DB.ws.msgs.remind)),backup:()=>DB.backups>=1,backup2:()=>DB.backups>=2,
 svc:()=>DB.ws&&DB.ws.svcReviewed,svcadd:()=>DB.services.some(s=>s.custom),pcat:()=>DB.pcats.length>0,oils:()=>DB.parts.some(p=>p.cat==='Engine oil'),filters:()=>DB.parts.some(p=>p.cat==='Oil filters'),
 pprice:()=>DB.parts.length&&DB.parts.every(p=>+p.price>0),pcost:()=>DB.parts.length&&DB.parts.every(p=>+p.cost>0),reorder:()=>DB.parts.some(p=>+p.reorder>0),vendors:()=>DB.vendors.length,po:()=>DB.pos.length,porec:()=>DB.pos.some(p=>p.status==='received'),
 canned:()=>DB.canned.length,insp:()=>DB.insp.length,expcat:()=>DB.ecats.length,exp:()=>DB.expenses.length,
 cust5:()=>DB.customers.length>=5,job1:()=>DB.jobs.length,est2job:()=>DB.jobs.some(j=>j.fromEst),inv1:()=>DB.jobs.some(isInvoiced),
 pay3:()=>new Set(DB.jobs.flatMap(j=>(j.pays||[]).map(p=>p.m))).size>=3,ret:()=>DB.jobs.some(j=>j.returned),outside:()=>DB.jobs.some(j=>(j.items||[]).some(i=>i.outside)),
 rem1:()=>DB.reminders.length,close1:()=>DB.closes.length,count1:()=>DB.counts.length
};
const stepKey=(w,i)=>w+'-'+i;
function stepDone(w,i,auto){if(DB.steps[stepKey(w,i)])return true;return !!(auto&&AUTO[auto]&&AUTO[auto]());}
function stepsProgress(){let d=0,t=0;STEPS.forEach(([w,,list])=>list.forEach(([,a],i)=>{t++;if(stepDone(w,i,a))d++;}));return [d,t];}

const NAV=[['home','i-home','Home'],['work','i-wrench','Work'],['cust','i-car','Customers'],['more','i-gear','More']];
const navOf=r=>({home:'home',search:'home',counter:'home',sale:'home',quote:'home',bugs:'more',work:'work',job:'work',newjob:'work',inv:'work',estv:'work',cust:'cust',custd:'cust'}[r]||'more');
/* screens with no fixed parent (quick price, debts, checks…) go back to where they were opened from */
let GO_BACK=false;
/* Back goes to the screen you came from: every move is kept in a short history. The four bottom tabs start a new history;
   forms you leave by saving (new car in) are not kept, so Back from the new job goes to where you started */
const NOHIST=new Set(['newjob']);
function go(r,p){S.hist=S.hist||[];if(S.r==='po'&&r!=='po'){S.poLeft=S.p&&S.p.id;S.poSnap=null;}if(!(S.r===r&&((S.p&&S.p.id)||'')===((p&&p.id)||'')))S.eye=0;/* profit hides again on any other screen */
  if(!GO_BACK){if(NAV.some(n=>n[0]===r)){S.hist=[];S.freshJ=null;}
    else if(S.r&&S.r!==r){if(!NOHIST.has(S.r))S.hist.push({r:S.r,p:S.p});const pid=p&&p.id;const i=S.hist.findIndex(h=>h.r===r&&((h.p&&h.p.id)||undefined)===(pid||undefined));if(i>=0)S.hist=S.hist.slice(0,i);}
    if(S.hist.length>40)S.hist=S.hist.slice(-40);}S.selJ=null;S.sel=null;if(r!=='newjob')S.pendQuote=null;try{closeQs();}catch(e){}S.r=r;S.p=p||{};S.sheet=null;closeSheet();if(!window.CapApp)try{history.pushState({r},'');}catch(e){}render();scrollTo(0,0);}
function back(){const parent={job:'work',newjob:'work',inv:'job',estv:'job',custd:'cust',part:'stock',po:'vendors',search:'home',list:'lists',menu:'lists',lists:'more',outw:'money',msgs:'more',audit:'more',news:'more',slow:'stock',stockval:'stock',stocktools:'stock'}[S.r];if(typeof snapClose==='function'&&snapClose())return true;if(document.getElementById('spov')){closeSelSearch();return true;}if(S.sheet){if(typeof S.sheetBack==='function'&&S.sheetBack())return true;if($('#sheet'))sheetLeave();else closeSheet();return true;}
  /* back first undoes what is open on this screen (strip, selection, undo bar) before leaving it */
  if(document.getElementById('qs')){try{closeQs();}catch(e){}return true;}
  if(S.selJ||S.sel){S.selJ=null;S.sel=null;render();return true;}
  if(S.r==='po'&&typeof poLeave==='function'&&poLeave())return true;
  {const ub=document.getElementById('undob');if(ub&&!ub.hidden){ub.hidden=true;}}
  if(S.r==='job'&&S.freshJ&&S.freshJ===S.p.id&&typeof freshJobAsk==='function'&&freshJobAsk())return true;
  if(S.r==='quote'&&S.quote&&(S.quote.vid||S.quote.car)&&typeof quoteBack==='function'){quoteBack();return true;}
  if(S.r==='pkgwiz'&&S.pw&&S.pw.step>0){try{if(window.pwKeep)window.pwKeep();}catch(e){}S.pw.step--;render();return true;}
  if(S.r==='stock'&&S.p.low){go('stock');return true;}if(S.r==='arc'&&S.p.k){go('arc');return true;}if(S.r==='svc'&&S.p.hid){go('svc');return true;}
  if(S.r==='quote')S.quote=null;
  const H=S.hist||[];while(H.length){const h=H.pop();if(h.r!==S.r&&routeOk(h.r)&&(h.r!=='job'||!h.p||!h.p.id||byId('jobs',h.p.id))){GO_BACK=true;try{go(h.r,h.p);}finally{GO_BACK=false;}return true;}}
  if(S.r==='inv'||S.r==='estv'){go('job',{id:S.p.id});return true;}
  if(parent){go(parent);return true;}if(S.r!=='home'){go(NAV.some(n=>n[0]===S.r)?'home':'more');return true;}return false;}
window.addEventListener('popstate',()=>{if(!back())try{history.pushState({},'');}catch(e){}});

function logoImg(cls){return DB.ws&&DB.ws.logo?`<img class="${cls}" src="${DB.ws.logo}" alt="">`:`<span class="${cls} wsmark">${esc(initials(DB.ws?DB.ws.name:'W'))}</span>`;}
/* the [data-go] taps of a screen part; also used when only a part of a screen is redrawn (2.45.1, search lists) */
function bindGo(m){m.querySelectorAll('[data-go]').forEach(b=>{if(!routeOk(b.dataset.go.split(':')[0]))b.remove();});
  m.querySelectorAll('[data-go]').forEach(b=>b.onclick=e=>{const pj=e&&e.target&&e.target.closest&&e.target.closest('[data-pj]');if(pj&&typeof jobPaySheet==='function'){e.stopPropagation();jobPaySheet(byId('jobs',pj.dataset.pj));return;}const [r,id]=b.dataset.go.split(':');go(r,id?{id}:{});});}
function render(){
  try{lookApply();langApply();}catch(e){}
  if(!DB.ws){renderOnboard();return;}
  if(!S.user){renderLogin();return;}
  ensureLists();
  const T={quote:'Quick price',checks:'Invoice checks',debts:'Debts',home:DB.ws.name,work:'Work',job:'Job',newjob:'New car in',inv:'Invoice',estv:'Estimate',cust:'Customers',custd:'Customer',stock:'Stock',part:'Part',vendors:'Suppliers',po:'Supplier order',svc:'Services',money:'Money',exp:'Expenses',close:'Daily close',count:'Daily count',reports:'Reports',setup:'Setup · 100 steps',settings:'Settings',users:'Users',more:'More',insp:'Inspections',canned:'Canned jobs',search:'Search',lists:'Lists',list:'Lists',menu:'More menu',outw:'Other workshops',msgs:'Messages',audit:'Activity log',news:'What\'s new',slow:'Slow parts',stockval:'Stock value',stocktools:'Stock tools'};
  const nb=NAV.filter(n=>routeOk(n[0])).map(([k,i,l])=>`<button class="navb" data-nav="${k}" ${navOf(S.r)===k?'aria-current="page"':''}><svg><use href="#${i}"/></svg>${l}</button>`).join('');
  $('#root').innerHTML=`<div class="shell">
   <header class="top">${logoImg('em')}<span class="t">${esc(T[S.r]||'')}</span><button class="synb" id="synb" data-synb hidden>⚠️ Not synced</button><button class="bugb" data-bug title="Something is wrong">🐞</button><div class="me"><span>${new Date().toLocaleDateString('en-GB',{weekday:'short',timeZone:'Asia/Muscat'})}<br>${fmtDs(now())}</span><span class="av me" style="background:${safeCol(S.user.color)}">${initials(S.user.name)}</span></div></header>
   <nav class="rail">${logoImg('em')}${nb}<span class="av me" style="background:${safeCol(S.user.color)}" data-logout title="Log out">${initials(S.user.name)}</span></nav>
   <main id="main"></main>
   <nav class="bottom"><div class="in">${nb}</div></nav></div>`;
  $$('[data-nav]').forEach(b=>b.onclick=()=>go(b.dataset.nav));
  $$('[data-logout]').forEach(b=>b.onclick=()=>{S.user=null;render();});
  $$('[data-bug]').forEach(b=>b.onclick=()=>bugSheet());
  $$('[data-synb]').forEach(b=>b.onclick=()=>{toast('This device is not synced. Check the internet. New cards here wait until it is back.');try{syncRelisten(10);}catch(e){}});try{syncBadge();}catch(e){}
  const m=$('#main');
  if(!routeOk(S.r)){toast('Not allowed for '+S.user.name);S.r='home';}
  (SCREENS[S.r]||SCREENS.home)(m);
  bindGo(m);
  m.querySelectorAll('[data-dpay]').forEach(b=>b.onclick=e=>{e.stopPropagation();const c=byId('customers',b.dataset.dpay);if(!c)return;const L=custDebt(c.id).list;if(L.length===1)jobPaySheet(L[0].j);else debtPaySheet(c);});
  m.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>back());
  m.querySelectorAll('[data-eye]').forEach(b=>b.onclick=e=>{e.stopPropagation();e.preventDefault();S.eye=showCost()?0:Date.now();render();});
  try{motionAfterRender(m);}catch(e){}
  try{attachPress(m);}catch(e){}
  try{autoPageSearch(m);}catch(e){}
}
/* search boxes: hide rows that do not match instead of drawing the screen again (drawing again resets the phone keyboard) */
function liveFilter(inp,sel,after){if(!inp)return;const run=()=>{const q=inp.value.trim().toLowerCase();S.p.q=inp.value;
  document.querySelectorAll(sel).forEach(r=>{const t=((r.dataset.s||'')+' '+r.textContent).toLowerCase();r.hidden=!!q&&!t.includes(q);});if(after)after(q);};
  inp.oninput=run;run();}
const head=(t,right='')=>`<div class="nh-head"><button class="nh-bk" data-back aria-label="Back">‹</button><b>${t}</b>${right?`<span class="hr">${right}</span>`:''}</div>`;
const sec=(t,r='')=>`<div class="ops-sec"><b>${t}</b><span>${r}</span></div>`;
const empty=(ic,t)=>`<div class="empty"><span style="font-size:2rem">${ic}</span><span>${t}</span></div>`;

/* ---------- sheets ---------- */
function openSheet(html,bind){const isNew=!$('#sheet');let el=$('#sheet');if(!el){el=document.createElement('div');el.id='sheet';el.className='sheet';document.body.appendChild(el);}
  el._snapX=null;el.innerHTML=`<div class="pnl">${html}<button class="btn ghost" data-close>Close</button></div>`;el.onclick=e=>{if(e.target===el)sheetLeave();};
  el.querySelector('[data-close]').onclick=sheetLeaveBtn;S.sheet=true;S.sheetBack=null;document.documentElement.classList.add('sheet-open');if(bind)bind(el);/* 2.43.4: a [data-go] button inside a sheet works too (closes the sheet, then opens the screen) — «Open the invoice» in Take payment did nothing */el.querySelectorAll('[data-go]').forEach(b=>{if(!b.onclick)b.onclick=()=>{const [r,id]=b.dataset.go.split(':');closeSheet();go(r,id?{id}:{});};});if(isNew)try{motionSheetIn(el);}catch(e){}
  el._touched=false;el._snap=sheetSnap(el);if(!el._lsn){el._lsn=1;['input','change','pointerdown','keydown'].forEach(ev=>el.addEventListener(ev,()=>{el._touched=true;},true));}
  try{autoListSearch(el);}catch(e){}
  if(S._forceDirty){el._snap='';el._touched=true;S._forceDirty=false;}
  setTimeout(()=>{if(!el._touched&&el.isConnected)el._snap=sheetSnap(el);},400);}
/* leaving a sheet that has a Save button with changes not saved: ask (Save / Don't save / Keep editing) */
function sheetSnap(el){try{return [...el.querySelectorAll('input,select,textarea,[aria-pressed]')].filter(x=>!x.closest('.leaveask')&&!x.closest('.nosnap')&&!x.classList.contains('srchbox')&&x.type!=='file').map(x=>x.matches('[aria-pressed]')?x.getAttribute('aria-pressed'):(x.type==='checkbox'||x.type==='radio')?x.checked:x.value).join('\u0001');}catch(e){return null;}}
function sheetSaveBtn(el){return [...el.querySelectorAll('.pnl button.btn:not(.ghost)')].find(b=>!b.disabled&&b.offsetParent!==null&&/^[\s✓✅💾]*(save|حفظ|احفظ)/i.test(b.textContent));}
function sheetLeave(){const el=$('#sheet');if(!el)return;if(el._skipAsk){closeSheet();return;}const ask=el.querySelector('.leaveask');if(ask){ask.remove();return;}
  /* not saving: run the sheet's own Close (it may tidy up, e.g. stop the camera), which comes back here and closes */
  const cb=el.querySelector('[data-close]');const discard=()=>{el._skipAsk=true;if(cb)cb.click();if(document.getElementById('sheet')===el)closeSheet();};
  const sb=sheetSaveBtn(el);if(!sb||el._snap==null||(sheetSnap(el)===el._snap&&!(el._snapX&&el._snapX()))){discard();return;}
  const box=document.createElement('div');box.className='leaveask';
  box.innerHTML=`<b>${T_('You changed something. Save it?')}</b><div class="in2"><button class="btn" data-la="s">${T_('Save')}</button><button class="btn ghost" data-la="d">${T_("Don't save")}</button></div><button class="lnk" data-la="k">${T_('Keep editing')}</button>`;
  el.querySelector('.pnl').appendChild(box);try{box.scrollIntoView({block:'end',behavior:'smooth'});}catch(e){}try{trail('leave-ask','');}catch(e){}
  box.querySelector('[data-la=s]').onclick=()=>{box.remove();sb.click();};box.querySelector('[data-la=d]').onclick=()=>{box.remove();discard();};box.querySelector('[data-la=k]').onclick=()=>box.remove();}
const sheetLeaveBtn=()=>sheetLeave();
/* ---------- search everywhere a list is long ---------- */
const SRCH_MIN=8;
const srchNorm=t=>String(t||'').toLowerCase().replace(/[\u064B-\u0652]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي');
const srchHit=(txt,q)=>{const w=srchNorm(q).trim().split(/\s+/).filter(Boolean);const t=srchNorm(txt);return w.every(x=>t.includes(x));};
/* a sheet with a long list of choices and no box to type in gets a search box on top of the list */
function autoListSearch(el){if(el.querySelector('input[type=text],input:not([type]),input[type=search],textarea'))return;
  el.querySelectorAll('.pnl .list').forEach(list=>{const rows=[...list.children].filter(r=>r.matches('button,.row,[role=button]'));if(rows.length<=SRCH_MIN||list.dataset.srch)return;list.dataset.srch=1;
    const q=document.createElement('input');q.className='field srchbox';q.placeholder='🔍 '+T_('Search…');q.autocomplete='off';list.parentNode.insertBefore(q,list);
    q.oninput=()=>{rows.forEach(r=>{r.style.display=srchHit(r.textContent,q.value)?'':'none';});};});}
/* a screen with a long list and no search box gets one (the words stay while the screen redraws) */
S.pq=S.pq||{};
const NOPGSRCH=['home','more','job','inv','estv','newjob','settings','setup','lists','menu','reports','money','close','inspj','inspr','counter','sale','quote','invstyle','stkset'];
function autoPageSearch(m){if(NOPGSRCH.includes(S.r))return;if(m.querySelector('input[type=text]:not(.qin),input:not([type]):not(.qin),input[type=search]'))return;
  const list=[...m.querySelectorAll('.list')].find(l=>[...l.children].filter(r=>r.matches('button,.row,[role=button],[data-go]')).length>SRCH_MIN+4);if(!list)return;
  const rows=[...list.children].filter(r=>r.matches('button,.row,[role=button],[data-go]'));const key=S.r;
  const q=document.createElement('input');q.className='field srchbox pgsrch';q.placeholder='🔍 '+T_('Search…');q.autocomplete='off';q.value=S.pq[key]||'';list.parentNode.insertBefore(q,list);
  const f=()=>{S.pq[key]=q.value;rows.forEach(r=>{r.style.display=srchHit(r.textContent,q.value)?'':'none';});};q.oninput=f;if(q.value)f();}
/* any drop-down with many choices opens as a list you can search */
function selSearch(sel){closeSelSearch();const opts=[...sel.options].map((o,i)=>({i,o})).filter(x=>!x.o.disabled&&!(x.o.value===''&&x.i===0&&sel.options.length>1&&/…|\.\.\.|choose|select|اختر|＋/i.test(x.o.textContent)));
  const head=sel.options[0]&&sel.options[0].value===''?sel.options[0].textContent:'';const lab=(sel.closest('label')&&sel.closest('label').childNodes[0]&&sel.closest('label').childNodes[0].textContent||'').trim()||head||T_('Choose');
  const ov=document.createElement('div');ov.id='spov';ov.className='sheet spov';
  ov.innerHTML=`<div class="pnl"><h3>${esc(lab.replace(/[＋…]/g,'').trim())}</h3><input class="field srchbox" id="spovq" placeholder="🔍 ${T_('Search…')}" autocomplete="off"><div class="list" id="spovl"></div><button class="btn ghost" id="spovx">${T_('Close')}</button></div>`;
  document.body.appendChild(ov);const box=ov.querySelector('#spovl'),q=ov.querySelector('#spovq');
  const draw=()=>{const R=opts.filter(x=>srchHit(x.o.textContent+' '+x.o.value+' '+(x.o.parentNode.label||''),q.value)).slice(0,150);
    box.innerHTML=R.map(x=>`<button class="row" data-si="${x.i}"><div><b>${esc(x.o.textContent)}</b>${x.o.parentNode.label?`<span>${esc(x.o.parentNode.label)}</span>`:''}</div><span class="v">${x.o.selected&&x.o.value!==''?'✓':'›'}</span></button>`).join('')||`<p class="hint">${T_('Nothing found.')}</p>`;
    box.querySelectorAll('[data-si]').forEach(b=>b.onclick=()=>{closeSelSearch();sel.selectedIndex=+b.dataset.si;sel.dispatchEvent(new Event('input',{bubbles:true}));sel.dispatchEvent(new Event('change',{bubbles:true}));});};
  q.oninput=draw;draw();ov.onclick=e=>{if(e.target===ov)closeSelSearch();};ov.querySelector('#spovx').onclick=closeSelSearch;setTimeout(()=>{try{q.focus();}catch(e){}},120);try{trail('sheet','🔍 '+lab);}catch(e){}}
function closeSelSearch(){const o=document.getElementById('spov');if(o)o.remove();}
const selBig=s=>s&&s.tagName==='SELECT'&&!s.disabled&&!s.multiple&&!s.dataset.nosearch&&s.options.length>SRCH_MIN;
['mousedown','pointerdown'].forEach(ev=>document.addEventListener(ev,e=>{const s=e.target&&e.target.closest&&e.target.closest('select');if(!selBig(s))return;e.preventDefault();e.stopPropagation();},true));
document.addEventListener('click',e=>{const s=e.target&&e.target.closest&&e.target.closest('select');if(!selBig(s))return;e.preventDefault();e.stopPropagation();s.blur();selSearch(s);},true);
document.addEventListener('keydown',e=>{const s=e.target;if(selBig(s)&&(e.key==='Enter'||e.key===' '||e.key==='ArrowDown')){e.preventDefault();selSearch(s);}},true);
function closeSheet(){const el=$('#sheet');if(el){try{el.querySelectorAll('video').forEach(v=>{const s=v.srcObject;if(s&&s.getTracks)s.getTracks().forEach(t=>t.stop());});}catch(e){}try{motionSheetOut(el);}catch(e){}el.remove();}S.sheet=null;S.sheetBack=null;document.documentElement.classList.remove('sheet-open');}
function confirmSheet(msg,yes,onYes){openSheet(`<h3>${msg}</h3><button class="btn" id="cfy">${yes}</button>`,el=>{let done=false;el.querySelector('#cfy').onclick=()=>{if(done)return;done=true;closeSheet();onYes();};});}

/* ---------- onboarding (first run) ---------- */
const OB={step:0,name:'',phone:'',addr:'',owner:'',pin:'',pin1:''};
function renderOnboard(){
  const st=OB;let body='';
  if(st.step===0)body=`<div class="brandline" data-notr>${window.SF_LOGO||"ShopFlo"}</div><div class="ob-hero"><span class="wsmark big">＋</span><h2>New workshop</h2><p>Set up in 2 minutes. You can change everything later.</p></div>
    <input class="field" id="obn" placeholder="Workshop name" value="${esc(st.name)}" autocomplete="off">
    <input class="field" id="obp" placeholder="Workshop phone" inputmode="tel" value="${esc(st.phone)}">
    <input class="field" id="oba" placeholder="Area / city (optional)" value="${esc(st.addr)}">
    <button class="btn" id="obnext">Next</button>
    ${typeof syncReady==='function'&&fbCfg()?`<div class="ob-or"><span>or</span></div><button class="btn ghost" id="objoin">☁️ I already have a workshop · Sign in</button><p class="hint ob-hint">For a second phone or tablet: sign in with the workshop account and everything comes from the online copy.</p>`:''}
    <div class="chips ob-lang" id="oblang" data-notr><button data-l="en" aria-pressed="${I18N.lang!=='ar'}">English</button><button data-l="ar" aria-pressed="${I18N.lang==='ar'}">العربية</button></div>`;
  else if(st.step===1)body=`<h2>Owner name</h2><p>This is you. You add workers later.</p><input class="field" id="obo" placeholder="Your name" value="${esc(st.owner)}" autocomplete="off"><button class="btn" id="obnext">Next</button>`;
  else body=`<h2>${st.step===2?'Choose your PIN (4 numbers)':'Enter the PIN again'}</h2>${dots(st.pin.length)}${pad()}<div class="err" id="err"></div>`;
  $('#root').innerHTML=`<div class="login"><div class="in">${body}</div></div>`;
  if(st.step===0){$$('#oblang [data-l]').forEach(b=>b.onclick=()=>{try{localStorage.setItem('ws_lang',b.dataset.l);}catch(e){}langApply();renderOnboard();});
    const jn=$('#objoin');if(jn)jn.onclick=joinSheet;
    $('#obnext').onclick=()=>{st.name=$('#obn').value.trim();st.phone=$('#obp').value.trim();st.addr=$('#oba').value.trim();if(!st.name){toast('Type the workshop name');return;}st.step=1;renderOnboard();};return;}
  if(st.step===1){$('#obnext').onclick=()=>{st.owner=$('#obo').value.trim()||'Owner';st.step=2;renderOnboard();};return;}
  bindPad(async k=>{
    if(k==='⌫')st.pin=st.pin.slice(0,-1);else if(st.pin.length<4)st.pin+=k;
    if(st.pin.length===4){
      if(st.step===2){st.pin1=st.pin;st.pin='';st.step=3;renderOnboard();return;}
      if(st.pin!==st.pin1){st.pin='';st.step=2;renderOnboard();$('#err').textContent='PINs did not match. Try again.';return;}
      DB.ws={name:st.name,phone:st.phone,addr:st.addr,logo:'',currency:'OMR',invStart:1001,nextInv:1001,nextJob:1,credDays:30,warranty:'',pay:['Cash','Card','Transfer','Credit'],vat:false,vatDecided:false,lang:(I18N.lang==='ar'?'ar':'en'),remMonths:6,remKm:7000,remMsg:'',svcReviewed:false,created:now()};
      DB.services=DEFAULT_SERVICES.map(([cat,name,a,b,tag])=>({id:uid('s'),cat,name,p:[a,b],tag:tag||''}));
      const u={id:uid('u'),name:st.owner,role:'owner',pin:await hashPin(st.pin),color:COLORS[0]};DB.users=[u];save();S.user=u;DB.seenNews=window.WS_VN||'';save();render();setTimeout(()=>showNewsPrompt(true),400);return;}
    renderOnboard();
  });
}
function pad(){return `<div class="pad">${[1,2,3,4,5,6,7,8,9,'',0,'⌫'].map(k=>k===''?'<span></span>':`<button class="key${k==='⌫'?' ghost':''}" data-k="${k}">${k}</button>`).join('')}</div>`;}
function dots(n){return `<div class="dots">${[0,1,2,3].map(i=>`<i class="${i<n?'on':''}"></i>`).join('')}</div>`;}
function bindPad(f){$$('.pad button').forEach(b=>b.onclick=()=>f(b.dataset.k));}

/* ---------- login ---------- */
let pick=null,pinBuf='';
const PINLOCK=(()=>{try{return Object.assign({n:0,until:0,r:0},JSON.parse(localStorage.getItem('ws_pinlock')||'{}'));}catch(e){return {n:0,until:0,r:0};}})();
function pinLockSave(){try{localStorage.setItem('ws_pinlock',JSON.stringify(PINLOCK));}catch(e){}}
function renderLogin(){
  const us=DB.users;if(us.length===1&&!pick)pick=us[0].id;
  $('#root').innerHTML=`<div class="login"><div class="in"><div class="brandline" data-notr>${window.SF_LOGO||"ShopFlo"}</div>${DB.ws.logo?`<img class="logo" src="${DB.ws.logo}" alt="">`:`<div class="ob-hero"><span class="wsmark big">${esc(initials(DB.ws.name))}</span><h2 style="font:400 1.5rem var(--f-brand)">${esc(DB.ws.name)}</h2></div>`}
   <h2>Who is working today?</h2>
   <div class="people">${us.map(u=>`<button class="person${pick===u.id?' sel':''}" data-u="${u.id}"><span class="av" style="${pick===u.id?'':'background:'+safeCol(u.color)}">${initials(u.name)}</span>${esc(u.name)}<small>${ROLE[u.role]}</small></button>`).join('')}</div>
   ${pick?dots(pinBuf.length)+pad():'<p>Tap your name</p>'}<div class="err" id="err"></div></div></div>`;
  $$('.person').forEach(b=>b.onclick=()=>{pick=b.dataset.u;pinBuf='';renderLogin();});
  bindPad(async k=>{if(k==='⌫')pinBuf=pinBuf.slice(0,-1);else if(pinBuf.length<4)pinBuf+=k;
    if(pinBuf.length===4){if(PINLOCK.until>Date.now()){pinBuf='';renderLogin();$('#err').textContent=T_('Too many wrong PINs. Wait '+Math.ceil((PINLOCK.until-Date.now())/1000)+' seconds.');return;}const u=DB.users.find(x=>x.id===pick);const h=await hashPin(pinBuf);pinBuf='';if(u&&u.pin===h){PINLOCK.n=0;PINLOCK.r=0;pinLockSave();S.user=u;audit('login','Logged in');save();S.r='home';render();setTimeout(showNewsPrompt,500);return;}{const S0=S.user;S.user={name:(u&&u.name)||'?'};audit('fail','Wrong PIN for '+((u&&u.name)||'?'));S.user=S0;save();PINLOCK.n++;if(PINLOCK.n>=5){PINLOCK.n=0;PINLOCK.r=Math.min(6,(PINLOCK.r||0)+1);PINLOCK.until=Date.now()+30000*Math.pow(2,PINLOCK.r-1);}pinLockSave();}renderLogin();$('#err').textContent='Wrong PIN. Try again.';try{motionShake(document.querySelector('.dots'));}catch(e){}return;}
    renderLogin();});
}
/* the number pad (PIN) also takes the computer keyboard: digits (also Arabic ٠-٩), Backspace; ignored while typing in a field */
document.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;
  const pads=[...document.querySelectorAll('.pad')].filter(p=>p.offsetParent);const pd=pads[pads.length-1];if(!pd)return;
  let k=e.key;const ai='٠١٢٣٤٥٦٧٨٩'.indexOf(k);if(ai>=0)k=String(ai);if(k==='Backspace'||k==='Delete')k='⌫';
  const b=[...pd.querySelectorAll('button[data-k]')].find(x=>x.dataset.k===k);if(!b)return;e.preventDefault();b.classList.add('kb-hit');setTimeout(()=>b.classList.remove('kb-hit'),120);b.click();});

/* CAMERA RULE (2.30.2) — every live camera view in the app uses camView() inside a box with class "camv", and camLive() on its <video>. (2.42.9) In a sheet, wrap that box in <div class="vswrap"> — in the sheet's grid a box sized by aspect-ratio can cover what is under it when the screen gets shorter (keyboard).
   No grey ▶ poster from the WebView, no black flash: a dark box with a spinner and "Opening the camera…" until the first frame, then a soft fade-in.
   Any NEW screen that opens the camera must use these two, not a bare <video>. */
const CAM_POSTER='data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
function camView(id){return `<video id="${id}" playsinline muted autoplay poster="${CAM_POSTER}"></video><div class="scwait"><i></i><span>${T_('Opening the camera…')}</span></div>`;}
function camLive(v){if(!v)return;const on=()=>{const b=v.closest('.camv');if(b)b.classList.add('live');};v.addEventListener('playing',on);if(!v.paused&&v.readyState>2)on();}
function camWait(v){const b=v&&v.closest('.camv');if(b)b.classList.remove('live');}
