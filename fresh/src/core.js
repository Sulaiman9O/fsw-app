/* ---------- core: storage, helpers ---------- */
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const f3=n=>(Math.round((+n||0)*1000)/1000).toFixed(3);
const NF0=new Intl.NumberFormat('en-US');const kmf=n=>NF0.format(+n||0);
const uid=p=>(p||'x')+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const now=()=>Date.now();
/* date formatters are made once: making one is slow, and lists format hundreds of dates */
const DTF=o=>new Intl.DateTimeFormat(o[0],Object.assign({timeZone:'Asia/Muscat'},o[1]));const F_DK=DTF(['en-CA',{year:'numeric',month:'2-digit',day:'2-digit'}]),F_D=DTF(['en-GB',{day:'numeric',month:'short',year:'numeric'}]),F_DS=DTF(['en-GB',{day:'numeric',month:'short'}]),F_HM=DTF(['en-GB',{hour:'2-digit',minute:'2-digit'}]);
const tOk=t=>{const n=typeof t==='number'?t:(t==null||t===''?NaN:+new Date(t));return isFinite(n)?n:null;};
const dayKey=t=>{const n=tOk(t);return n==null?'':F_DK.format(n);};
const today=()=>dayKey(now());
const fmtD=t=>{const n=tOk(t);return n==null?'':F_D.format(n);};
const fmtDs=t=>{const n=tOk(t);return n==null?'':F_DS.format(n);};
const hm=t=>{const n=tOk(t);return n==null?'':F_HM.format(n);};
/* 2.42.9: «opened 13:20» had no day and no AM/PM — the job/estimate head now says «opened today 1:20 PM» or «opened 21 Nov 1:20 PM» (Arabic: «فُتح اليوم 1:20 م») */
const F_H12=DTF(['en-US',{hour:'numeric',minute:'2-digit',hour12:true}]),F_H12A=DTF(['ar-OM-u-nu-latn',{hour:'numeric',minute:'2-digit',hour12:true}]),F_DSA=DTF(['ar-OM-u-nu-latn',{day:'numeric',month:'short'}]);
const h12=t=>{const n=tOk(t);if(n==null)return '';const ar=typeof langPref==='function'&&langPref()==='ar';return (ar?F_H12A:F_H12).format(n);};
const dayH12=t=>{const n=tOk(t);if(n==null)return '';const ar=typeof langPref==='function'&&langPref()==='ar';const d=F_DK.format(n)===F_DK.format(Date.now())?(ar?'اليوم':'today'):(ar?F_DSA:F_DS).format(n);return d+' '+h12(n);};
const ago=t=>{const d=Math.floor((now()-t)/864e5);return d<=0?'today':d===1?'1 day':d+' days';};
/* numbers typed with an Arabic keyboard: ٠-٩ / ۰-۹ digits and ٫ decimal point */
const isCreditM=m=>/^(credit|on credit|آجل|اجل|دين)$/i.test(String(m||'').trim());
const digEn=v=>String(v==null?'':v).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const num=v=>{const s=digEn(v).replace(/٫/g,'.').replace(/[٬,]/g,'');const n=parseFloat(s.replace(/[^\d.\-]/g,''));return isNaN(n)?0:n;};
const waNum=t=>{let d=(t||'').replace(/\D/g,'');if(d.length===8)d='968'+d;return d;};
async function hashPin(pin){try{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('ws:'+pin));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');}catch(e){return 'p:'+pin;}}
let tt;function toast(s){let t=$('#toast');if(!t){t=document.createElement('div');t.className='toast';t.id='toast';t.hidden=true;document.body.appendChild(t);}t.textContent=s;const was=t.hidden;t.hidden=false;if(was&&window.motionOn&&motionOn())gsap.fromTo(t,{y:20,opacity:0},{y:0,opacity:1,duration:.25,ease:'power2.out',clearProps:'transform,opacity'});clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,2400);}
const KEY='ws_db_v1';
function blankDB(){return {v:1,brandImg:[],pkgs:[],photos:[],bugs:[],msglog:[],ws:null,users:[],services:[],pcats:DEFAULT_PART_CATS.slice(),ecats:DEFAULT_EXP_CATS.slice(),parts:[],vendors:[],pos:[],customers:[],vehicles:[],jobs:[],reminders:[],expenses:[],closes:[],counts:[],steps:{},canned:[],insp:JSON.parse(JSON.stringify(DEFAULT_INSP)),backups:0,openingCash:0,arc:[]};}
let DB=(()=>{try{const s=localStorage.getItem(KEY);if(s)return Object.assign(blankDB(),JSON.parse(s));}catch(e){}return blankDB();})();
const COLORS=['#ee3a39','#2a78d6','#1f8f4e','#f27b21','#8b5cf6','#0ea5a4','#c2410c'];
const safeCol=c=>/^#[0-9a-f]{3,8}$/i.test(String(c||''))?c:'#888';
const initials=n=>String(n||'?').trim().split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();
const ROLE={owner:'Owner',manager:'Manager',worker:'Employee'};
const PERMS=[
 ['jobs','Work','Open jobs and estimates, add services and parts',1,1],
 ['cust','Customers','Customers, cars and reminders',1,1],
 ['invoice','Invoices','Make invoices, take payments, return invoices',1,1],
 ['discount','Discounts','Give discounts and lower prices',0,1],
 ['money','Money','Money page: amounts due and today',0,1],
 ['exp','Expenses','See and add expenses',0,1],
 ['close','Daily close','Count the cash drawer',0,1],
 ['reports','Reports','Sales and top items',0,1],
 ['cost','Costs & profit','See cost prices and profit',0,0],
 ['stock','Stock','Parts and stock',1,1],
 ['checks','Invoice checks','Warnings about wrong items on job cards',1,1],
 ['vendors','Suppliers','Suppliers and supplier orders',1,1],
 ['count','Daily count','Count 5 parts a day',1,1],
 ['svcEdit','Services','Change services, groups and prices',0,0],
 ['del','Delete','Delete jobs, parts, orders',0,0],
 ['settings','Settings','Settings, lists, messages and users',0,0]];
const roleDef=(role,k)=>{if(role==='owner')return true;const p=PERMS.find(x=>x[0]===k);return !!(p&&p[role==='manager'?4:3]);};
function permOf(u,k){if(!u)return false;if(u.role==='owner')return true;if(u.perm&&k in u.perm)return !!u.perm[k];return roleDef(u.role,k);}
const perm=k=>permOf(S.user,k);
/* 2.45.1 (22 Dec 2026): costIn = may TYPE a cost (part page, supplier orders, receiving) — every user, the owner enters invoices through the workers; profit per job still needs cost */
const can={costIn:()=>!!S.user||perm('cost'),cost:()=>perm('cost'),discount:()=>perm('discount'),money:()=>perm('money'),del:()=>perm('del'),settings:()=>perm('settings'),invoice:()=>perm('invoice')};
const ROUTE_P={counter:'jobs',stkset:'settings',sale:'invoice',invstyle:'settings',inspj:'jobs',inspr:'jobs',pkgs:'settings',pkgwiz:'settings',pkg:'settings',quote:'jobs',checks:'checks',debts:'money',work:'jobs',job:'jobs',newjob:'jobs',inv:'jobs',cust:'cust',custd:'cust',money:'money',outw:'money',exp:'exp',close:'close',reports:'reports',stock:'stock',part:'stock',vendors:'vendors',po:'vendors',count:'count',settings:'settings',users:'settings',lists:'settings',menu:'settings',msgs:'settings',audit:'settings',slow:'stock',stockval:'cost',stocktools:'settings',arc:'settings'};
const routeOk=r=>!ROUTE_P[r]||perm(ROUTE_P[r]);
/* lookups */
const byId=(list,id)=>DB[list].find(x=>x.id===id);
const custOf=j=>byId('customers',j.cust)||{};
const vehOf=j=>byId('vehicles',j.veh)||{};
const carName=v=>v?[v.make,v.model,v.year].filter(Boolean).join(' '):'';
/* job maths */
function jobTotals(j){let parts=0,labour=0,cost=0,passOut=0,owe=0;const ow={};(j.items||[]).forEach(it=>{if(it.pend)return;const q=+it.q||0,a=q*(+it.p||0);if(it.k==='part'){parts+=a;if(!it.custPart)cost+=q*(+it.cost||0);}else{labour+=a;/* 9 Dec 2026: a service done outside costs what we paid */if(it.outside)cost+=q*(+it.cost||0);}
    const o=it.out;if(o&&o.who){let x=0;if(o.mode==='pass'){passOut+=a;x=a;}else if(o.mode==='share'){x=Math.max(0,a-q*(+o.amt||0));cost+=x;}else{x=q*(+o.amt||0);cost+=x;}owe+=x;ow[o.who]=(ow[o.who]||0)+x;}});
  const R3_=x=>Math.round(x*1000)/1000;parts=R3_(parts);labour=R3_(labour);cost=R3_(cost);const sub=R3_(parts+labour);/* discount on everything, or on the labour only (j.discOn='labour') */const dBase=j.discOn==='labour'?labour:sub;let disc=+j.disc||0;if(j.discPct)disc=dBase*(+j.discPct)/100;disc=R3_(Math.min(disc,dBase));const total=R3_(Math.max(0,sub-disc));const paid=(j.pays||[]).reduce((a,p)=>a+(isCreditM(p.m)?0:(+p.amt||0)),0);const sales=Math.max(0,total-passOut);
  const R3=x=>Math.round(x*1000)/1000;let due=R3(Math.max(0,R3(total)-R3(paid)));if(due<0.001)due=0;   /* money is kept to the baisa: no 0.0005 debts, the same total on every screen */
  /* written off (from the previous system): the rest is not owed any more, and it is not money in */
  const wo=j.wo?Math.min(due,R3(+j.wo.amt||0)):0;if(wo)due=R3(due-wo);
  return {parts,labour,sub,disc,total,paid,due,wo,cost,passOut,owe,ow,sales,profit:sales-cost};}
const STAGE={estimate:['Estimate','#8b7bff'],new:['New','var(--st-new)'],work:['Working','var(--st-work)'],ready:['Ready','var(--ok)'],done:['Done','var(--dim)']};
const isInvoiced=j=>!!(j.inv&&!j.inv.void&&j.stage!=='estimate');   /* 2.42.9: an estimate is never an invoice or a debt — before 2.42.3 its bar said «Invoice & pay», so one old estimate (#1058) got invoice #1042 and showed in «Not paid yet» */
const openJobs=()=>DB.jobs.filter(j=>j.stage!=='done'&&j.stage!=='estimate');
/* a recent estimate waiting for this car (not older than 45 days) */
/* 2.42.2: the same car can be saved twice (e.g. «camry 27084» by the worker and «Camry 27084 R4» under the customer):
   an estimate on the other copy counts too — same VIN, or same plate number and make (letters missing on one side is OK) */
const plKey=p=>{const s=String(p||'').toUpperCase().replace(/\bOM\b/g,'');const ns=(s.match(/\d+/g)||[]).sort((a,b)=>b.length-a.length);return {n:ns[0]||'',l:(s.match(/[A-Z]+/g)||[]).join('')};};
function sameCar(a,b){if(!a||!b)return false;if(a.id===b.id)return true;const va=String(a.vin||'').toUpperCase().replace(/[^A-Z0-9]/g,''),vb=String(b.vin||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(va.length===17&&va===vb)return true;const pa=plKey(a.plate),pb=plKey(b.plate);if(!pa.n||pa.n.length<3||pa.n!==pb.n)return false;
  if(pa.l&&pb.l&&pa.l!==pb.l)return false;return !!a.make&&String(a.make).trim().toLowerCase()===String(b.make||'').trim().toLowerCase();}
/* 2.42.3: cars whose odometer counts MILES (old US imports). Their readings are kept as the car shows them (miles);
   only the label says «mi», and every «after X km» interval (oil 10,000 km…) becomes miles for them (÷1.609, to 100). */
const MI=1.609344;const isMi=v=>!!(v&&v.odo==='mi');const odoU=v=>isMi(v)?'mi':'km';const odoAr=v=>isMi(v)?'ميل':'كم';
const kmU=(n,v)=>kmf(n)+' '+odoU(v);const intU=(km,v)=>isMi(v)&&km?Math.max(100,Math.round(km/MI/100)*100):(+km||0);
const estOf=v=>v&&v.id?DB.jobs.filter(j=>j.stage==='estimate'&&!isInvoiced(j)&&Date.now()-(+j.t||0)<45*864e5&&(j.veh===v.id||sameCar(byId('vehicles',j.veh),v))).sort((a,b)=>(b.veh===v.id)-(a.veh===v.id)||b.t-a.t)[0]||null:null;
const estRecent=j=>j.stage==='estimate'&&Date.now()-(+j.t||0)<14*864e5;
/* 2.42.7: estimates with nothing changed for 30 days leave the lists (not deleted: search and the car's page still find them) */
const lastTouch=j=>Math.max(+j.t||0,...(j.log||[]).map(l=>+(l&&l[0])||0));
const estOld=j=>j.stage==='estimate'&&Date.now()-lastTouch(j)>30*864e5;
/* agreed from the other saved copy of the same car: the job goes on the car and customer that were picked now */
function estAgree(e,v){if(v&&v.id&&e.veh!==v.id){const was=carName(byId('vehicles',e.veh)||{})+' · '+((byId('customers',e.cust)||{}).name||'');e.veh=v.id;if(v.cust)e.cust=v.cust;try{logJ(e,'Moved from '+was);}catch(x){}}e.stage='new';e.fromEst=true;e.t=now();try{logJ(e,'Customer agreed');}catch(x){}save();toast(T_('Estimate')+' #'+e.no+' → '+T_('job card'));go('job',{id:e.id});}
/* opening a new card for a car that has an estimate: use the estimate instead? */
function estGuard(v,goNew){const e=estOf(v);if(!e){goNew();return;}
  openSheet(`<h3>📋 ${T_('This car has an estimate')} #${e.no}</h3><p class="hint">${(e.items||[]).length} ${T_('items')} · ${f3(jobTotals(e).total)} · ${fmtD(e.t)}</p>
   <button class="btn" id="egu">✅ ${T_('Customer agreed · use this estimate')}</button><button class="btn ghost" id="egn">＋ ${T_('New job card (keep the estimate)')}</button>`,el=>{
   el.querySelector('#egu').onclick=()=>{closeSheet();estAgree(e,v);};el.querySelector('#egn').onclick=()=>{closeSheet();goNew();};});}
/* what a customer still owes: unpaid invoices, oldest first */
/* jobs per customer, built once and dropped after this moment or on the next save: lists of all customers no longer scan every job per customer */
let JBC=null;function jobsOfCust(cid){if(!JBC||JBC.src!==DB.jobs||JBC.n!==DB.jobs.length){JBC={src:DB.jobs,n:DB.jobs.length,m:new Map()};DB.jobs.forEach(j=>{const a=JBC.m.get(j.cust);a?a.push(j):JBC.m.set(j.cust,[j]);});setTimeout(()=>{JBC=null;},0);}return JBC.m.get(cid)||[];}
function custDebt(cid){const t=now();const list=jobsOfCust(cid).filter(j=>isInvoiced(j)&&!j.returned).map(j=>({j,due:jobTotals(j).due,days:Math.max(0,Math.floor((t-(j.inv.t||j.t))/864e5))})).filter(x=>x.due>0).sort((a,b)=>(a.j.inv.t||a.j.t)-(b.j.inv.t||b.j.t));
  return {due:list.reduce((a,x)=>a+x.due,0),list};}
/* cost and profit stay hidden at the counter; the owner taps 👁 to see them for 2 minutes */
const showCost=()=>can.cost()&&!!S.eye&&Date.now()-S.eye<120000;
function eyeBtn(){return can.cost()?`<button class="eyeb${showCost()?' on':''}" data-eye title="Profit">${showCost()?'🙈':'👁'}</button>`:'';}
const dueInvoices=()=>DB.jobs.filter(j=>isInvoiced(j)&&!j.returned&&jobTotals(j).due>0);
const totalDue=()=>Math.round(dueInvoices().reduce((a,j)=>a+jobTotals(j).due,0)*1000)/1000;
const lowParts=()=>DB.parts.filter(p=>isDrum(p)?drumLow(p):!p.replacedBy&&(+p.reorder||0)>0&&(+p.stock||0)<=(+p.reorder||0));   /* 2.45.0: drums by days of use · 2.45.1: a part replaced by a new number is not ordered */   /* 2.45.0: drums by days of use */
