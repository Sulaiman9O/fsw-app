/* ---------- ONLINE SYNC (Firebase): every phone that signs in with the workshop account shares the same data.
   Each customer, car, job, part… is its own online record. A change on one phone is sent within seconds and
   shows on the others. Without internet the app keeps working and sends the changes when the internet is back. ---------- */
const FB_CONFIG={apiKey:"AIzaSyA_j9-62srvQvpUn7XDUGDRfVrwpIwpxC0",authDomain:"fsw-workshop-7e4ab.firebaseapp.com",projectId:"fsw-workshop-7e4ab",storageBucket:"fsw-workshop-7e4ab.firebasestorage.app",messagingSenderId:"851513368367",appId:"1:851513368367:web:764883bc15828373388bda"}; /* public app settings, not a password; the data is protected by Firestore rules */
const fbCfg=()=>window.__FB_TEST_CFG||FB_CONFIG;
const SYNC={on:false,user:null,unsub:[],last:null,dev:'',timer:0,busy:false,uiDirty:false,status:'off',err:'',pushQ:Promise.resolve(),got:0,sent:0,lastAt:0};
const syncReady=()=>!!(fbCfg()&&window.firebase&&firebase.initializeApp);
function syncDev(){if(SYNC.dev)return SYNC.dev;try{SYNC.dev=localStorage.getItem('ws_dev')||'';if(!SYNC.dev){SYNC.dev='d'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);localStorage.setItem('ws_dev',SYNC.dev);}}catch(e){SYNC.dev='d'+Math.random().toString(36).slice(2,9);}return SYNC.dev;}
let FBA=null,FBS=null;
function fbInit(){if(!syncReady())return false;if(FBA)return true;
  try{firebase.initializeApp(fbCfg());FBA=firebase.auth();FBS=firebase.firestore();
    /* no online-copy cache on the phone: the app's own locked database already keeps everything. Remove an old cache once. */
    SYNC.ready=Promise.resolve();try{if(localStorage.getItem('ws_fbc0')!=='1'&&FBS.clearPersistence)SYNC.ready=FBS.clearPersistence().then(()=>{try{localStorage.setItem('ws_fbc0','1');}catch(e){}}).catch(()=>{});}catch(e){}
    FBA.onAuthStateChanged(u=>{SYNC.user=u;if(u&&localStorage.getItem('ws_sync')==='1')syncStart();else syncStop();try{if(S.r==='settings')render();}catch(e){}});return true;}
  catch(e){SYNC.err=String(e&&e.message||e);return false;}}
/* each workshop account has its own space: ws/{account id}. Selling = each workshop signs in with its own account */
const wsRef=()=>FBS.collection('ws').doc(SYNC.user.uid);
const recDocId=key=>encodeURIComponent(key).replace(/\./g,'%2E').slice(0,1400);
/* ---- local → online ---- */
function syncSnap(){return snapshot();}
function syncPush(){if(!SYNC.on||!SYNC.user)return;clearTimeout(SYNC.timer);SYNC.timer=setTimeout(syncPushNow,400);}
/* while the app is starting, nothing is sent until it has (1) its "last sent" copy and (2) what other devices changed meanwhile.
   Sending earlier compared against nothing = sent EVERY record, with the copies this device had before catching up:
   older copies went over newer ones made on other devices (lines of a job came back old). */
async function commitT(bt){let to;const t=new Promise((_,no)=>{to=setTimeout(()=>no(new Error('send timeout')),SYNC.commitMs||25000);});try{await Promise.race([bt.commit(),t]);}finally{clearTimeout(to);}}
function syncPushNow(){if(!SYNC.on)return SYNC.pushQ;if(SYNC.status==='starting'&&!SYNC.startSend)return SYNC.pushQ;SYNC.pushQ=SYNC.pushQ.then(async()=>{const a=SYNC.last,b=syncSnap();const ops=[];
    b.kv.forEach((v,k)=>{if(!a||a.kv.get(k)!==v)ops.push(['kv',k,v]);});if(a)a.kv.forEach((v,k)=>{if(!b.kv.has(k))ops.push(['kv',k,null]);});
    b.rec.forEach((v,k)=>{if(!a||a.rec.get(k)!==v)ops.push(['rec',k,v]);});if(a)a.rec.forEach((v,k)=>{if(!b.rec.has(k))ops.push(['rec',k,null]);});
    /* Firestore refuses a document over 1 MiB: keep it here, tell the owner, and still send everything else */
    const big=[];for(let i=ops.length-1;i>=0;i--){const o=ops[i];if((o[2]?o[2].length:0)+o[1].length>9e5){big.push(o[1].split('\u0001')[0]);ops.splice(i,1);}}
    SYNC.big=big;if(!ops.length){if(big.length){SYNC.status='err';SYNC.err='Too large to send online: '+big.join(', ');}return;}const ts=firebase.firestore.FieldValue.serverTimestamp(),d=syncDev();
    /* one send holds at most 400 changes and about 4 MB (Firebase refuses a send over 10 MB: hundreds of car pictures at once) */
    const groups=[];let g=[],sz=0;ops.forEach(o=>{const n=(o[2]?o[2].length:0)+o[1].length+64;if(g.length&&(g.length>=400||sz+n>4e6)){groups.push(g);g=[];sz=0;}g.push(o);sz+=n;});if(g.length)groups.push(g);
    /* remember only what was really sent, part by part. Replacing the whole "last sent" copy with this device's snapshot would
       forget changes that came in from other devices while sending, and send their older copy back over newer ones. */
    if(!SYNC.last)SYNC.last={kv:new Map(),rec:new Map()};let sent=0;
    try{for(const G of groups){const bt=FBS.batch();G.forEach(([t,k,v])=>{const ref=wsRef().collection(t).doc(recDocId(k));bt.set(ref,v==null?{k,del:true,t:ts,d}:{k,v,t:ts,d});});await commitT(bt);
        G.forEach(([t,k,v])=>{const m=t==='rec'?SYNC.last.rec:SYNC.last.kv;if(v==null)m.delete(k);else m.set(k,v);if(SYNC.base)delete SYNC.base[k];});sent+=G.length;}
      if(big.length){SYNC.status='err';SYNC.err='Too large to send online: '+big.join(', ');}else SYNC.status='ok';}
    catch(e){SYNC.status='err';SYNC.err=String(e&&e.message||e);trail('SYNC-ERR','send: '+SYNC.err);
      /* a send that never answers (seen on a phone after the camera: 2 hours, every later change stuck behind it):
         reset the connection and send again; the same values twice do no harm */
      if(/send timeout/.test(SYNC.err)){try{await FBS.disableNetwork();await FBS.enableNetwork();}catch(x){}setTimeout(()=>{try{syncPush();}catch(x){}},3000);}}
    if(sent){syncSaveLast();if(SYNC.base)baseSave();SYNC.sent+=sent;SYNC.lastAt=Date.now();trail('sync','sent '+sent);}}).catch(()=>{});return SYNC.pushQ;}
/* ---- online → local ---- */
/* the same record changed here (not sent yet) and on another device: join the two instead of dropping one.
   Stock: the other device's movements + this device's own (per-device totals). Jobs: payments, items and history from both. */
const STAGE_N={estimate:0,new:1,work:2,ready:3,done:4};
/* three-way merge: B = the copy both devices last agreed on. A line changed here is one removed + one added, so it is not doubled;
   a line removed on the other device is not brought back; fields changed here (discount, price, km…) are kept. */
const J_=x=>JSON.stringify(x);
function m3list(B,L,R){const cnt=a=>{const m=new Map();(a||[]).forEach(x=>{const k=J_(x);m.set(k,(m.get(k)||0)+1);});return m;};const b=cnt(B),l=cnt(L),rm=new Map(),add=new Map(),out=[];
  b.forEach((n,k)=>{const d=n-(l.get(k)||0);if(d>0)rm.set(k,d);});l.forEach((n,k)=>{const d=n-(b.get(k)||0);if(d>0)add.set(k,d);});
  (R||[]).forEach(x=>{const k=J_(x),d=rm.get(k)||0;if(d>0){rm.set(k,d-1);return;}out.push(x);});(L||[]).forEach(x=>{const k=J_(x),d=add.get(k)||0;if(d>0){add.set(k,d-1);out.push(x);}});return out;}
function m3obj(B,L,R,skip){const o=Object.assign({},R);new Set([...Object.keys(L),...Object.keys(B)]).forEach(f=>{if(skip.includes(f)||J_(L[f])===J_(B[f]))return;
    if(f==='notes'&&J_(R[f])!==J_(B[f])&&R[f]&&L[f]&&R[f]!==L[f]){o[f]=R[f]+'\n'+L[f];return;}if(L[f]===undefined)delete o[f];else o[f]=L[f];});return o;}
function recMerge(c,L,R,B){const me=syncDev(),key=x=>JSON.stringify(x);
  if(B&&c==='jobs'){const o=m3obj(B,L,R,['items','pays','log']);o.items=m3list(B.items,L.items,R.items);o.pays=m3list(B.pays,L.pays,R.pays).sort((a,b)=>(a.t||0)-(b.t||0));
    const s=new Set((R.log||[]).map(key));o.log=(R.log||[]).concat((L.log||[]).filter(x=>!s.has(key(x)))).sort((a,b)=>((a&&a[0])||0)-((b&&b[0])||0));if((STAGE_N[R.stage]||0)>(STAGE_N[o.stage]||0)&&J_(L.stage)===J_(B.stage))o.stage=R.stage;return o;}
  if(B&&c==='parts'){const o=m3obj(B,L,R,['stock','sd']);o.sd=Object.assign({},R.sd||{});const ls=(L.sd||{})[me];if(ls!=null)o.sd[me]=ls;o.stock=r2((+R.stock||0)+((+L.stock||0)-(+B.stock||0)));return o;}
  if(c==='parts'){const o=Object.assign({},R);const ls=(L.sd||{})[me]||0,rs=(R.sd||{})[me]||0;o.sd=Object.assign({},R.sd||{});if(ls)o.sd[me]=ls;o.stock=r2((+R.stock||0)+(ls-rs));return o;}
  if(c==='jobs'){const o=Object.assign({},R);const uni=(a,b)=>{const s=new Set((a||[]).map(key));return (a||[]).concat((b||[]).filter(x=>!s.has(key(x))));};
    o.pays=uni(R.pays,L.pays).sort((a,b)=>(a.t||0)-(b.t||0));o.log=uni(R.log,L.log).sort((a,b)=>((a&&a[0])||0)-((b&&b[0])||0));
    const ri=new Set((R.items||[]).map(key)),add=(L.items||[]).filter(x=>!ri.has(key(x)));o.items=(R.items||[]).concat(add);
    if(!o.inv&&L.inv)o.inv=L.inv;if((STAGE_N[L.stage]||0)>(STAGE_N[R.stage]||0))o.stage=L.stage;if(L.notes&&L.notes!==R.notes)o.notes=R.notes?R.notes+'\n'+L.notes:L.notes;
    if(add.length||(L.pays||[]).length!==(R.pays||[]).length)o.log=(o.log||[]).concat([[now(),'Joined changes from two devices']]);return o;}
  return null;}
SYNC.base={};const baseSave=()=>{try{localStorage.setItem('ws_sync_base',JSON.stringify(SYNC.base));}catch(e){}};
function syncBaseCap(){if(!SYNC.last)return;let ch=0;MERGE_C.forEach(c=>(DB[c]||[]).forEach(x=>{const k=c+'\u0001'+String(x.id||x._k);if(SYNC.base[k]!==undefined)return;const b=SYNC.last.rec.get(k);
    if(b===undefined||b==='\u0000old'||b==='\u0000gone')return;if(b!==JSON.stringify(x)){SYNC.base[k]=b;ch=1;}}));if(ch)baseSave();}
function localDirty(t,k){if(!SYNC.last||t!=='rec')return false;const b=SYNC.last.rec.get(k);if(b===undefined)return false;const [c,id]=k.split('\u0001');const x=(DB[c]||[]).find(x=>String(x.id||x._k)===id);if(!x)return false;return b==='\u0000old'||b!==JSON.stringify(x);}
const MERGE_C=['parts','jobs'];
/* customers/cars deleted on another device are applied after the whole batch: if a job here still uses one
   (opened here while the other device deleted the customer), it is kept and sent back instead of leaving the job without a customer */
function syncHeld(){const H=SYNC.held||[];SYNC.held=[];let back=0;SYNC.force=1;
  /* only a job made or changed here and not sent yet keeps it (a job the other device already knew is being deleted there too) */
  const unsent=j=>{const b=SYNC.last&&SYNC.last.rec.get('jobs\u0001'+j.id);return b===undefined||b!==JSON.stringify(j);};
  try{H.forEach(k=>{const [c,id]=k.split('\u0001');
    if((c==='customers'&&DB.jobs.some(j=>j.cust===id&&unsent(j)))||(c==='vehicles'&&DB.jobs.some(j=>j.veh===id&&unsent(j)))){if(SYNC.last)SYNC.last.rec.delete(k);back++;}else applyRemote('rec',k,null);});}finally{SYNC.force=0;}
  if(back)setTimeout(syncPush,0);}
/* 2.46.2: what another device sent goes INTO the record this device already holds, never instead of it. A screen or sheet that is open
   (payment, item, notes) keeps a hold of that record: when it was replaced, a payment taken there was written on a dead copy and lost
   (the app said «Done», the stock left, no invoice). Lines are matched the same way, so a price being typed lands on its line.
   A line just added and not saved yet (neu) stays. */
function recInto(cur,o){const J=JSON.stringify,isO=x=>x&&typeof x==='object'&&!Array.isArray(x);
  ['items','pays','log'].forEach(f=>{const a=cur[f],b=o[f];if(!Array.isArray(a)||!Array.isArray(b))return;const left=a.slice(),out=new Array(b.length);
    b.forEach((n,i)=>{const s=J(n),x=left.findIndex(y=>J(y)===s);if(x>=0)out[i]=left.splice(x,1)[0];});
    b.forEach((n,i)=>{if(out[i]!==undefined)return;const x=f==='items'?left.findIndex(y=>isO(y)&&isO(n)&&!y.neu&&(y.ref||'')===(n.ref||'')&&y.k===n.k&&y.d===n.d):-1;
      if(x>=0){const y=left.splice(x,1)[0];Object.keys(y).forEach(q=>{delete y[q];});out[i]=Object.assign(y,n);}else out[i]=n;});
    if(f==='items')left.forEach(y=>{if(y&&y.neu)out.push(y);});
    a.splice(0,a.length,...out);o[f]=a;});
  Object.keys(cur).forEach(f=>{delete cur[f];});Object.assign(cur,o);try{SNAPC.delete(cur);}catch(e){}return cur;}
function applyRemote(t,k,v){
  if(t==='rec'&&v==null&&!SYNC.force){const c=k.split('\u0001')[0];if(c==='customers'||c==='vehicles'){(SYNC.held=SYNC.held||[]).push(k);return;}}
  /* deleted here while offline (not sent yet): this device's delete wins */
  if(SYNC.last&&(t==='rec'?SYNC.last.rec:SYNC.last.kv).get(k)==='\u0000gone')return;
  if(t==='rec'&&v!=null&&MERGE_C.includes(k.split('\u0001')[0])&&localDirty(t,k)){const [c,id]=k.split('\u0001');const arr=DB[c];const i=arr.findIndex(x=>String(x.id||x._k)===id);
    try{const bs=SYNC.base&&SYNC.base[k];const m=recMerge(c,arr[i],JSON.parse(v),bs?JSON.parse(bs):null);if(m){recInto(arr[i],m);SYNC.last.rec.set(k,v);if(SYNC.base){SYNC.base[k]=v;baseSave();}SYNC.mergeN=(SYNC.mergeN||0)+1;setTimeout(syncPush,0);return;}}catch(e){}}
  /* while starting nothing is sent yet: a record changed here meanwhile (not a job/part, those are joined above) keeps this
     device's copy; it is sent right after the catch-up. */
  if(t==='rec'&&v!=null&&SYNC.status==='starting'&&!MERGE_C.includes(k.split('\u0001')[0])&&localDirty(t,k))return;
  /* a list this version does not know (made by a newer version): leave it alone. Remembering it here would make this
     device send "deleted" for all of it on its next save. And a newer list sent as a plain value by an older device is ignored. */
  if(t==='rec'&&!REC_KEYS.includes(k.split('\u0001')[0]))return;
  if(t==='kv'&&(REC_KEYS.includes(k)||(k.startsWith('#order:')&&!REC_KEYS.includes(k.slice(7)))))return;
  if(SYNC.last){const m=t==='rec'?SYNC.last.rec:SYNC.last.kv;if(v==null)m.delete(k);else m.set(k,v);}
  if(t==='rec'){const [c,id]=k.split('\u0001');if(!REC_KEYS.includes(c))return;const arr=DB[c]=DB[c]||[];const i=arr.findIndex(x=>String(x.id||x._k)===id);
    if(v==null){if(i>=0)arr.splice(i,1);}else{const o=JSON.parse(v);if(i>=0)recInto(arr[i],o);else arr.push(o);}}
  else if(k.startsWith('#order:')){const c=k.slice(7);if(v==null)return;const ids=JSON.parse(v),arr=DB[c]||[],by=new Map(arr.map(x=>[String(x.id||x._k),x]));
    const out=ids.map(id=>by.get(id)).filter(Boolean);arr.forEach(x=>{if(!ids.includes(String(x.id||x._k)))out.push(x);});DB[c]=out;}
  else{const val=v==null?undefined:JSON.parse(v);
    if(k==='ws'&&val&&DB.ws&&(+val.resetAt||0)<=(+DB.ws.resetAt||0)){val.nextInv=Math.max(+val.nextInv||0,+DB.ws.nextInv||0);val.nextJob=Math.max(+val.nextJob||0,+DB.ws.nextJob||0);}
    if(val===undefined)delete DB[k];else DB[k]=val;}}
/* "this device has everything up to time X". 2.42.2: the mark is written only AFTER the changes it covers are saved on the
   device. Before, it was written the moment they arrived: Android closed the tablet's app 1 s after it received 14 changes
   (18 Nov 08:23), the changes were never saved, the next start asked only for newer ones — so the tablet never got the
   laptop's invoice #1022 and gave #1022 again. Now a device closed in between asks again for those changes next time. */
let TSM=0,TSC=null;
const tsStored=()=>{try{return +localStorage.getItem('ws_sync_ts')||0;}catch(e){return 0;}};
const tsGet=()=>Math.max(tsStored(),TSM);
const tsSet=v=>{if(v>TSM)TSM=v;clearTimeout(TSC);TSC=setTimeout(tsCommit,400);};
async function tsCommit(){const v=TSM;if(!(v>tsStored()))return;try{await flushNow();}catch(e){return;}if(STORE.err)return;try{if(v>tsStored())localStorage.setItem('ws_sync_ts',String(v));}catch(e){}}
function tsReset(){TSM=0;clearTimeout(TSC);try{localStorage.setItem('ws_sync_ts','0');}catch(e){}}
/* only changes since the last time this phone looked (keeps Firebase free-plan reads low) */
function syncListen(){syncUnlisten();SYNC.unsub.push(wsRef().collection('meta').onSnapshot(qs=>{qs.forEach(d=>{if(d.id==='reset'){const at=+((d.data()||{}).at)||0;if(at>sinceGet()&&DB.ws)wipeLocal(T_('All data was deleted from another device. Sign in again or set up the workshop.'));}});},()=>{}));const since=firebase.firestore.Timestamp.fromMillis(Math.max(0,tsGet()-120000));
  ['kv','rec'].forEach(t=>{SYNC.unsub.push(wsRef().collection(t).where('t','>',since).onSnapshot(qs=>{let n=0;const me=syncDev();
    qs.docChanges().forEach(ch=>{const x=ch.doc.data();if(ch.type==='removed'||ch.doc.metadata.hasPendingWrites)return;if(x.t&&x.t.toMillis)tsSet(x.t.toMillis());if(x.d===me)return;if(SYNC.last&&SYNC.last[t]&&SYNC.last[t].get(x.k)==='\u0000old'&&x.k!=='ws'&&!MERGE_C.includes(String(x.k).split('\u0001')[0]))return;
      applyRemote(t,x.k,x.del?null:x.v);n++;});syncHeld();
    if(!n)return;SYNC.got+=n;SYNC.lastAt=SYNC.gotAt=Date.now();trail('sync','got '+n+' from other devices');SYNC.status='ok';{const ch=fixDupNumbers();syncSaveLast();if(ch)syncPush();}uiRefresh();},e=>{SYNC.status='err';SYNC.err=String(e&&e.message||e);trail('SYNC-ERR','listen '+t+': '+SYNC.err);syncRelisten(5000);}));});}
/* a listener that broke (no network, the tablet slept) used to stay broken until the app was closed: changes from other devices stopped coming.
   Now it starts again by itself, and every time the app comes back to the screen or the internet comes back. */
/* while starting: wait. A start still busy after 60 s (slow catch-up, a request that never answers) is rescued:
   listen and send now, as long as the start already knows what was sent last (else sending could put old copies over new ones). */
function syncRelisten(ms){if(!SYNC.on||!SYNC.user)return;clearTimeout(SYNC.rl);SYNC.rl=setTimeout(()=>{if(!SYNC.on||!SYNC.user)return;
  if(SYNC.status==='starting'){if(Date.now()-(SYNC.startAt||0)<60000||!SYNC.last)return;trail('SYNC-ERR','start slow at '+SYNC.stage+' '+Math.round((Date.now()-SYNC.startAt)/1000)+' s: listening meanwhile');SYNC.rescued=1;try{syncListen();}catch(e){}return;}
  trail('sync','listen again');try{syncListen();}catch(e){}try{syncPush();}catch(e){}},ms||300);}
document.addEventListener('visibilitychange',()=>{if(document.hidden){SYNC.hidAt=Date.now();return;}if(Date.now()-(SYNC.hidAt||0)>20000)syncRelisten(200);});
addEventListener('online',()=>syncRelisten(500));
/* and a quiet catch-up every 3 minutes while the app is on the screen, in case a listener stops without saying so */
setInterval(()=>{if(!document.hidden)syncRelisten(100);},180000);
setInterval(()=>{if(!document.hidden&&SYNC.on&&SYNC.status==='starting')syncRelisten(10);try{syncBadge();}catch(e){}},20000);
/* header badge: this device is not in sync for more than a minute (new cards here could get numbers already used elsewhere) */
function syncBadge(){const off=SYNC.on&&SYNC.status!=='ok';if(!off)SYNC.badAt=0;else if(!SYNC.badAt)SYNC.badAt=Date.now();const b=$('#synb');if(b)b.hidden=!(off&&Date.now()-SYNC.badAt>60000);}
function syncUnlisten(){SYNC.unsub.forEach(f=>{try{f();}catch(e){}});SYNC.unsub=[];}
function uiRefresh(){const busy=S.sheet||(document.activeElement&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));if(busy){SYNC.uiDirty=true;return;}try{render();}catch(e){}}
setInterval(()=>{if(SYNC.uiDirty&&!S.sheet&&!(document.activeElement&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))){SYNC.uiDirty=false;try{render();}catch(e){}}},1200);
/* ---- start / stop ---- */
const sinceGet=()=>{try{return +localStorage.getItem('ws_sync_since')||0;}catch(e){return 0;}};
const sinceSet=()=>{try{localStorage.setItem('ws_sync_since',String(Date.now()));}catch(e){}};
async function resetAt(){try{const r=await wsRef().collection('meta').doc('reset').get();return r.exists?(+((r.data()||{}).at)||0):0;}catch(e){return 0;}}
/* the workshop was deleted from another device: this device's copy belongs to the deleted workshop, so it is removed too */
async function wipeLocal(msg){syncStop();try{['ws_sync','ws_sync_seeded','ws_sync_last','ws_sync_ts','ws_sync_since','ws_sync_base','ws_sync_em'].forEach(k=>localStorage.removeItem(k));TSM=0;lastDrop();s3Forget();}catch(e){}
  try{await FBA.signOut();}catch(e){}try{localStorage.removeItem(KEY);}catch(e){}DB=blankDB();save();await flushNow();S.user=null;Object.assign(OB,{step:0,name:'',phone:'',addr:'',owner:'',pin:'',pin1:''});closeSheet();render();if(msg)toast(msg);}
async function syncStart(){if(SYNC.on||!SYNC.user)return;SYNC.on=true;try{await SYNC.ready;}catch(e){}SYNC.status='starting';SYNC.last=null;SYNC.startSend=0;SYNC.startAt=Date.now();SYNC.stage='check';trail('sync','start');
  /* back from the new sync (switched off again): the old «last sent» list is out of date, so take everything from online instead of sending old copies */
  try{if(localStorage.getItem('ws_sync3_mig')==='1'){localStorage.removeItem('ws_sync3_mig');localStorage.removeItem('ws_sync_seeded');lastDrop();}}catch(e){}
  try{const ra=await resetAt();
    if(ra&&ra>sinceGet()&&DB.ws){await wipeLocal(T_('All data was deleted from another device. Sign in again or set up the workshop.'));return;}
    const any=await wsRef().collection('kv').limit(1).get(S3SRV),seeded=localStorage.getItem('ws_sync_seeded')==='1';
    if(any.empty){if(DB.ws){SYNC.last=null;SYNC.startSend=1;await syncPushNow();sinceSet();}}   /* online copy is empty: send everything from this device */
    else if(!seeded){await syncPull();sinceSet();}                              /* first time on this device: take the online data */
    else{SYNC.reload=0;try{SYNC.base=JSON.parse(localStorage.getItem('ws_sync_base')||'{}');}catch(e){SYNC.base={};}SYNC.last=await syncLoadLast();{let od=0,n=0;if(SYNC.last)SYNC.last.rec.forEach(v=>{n++;if(v==='\u0000old')od++;});trail('sync','start: last-sent copy '+(SYNC.last?n+' records, '+od+' changed here':'MISSING (all will be sent)')+' · storage '+lsKB()+' KB');}if(SYNC.reload){trail('sync','start: '+SYNC.reload+' records missing here, taking all again');tsReset();}SYNC.stage='catch-up';await syncCatchUp();SYNC.stage='send';SYNC.startSend=1;await syncPushNow();}
    localStorage.setItem('ws_sync_seeded','1');try{localStorage.setItem('ws_sync_em',SYNC.user.email||'');}catch(e){}
    if(!SYNC.rescued)syncListen();SYNC.rescued=0;SYNC.status='ok';SYNC.stage='';trail('sync','started in '+Math.round((Date.now()-SYNC.startAt)/1000)+' s');}catch(e){SYNC.status='err';SYNC.err=String(e&&e.message||e);SYNC.stage='';trail('SYNC-ERR','start: '+SYNC.err);setTimeout(()=>{if(SYNC.on&&SYNC.status==='err'&&SYNC.user){SYNC.on=false;syncStart();}},8000);}
  try{if(S.r==='settings')render();}catch(e){}}
/* on start: take what other phones changed while this one was closed BEFORE sending, so old copies do not overwrite newer ones */
async function syncCatchUp(){const since=firebase.firestore.Timestamp.fromMillis(Math.max(0,tsGet()-120000));const me=syncDev();let n=0;
  for(const t of ['kv','rec']){const q=await wsRef().collection(t).where('t','>',since).get(S3SRV);const L=SYNC.last&&SYNC.last[t];q.forEach(doc=>{const x=doc.data();if(x.t&&x.t.toMillis)tsSet(x.t.toMillis());if(x.d===me)return;if(L&&((L.get(x.k)==='\u0000old'&&x.k!=='ws'&&!MERGE_C.includes(String(x.k).split('\u0001')[0]))||L.get(x.k)==='\u0000gone'))return;/* changed here while offline: this phone's change is sent */applyRemote(t,x.k,x.del?null:x.v);n++;});}syncHeld();
  trail('sync','catch-up got '+n);if(n){SYNC.got+=n;SYNC.gotAt=Date.now();const ch=fixDupNumbers();syncSaveLast();if(ch)syncPush();}}
/* two phones can give the same invoice or job number while apart. The phone that made the later one renumbers its own. */
function fixDupNumbers(){const me=syncDev();let ch=0;
  const fix=(list,get,setNo,label)=>{const by={};list.forEach(j=>{const k=get(j);if(k)(by[k]=by[k]||[]).push(j);});
    Object.values(by).forEach(L=>{if(L.length<2)return;const tt=j=>label==='Invoice'?(j.inv.t||j.t):j.t;L.sort((a,b)=>(tt(a)-tt(b))||String(a.id).localeCompare(String(b.id)));L.slice(1).forEach(j=>{if(j.dev===me||(j.inv&&j.inv.dev===me&&label==='Invoice')){const old=get(j);setNo(j);(j.log=j.log||[]).push([now(),label+' number changed from '+old+' (the same number was used on another phone)']);ch++;}});});};
  const mxI=()=>DB.jobs.reduce((m,j)=>j.inv?Math.max(m,+j.inv.no||0):m,0),mxJ=()=>DB.jobs.reduce((m,j)=>Math.max(m,+j.no||0),0);
  fix(DB.jobs.filter(j=>j.inv&&!j.inv.void),j=>j.inv.no,j=>{DB.ws.nextInv=Math.max(+DB.ws.nextInv||1,mxI()+1);j.inv.no=DB.ws.nextInv++;},'Invoice');
  fix(DB.jobs,j=>j.no,j=>{DB.ws.nextJob=Math.max(+DB.ws.nextJob||1,mxJ()+1);j.no=DB.ws.nextJob++;},'Job');
  return ch;}
function syncStop(){SYNC.on=false;syncUnlisten();if(SYNC.status!=='err')SYNC.status='off';}
/* replace this phone's data with the online data */
async function syncPull(){const d=blankDB();const kv=await wsRef().collection('kv').get(S3SRV),rec=await wsRef().collection('rec').get(S3SRV);const by={};let mx=0;[kv,rec].forEach(q=>q.forEach(doc=>{const t=doc.data().t;if(t&&t.toMillis)mx=Math.max(mx,t.toMillis());}));
  rec.forEach(doc=>{const x=doc.data();if(x.del)return;const [c,id]=x.k.split('\u0001');(by[c]=by[c]||new Map()).set(id,JSON.parse(x.v));});
  kv.forEach(doc=>{const x=doc.data();if(x.del||x.k.startsWith('#order:'))return;d[x.k]=JSON.parse(x.v);});
  kv.forEach(doc=>{const x=doc.data();if(x.del||!x.k.startsWith('#order:'))return;const c=x.k.slice(7),m=by[c]||new Map(),ids=JSON.parse(x.v);d[c]=ids.map(id=>m.get(id)).filter(Boolean);m.forEach((o,id)=>{if(!ids.includes(id))d[c].push(o);});});
  Object.keys(by).forEach(c=>{if(!d[c]||!d[c].length)d[c]=[...by[c].values()];});
  if(!d.ws)throw new Error('No workshop online yet');DB=d;SYNC.last=syncSnap();await syncSaveLast();tsSet(mx);flushNow();S.user=null;render();}
/* remember what was last sent (as short hashes) so changes made offline, even after closing the app, still go online */
const h32=t=>{let h=2166136261;for(let i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(36);};
/* the list is taken now and written only after the device database has saved (at least) the same data: if the app is closed
   before that, the old list still matches the old data, so nothing received is mistaken for a change made here */
/* the "last sent" copy is kept in IndexedDB (big quota), not only in browser storage (5 MB, shared with the step trail):
   when browser storage was full it was not kept, and every start sent ALL the data again (5000 records, minutes, nothing received) */
const META={db:null};
function metaDb(){if(META.db)return META.db;META.db=new Promise((ok,no)=>{try{const r=indexedDB.open('shopflo_meta',1);r.onupgradeneeded=()=>{try{r.result.createObjectStore('m');}catch(e){}};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);}catch(e){no(e);}});return META.db;}
async function metaPut(k,v){const d=await metaDb();return new Promise((ok,no)=>{const tx=d.transaction('m','readwrite');tx.objectStore('m').put(v,k);tx.oncomplete=()=>ok();tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);});}
async function metaGet(k){const d=await metaDb();return new Promise((ok,no)=>{const r=d.transaction('m','readonly').objectStore('m').get(k);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});}
function lastDrop(){try{localStorage.removeItem('ws_sync_last');}catch(e){}metaPut('sync_last',null).catch(()=>{});}
function lsKB(){let n=0;try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);n+=k.length+(localStorage.getItem(k)||'').length;}}catch(e){}return Math.round(n/1024);}
function syncSaveLast(){try{if(!SYNC.last)return;const o={v:2,kv:{},rec:{}};SYNC.last.kv.forEach((v,k)=>o.kv[k]=h32(v));SYNC.last.rec.forEach((v,k)=>o.rec[k]=h32(v));
    const s=JSON.stringify(o);return Promise.resolve(_flushNow0()).then(async()=>{let idb=false;try{await metaPut('sync_last',s);idb=true;}catch(e){trail('SYNC-ERR','keep last-sent copy (IndexedDB): '+(e&&e.name||e));}
      try{localStorage.setItem('ws_sync_last',s);}catch(e){try{localStorage.removeItem('ws_sync_last');}catch(x){}if(!idb)trail('SYNC-ERR','last-sent copy not kept: '+(e&&e.name||e)+' · storage '+lsKB()+' KB');}});}catch(e){}}
async function syncLoadLast(){let raw=null;try{raw=await metaGet('sync_last');}catch(e){}if(!raw)try{raw=localStorage.getItem('ws_sync_last');}catch(e){}
  try{const o=JSON.parse(raw||'null');if(!o)return null;const cur=syncSnap(),kv=new Map(),rec=new Map();
    Object.keys(o.kv).forEach(k=>{const v=cur.kv.get(k);kv.set(k,v!=null&&h32(v)===o.kv[k]?v:'\u0000old');});let miss=0;Object.keys(o.rec).forEach(k=>{const v=cur.rec.get(k);if(v==null){if(o.v===2)rec.set(k,'\u0000gone');else miss++;return;}rec.set(k,v!=null&&h32(v)===o.rec[k]?v:'\u0000old');});
    /* a record the last send knew but this device does not have (the app closed before it finished saving what came in):
       never send that as "deleted" - take everything again from online instead */
    if(miss){SYNC.reload=miss;}return {kv,rec};}catch(e){return null;}}
/* hook: every local save also goes online */
const _flushNow0=flushNow;flushNow=function(){const r=_flushNow0();try{syncBaseCap();}catch(e){}try{syncPush();}catch(e){}return r;};
/* ---- settings screen part ---- */
function syncSection(){
  if(!fbCfg())return `<p class="hint">☁️ Online sync is not set up yet. It needs the workshop's Firebase project.</p>`;
  if(!SYNC.user)return `<p class="hint">Sign in with the workshop account on each phone. After that, all phones share the same customers, jobs, stock and services.</p><p class="hint">If the online copy already has data, this phone's data is replaced by it.</p><input class="field" id="syem" type="email" placeholder="Workshop email" autocomplete="username"><input class="field" id="sypw" type="password" placeholder="Workshop password" autocomplete="current-password"><button class="btn" id="syin">☁️ Sign in and sync</button><p class="err" id="syer"></p>`;
  const st={ok:'✅ Synced',starting:'⏳ Starting…',err:'⚠️ Problem: '+esc(SYNC.err),off:'⏸ Off'}[SYNC.status]||SYNC.status;
  return `<div class="card"><div class="h"><b>${st}</b><span>${esc(SYNC.user.email||'')}</span></div><span class="sub">${SYNC.lastAt?'Last change '+fmtDs(SYNC.lastAt)+' · ':''}sent ${SYNC.sent} · received ${SYNC.got}</span></div>
   <div class="two"><button class="btn ghost sm" id="syre">🔄 Sync now</button><button class="btn ghost sm" id="syout">Sign out</button></div>
   <label class="chk"><input type="checkbox" id="symst" ${DB.ws.mainStockOff?'':'checked'}> Daily update from the main system: take the stock too</label>${DB.ws.mainAt?`<p class="hint">Last daily update ${fmtDs(DB.ws.mainAt)}</p>`:''}`;}
function syncBind(){const i=$('#syin');if(i)i.onclick=async()=>{const em=$('#syem').value.trim(),pw=$('#sypw').value;if(!em||!pw)return;if(!fbInit())return;
    try{localStorage.setItem('ws_sync','1');const same=localStorage.getItem('ws_sync_em')===em&&localStorage.getItem('ws_sync_seeded')==='1'&&(localStorage.getItem('ws_sync_last')||localStorage.getItem('ws_sync3_mig')==='1');
      if(!same){s3Forget();['ws_sync_seeded','ws_sync_last','ws_sync_ts','ws_sync_base'].forEach(k=>localStorage.removeItem(k));TSM=0;lastDrop();sinceSet();}await FBA.signInWithEmailAndPassword(em,pw);audit('settings','Online sync signed in');toast('Signed in. Syncing…');}catch(e){$('#syer').textContent='Could not sign in: '+(e&&e.code||e);}};
  const ms=$('#symst');if(ms)ms.onchange=e=>{DB.ws.mainStockOff=!e.target.checked;save();};
  const r=$('#syre');if(r)r.onclick=async()=>{await syncPushNow();toast('Synced');render();};
  const o=$('#syout');if(o)o.onclick=()=>confirmSheet('Sign out of online sync on this phone? The data stays on the phone.','Sign out',async()=>{try{await syncPushNow();}catch(e){}localStorage.setItem('ws_sync','0');syncStop();await FBA.signOut();render();});}
/* delete everything in this workshop's online space, then sign this phone out */
async function syncWipeCloud(){if(!SYNC.user||!FBS)return 0;syncStop();let n=0;
  for(const c of ['kv','rec']){for(;;){const q=await wsRef().collection(c).limit(400).get(S3SRV);if(q.empty)break;const bt=FBS.batch();q.forEach(d=>bt.delete(d.ref));await bt.commit();n+=q.size;}}
  await wsRef().collection('meta').doc('reset').set({at:Date.now(),t:firebase.firestore.FieldValue.serverTimestamp(),d:syncDev()});
  try{['ws_sync','ws_sync_seeded','ws_sync_last','ws_sync_ts','ws_sync_since','ws_sync_base','ws_sync_em'].forEach(k=>localStorage.removeItem(k));TSM=0;lastDrop();s3Forget();}catch(e){}
  SYNC.last=null;try{await FBA.signOut();}catch(e){}return n;}
/* first screen of a new phone/tablet: join an existing workshop by signing in (no local workshop yet) */
function joinSheet(){if(!fbInit()){toast('Online sync is not available');return;}
  openSheet(`<h3>☁️ Sign in to your workshop</h3><p class="hint">Use the workshop account. Customers, jobs, stock and services come from the online copy.</p><input class="field" id="jem" type="email" placeholder="Workshop email" autocomplete="username"><input class="field" id="jpw" type="password" placeholder="Workshop password" autocomplete="current-password"><button class="btn" id="jgo">Sign in</button><p class="err" id="jer"></p>`,el=>{
    el.querySelector('#jgo').onclick=async()=>{const em=el.querySelector('#jem').value.trim(),pw=el.querySelector('#jpw').value,er=el.querySelector('#jer');if(!em||!pw)return;
      er.textContent='';const bt=el.querySelector('#jgo');bt.disabled=true;bt.textContent=T_('Signing in…');
      try{try{localStorage.setItem('ws_sync','0');}catch(e){}await SYNC.ready;await FBA.signInWithEmailAndPassword(em,pw);
        const any=await wsRef().collection(typeof sync3On==='function'&&sync3On()?S3C('kv'):'kv').limit(1).get(S3SRV);
        if(any.empty){await FBA.signOut();throw {code:T_('This account has no workshop online yet. Set up the workshop on the main phone and turn on online sync there first.')};}
        await syncPull();sinceSet();try{localStorage.setItem('ws_sync_seeded','1');localStorage.setItem('ws_sync','1');}catch(e){}
        closeSheet();SYNC.on=false;syncStart();audit('settings','Joined the workshop by online sign-in');toast('Signed in. Choose your name.');render();}
      catch(e){bt.disabled=false;bt.textContent=T_('Sign in');er.textContent=(e&&e.code&&String(e.code).startsWith('auth/'))?T_('Wrong email or password.'):String(e&&e.code||e&&e.message||e);}};});}
function syncBoot(){if(!fbCfg())return;try{if(localStorage.getItem('ws_sync')==='1')fbInit();}catch(e){}}
/* ---------- daily update from the main shop system: prices, costs and stock of parts (matched by part number) ----------
   o.parts = [[num,name,cat,unit,price,cost,stock,reorder], …]. New part numbers are added. Nothing is deleted. */
function mainUpdate(o){if(!o||!Array.isArray(o.parts))return {err:'bad data'};const norm=x=>String(x||'').trim().toLowerCase().replace(/\s+/g,'');
  const byNum=new Map(),byName=new Map();DB.parts.forEach(p=>{if(p.num)byNum.set(norm(p.num),p);byName.set(norm(p.name),p);});
  let up=0,add=0,st=0;const takeStock=!(DB.ws&&DB.ws.mainStockOff);
  o.parts.forEach(([num,name,cat,unit,price,cost,stock,reorder])=>{let p=(num&&byNum.get(norm(num)))||byName.get(norm(name));
    if(!p){p={id:uid('p'),t:now(),name,num:num||'',cat:cat||'Other',unit:unit||'pc',price:+price||0,cost:+cost||0,stock:+stock||0,reorder:+reorder||0};DB.parts.push(p);if(p.cat&&!DB.pcats.includes(p.cat))DB.pcats.push(p.cat);add++;return;}
    let ch=0;if(+price>0&&+p.price!==+price){p.price=+price;ch=1;}if(cost!=null&&+p.cost!==+cost){p.cost=+cost;ch=1;}if(reorder!=null&&+p.reorder!==+reorder){p.reorder=+reorder;ch=1;}
    if(takeStock&&stock!=null&&Math.abs((+p.stock||0)-(+stock))>1e-9){const d=+stock-(+p.stock||0);p.stock=+stock;(DB.moves=DB.moves||[]).push({t:now(),part:p.id,q:Math.round(d*100)/100,why:'Daily update',ref:'',by:'auto',bal:p.stock});st++;ch=1;}
    if(ch)up++;});
  DB.ws.mainAt=now();audit('import','Daily update: '+up+' parts changed ('+st+' stock), '+add+' new');save();try{render();}catch(e){}return {changed:up,stock:st,added:add};}
