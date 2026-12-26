/* ---------- SYNC v3 (on for every device since 2.46.2; switch off on one device: localStorage ws_sync3 = 0) ----------
   The online copy decides. Every change made here becomes an OPERATION: one record, how it was before and after.
   An operation is sent inside a transaction that reads the online record and applies ONLY what changed here
   (three-way merge), so a newer change made on another device is never undone and an old copy can never come back.
   Unsent operations stay on the device (outbox) and survive closing the app. Nothing is ever sent "all again".
   What comes from online is laid over by this device's unsent operations, so nothing typed here disappears. */
const S3={on:false,seen:null,out:[],ack:[],tv:new Map(),busy:false,inflight:null,retry:0,timer:0,saveT:0,sent:0,got:0,okAt:0};
const sync3On=()=>{try{return localStorage.getItem('ws_sync3')!=='0';}catch(e){return true;}};
/* a trial can use its own collections (rec_t3 / kv_t3) next to the real ones */
const S3C=t=>{let p='';try{p=localStorage.getItem('ws_sync3_col')||'';}catch(e){}return t+p;};
/* always ask the server. Without internet the library answers «nothing there» by itself, and the app would take the online copy as empty */
const S3SRV={source:'server'};
const S3isObj=x=>x&&typeof x==='object'&&!Array.isArray(x);
/* lines of a job: b = before (here), m = after (here), s = online. A line changed here is changed in place; the same line changed on both
   sides is joined field by field (it used to come out twice). re = this may already have been sent (no answer came): a line that is there is not added again */
function m3items(b,m,s,re){const J=JSON.stringify,id=x=>[x&&x.k,x&&x.ref||'',x&&x.d].join('\u0001');
  const match=(x,same)=>{const to=new Array(b.length).fill(-1),used=new Set();b.forEach((l,i)=>{const q=J(l),n=x.findIndex((y,k)=>!used.has(k)&&J(y)===q);if(n>=0){to[i]=n;used.add(n);}});
    b.forEach((l,i)=>{if(to[i]>=0)return;const n=x.findIndex((y,k)=>!used.has(k)&&id(y)===id(l));if(n>=0){to[i]=n;used.add(n);}});return {to,used};};
  const M=match(m),SS=match(s),out=s.slice(),drop=new Set(),add=[];
  b.forEach((l,i)=>{const a=M.to[i],c=SS.to[i];if(a<0){if(c>=0&&J(s[c])===J(l))drop.add(c);return;}if(J(m[a])===J(l))return;if(c>=0)out[c]=merge3(l,m[a],s[c]);else add.push(m[a]);});
  const extra=s.filter((x,k)=>!SS.used.has(k)).map(J);m.forEach((x,k)=>{if(M.used.has(k))return;if(re){const n=extra.indexOf(J(x));if(n>=0){extra.splice(n,1);return;}}add.push(x);});
  return out.filter((x,k)=>!drop.has(k)).concat(re?add.filter(x=>!out.some(y=>J(y)===J(x))):add);}
/* the same for other lists (payments, history …) */
function m3once(b,m,s){const J=JSON.stringify,cnt=a=>{const h=new Map();a.forEach(x=>{const k=J(x);h.set(k,(h.get(k)||0)+1);});return h;},B=cnt(b),X=cnt(s),L=cnt(m),skip=new Map();
  L.forEach((n,k)=>{const add=n-(B.get(k)||0),there=(X.get(k)||0)-(B.get(k)||0);if(add>0&&there>0)skip.set(k,Math.min(add,there));});
  return m3list(b,m.filter(x=>{const k=J(x),n=skip.get(k)||0;if(n){skip.set(k,n-1);return false;}return true;}),s);}
/* b = before (here), m = after (here), s = online now. Only what changed here is applied to the online value. */
function merge3(b,m,s,key,re){const J=JSON.stringify;
  if(J(m)===J(b))return s;if(s===undefined&&b===undefined)return m;if(J(s)===J(b))return m;if(J(m)===J(s))return m;
  /* stock: both devices took parts out → both counts are kept (online + what changed here) */
  if(key==='stock'&&typeof m==='number'&&typeof s==='number'&&typeof b==='number')return Math.round((s+(m-b))*1000)/1000;
  if((key==='nextInv'||key==='nextJob')&&typeof m==='number'&&typeof s==='number')return typeof b==='number'&&m<b?m:Math.max(m,s);/* going down = the workshop was emptied on purpose */
  /* no «before» known: both lists together, each line once (treating «before» as empty doubled every line and payment) */
  if(Array.isArray(m)&&Array.isArray(s)){if(Array.isArray(b))return key==='items'?m3items(b,m,s,re):re?m3once(b,m,s):m3list(b,m,s);const h=new Set(s.map(x=>J(x)));return s.concat(m.filter(x=>!h.has(J(x))));}
  if(S3isObj(m)&&S3isObj(s)){const B=S3isObj(b)?b:{},o={};new Set([...Object.keys(s),...Object.keys(m),...Object.keys(B)]).forEach(k=>{const v=merge3(B[k],m[k],s[k],k,re);if(v!==undefined)o[k]=v;});return o;}
  return m;}
const S3P=v=>v==null?undefined:JSON.parse(v);
/* the order of a list: every record once. Online order, minus what was removed here, plus what is new here; moved around here → this device's order */
const s3Id=x=>String(x).replace(/#\d+$/,'');
function s3Order(b,m,s){const u=a=>[...new Set((a||[]).map(s3Id))],B=u(b),M=u(m),X=u(s),hb=new Set(B),hm=new Set(M),hx=new Set(X);
  const sameB=M.filter(i=>hb.has(i)).join()===B.filter(i=>hm.has(i)).join();const base=sameB?X:M.filter(i=>hx.has(i)).concat(X.filter(i=>!hm.has(i)));
  return base.filter(i=>hm.has(i)||!hb.has(i)).concat(M.filter(i=>!hx.has(i)&&!hb.has(i)));}
/* one operation laid over a value. A job or part whose «before» is not known is joined the careful way (stock by each device's own count) */
function s3Merge(k,b,m,s,re){const c=k.split('\u0001')[0];if(b==null&&(c==='jobs'||c==='parts')&&m!==s){const r=recMerge(c,JSON.parse(m),JSON.parse(s),null);if(r)return JSON.stringify(r);}
  if(k.startsWith('#order:'))return JSON.stringify(s3Order(S3P(b),JSON.parse(m),JSON.parse(s)));
  if(m===s||b===s)return m;if(m===b)return s;const X=S3P(b),Y=JSON.parse(m),Z=JSON.parse(s),r=merge3(X,Y,Z,undefined,re);
  /* stock = online + what this device moved and is not in there yet. Each device's own running total (sd) says what is already counted:
     the same quantity taken on two devices counts twice, and a send repeated after a lost answer counts once */
  if(c==='parts'&&X&&S3isObj(r)&&typeof Y.stock==='number'){const me=syncDev(),v=o=>+((o.sd||{})[me])||0;r.stock=Math.round(((+Z.stock||0)+((+Y.stock||0)-(+X.stock||0))-(v(Z)-v(X)))*1000)/1000;if(v(Y)||v(Z))(r.sd=r.sd||{})[me]=v(Y);}
  return JSON.stringify(r);}
/* this device leaves the workshop (signed in elsewhere, workshop deleted): nothing waits to be sent any more */
function s3Forget(){S3.out=[];S3.ack=[];S3.tv.clear();S3.seen=null;S3.got0=0;try{localStorage.removeItem('ws_sync3_n');localStorage.removeItem('ws_sync3_mig');}catch(e){}s3SaveNow();}
/* ---- lock against a mass delete ----
   Customers, cars and jobs are never lost by the handful in normal work. If many are suddenly missing here (device storage emptied or broken,
   an old copy loaded), that is this device's problem: nothing is deleted online and the records are put back here.
   The few places that really replace them all (import of a customer file) say so first with S3.allow. */
const S3_BIG=['customers','vehicles','jobs'];
const s3Count=()=>S3_BIG.reduce((a,c)=>a+((DB[c]||[]).length),0);
function s3Lost(a,b){let gone=0,all=0;a.forEach((v,k)=>{if(!S3_BIG.includes(k.split('\u0001')[0]))return;all++;if(!b.has(k))gone++;});return gone>20&&gone>all*0.2;}
function s3Heal(snap){let n=0;S3.seen.rec.forEach((v,k)=>{if(!snap.rec.has(k)&&s3Put('rec',k,v))n++;});S3.seen.kv.forEach((v,k)=>{if(!snap.kv.has(k)&&!k.startsWith('#order:'))s3Put('kv',k,v);});
  trail('SYNC-ERR','mass delete stopped: '+n+' records put back');try{audit('settings','Many records were missing on this device: '+n+' put back, nothing deleted online');}catch(e){}
  setTimeout(()=>{try{toast(T_('Many records disappeared on this device. They were put back and nothing was deleted online.'));render();}catch(e){}},50);}
/* ---- outbox ---- */
function s3SaveNow(){clearTimeout(S3.saveT);try{return metaPut('outbox3',JSON.stringify(S3.out)).catch(()=>{});}catch(e){return Promise.resolve();}}
/* what is written to the device database: the changes in it are first noted in the waiting list, and that list is on the device before them.
   (App closed in between: before, a change could be saved here and never sent. Now it is sent anyway.) */
async function s3Snap(){if(!S3.seen||!S3.loaded)return snapshot();try{s3Diff();}catch(e){return snapshot();}const snap={kv:new Map(S3.seen.kv),rec:new Map(S3.seen.rec)};
  if(S3.out.length)await Promise.race([s3SaveNow(),new Promise(r=>setTimeout(r,3000))]);return snap;}
function s3Save(){clearTimeout(S3.saveT);S3.saveT=setTimeout(()=>{metaPut('outbox3',JSON.stringify(S3.out)).catch(()=>{});},150);}
/* the outbox kept on the device is read once, when the app opens (later it lives in memory and is written back) */
async function s3LoadOut(){if(S3.loaded)return;S3.loaded=1;let L=[];try{L=JSON.parse((await metaGet('outbox3'))||'[]')||[];}catch(e){L=[];}/* these may have been sent just before the app closed */L.forEach(o=>{o.n=1;});if(L.length)S3.out=L.concat(S3.out);}
function s3Add(t,k,b,m){/* the same record changed again before it was sent: one operation, from the first "before" to the last "after" */
  for(let i=S3.out.length-1;i>=0;i--){const o=S3.out[i];if(o.t===t&&o.k===k&&o!==S3.inflight){
      /* maybe sent already, or something from another device came in between: joining them would send that device's line a second time */
      if(o.n||o.m!==b)break;o.m=m;s3Save();return;}}
  S3.out.push({t,k,b,m,at:Date.now()});s3Save();}
/* what changed here since last time → operations */
function s3Diff(){let snap=snapshot();if(!S3.seen){S3.seen=snap;return 0;}let n=0;
  if(S3.allow)S3.allow=0;else if(s3Lost(S3.seen.rec,snap.rec)){s3Heal(snap);snap=snapshot();setTimeout(flushNow,0);}
  STORE.pend=0;
  ['kv','rec'].forEach(t=>{const a=S3.seen[t],b=snap[t];b.forEach((v,k)=>{const o=a.get(k);if(o!==v){s3Add(t,k,o==null?null:o,v);n++;}});a.forEach((v,k)=>{if(!b.has(k)){s3Add(t,k,v,null);n++;}});});
  S3.seen=snap;if(n)s3Keep();return n;}
/* how many customers, cars and jobs this device had: when it opens with far fewer, its storage was lost */
function s3Keep(){if(S3.ready)try{localStorage.setItem('ws_sync3_n',String(s3Count()));}catch(e){}}
/* ---- sending ---- */
function s3Timeout(p,ms){let to;return Promise.race([p,new Promise((_,no)=>{to=setTimeout(()=>no(new Error('send timeout')),ms);})]).finally(()=>clearTimeout(to));}
async function s3Tx(op){const ref=wsRef().collection(S3C(op.t)).doc(recDocId(op.k)),ts=firebase.firestore.FieldValue.serverTimestamp(),d=syncDev();
  /* an earlier try that got no answer may still be running: it must not write after this one (it would put its older value back) */
  const a=op.a=(op.a||0)+1,old=()=>{if(op.a!==a||op.done)throw new Error('replaced by a newer try');};
  await FBS.runTransaction(async tr=>{old();const doc=await tr.get(ref);old();const x=doc.exists?doc.data():null;const sv=x&&!x.del?x.v:null;let out;op.rt=x&&x.t&&x.t.toMillis?x.t.toMillis():0;
    if(op.m==null)out=null;                              /* deleted here */
    else if(sv==null)out=(x&&x.del&&op.b!=null)?undefined:op.m;   /* new here → as is; deleted online while changed here → stays deleted */
    else out=s3Merge(op.k,op.b,op.m,sv,op.n);
    op.out=out===undefined?sv:out;if(out===undefined||(out===sv&&sv!=null)||(out==null&&sv==null)){op.rt--;/* online has it already */return;}
    if(out&&out.length+op.k.length>9e5)throw new Error('too large: '+op.k.split('\u0001')[0]);
    tr.set(ref,out==null?{k:op.k,del:true,t:ts,d}:{k:op.k,v:out,t:ts,d});});}
function s3Status(){const n=S3.out.length;if(!S3.on)return;if(n){if(SYNC.status==='ok')SYNC.status='sending';}else if(SYNC.status!=='err'||!S3.retry)SYNC.status='ok';}
async function s3Send(){if(S3.busy||!S3.on||!SYNC.user)return;S3.busy=true;let sent=0;
  try{while(S3.on&&S3.out.length){const op=S3.out[0];S3.inflight=op;
      try{await s3Timeout(s3Tx(op),SYNC.commitMs||25000);}
      catch(e){const msg=String(e&&e.message||e);op.n=(op.n||0)+1;s3Save();
        if(/too large/.test(msg)){trail('SYNC-ERR','send: '+msg);S3.out.shift();continue;}
        SYNC.status='err';SYNC.err=msg;trail('SYNC-ERR','send: '+msg);S3.retry=Math.min(60000,(S3.retry||2500)*2);
        if(/send timeout/.test(msg)){try{await FBS.disableNetwork();await FBS.enableNetwork();}catch(x){}}
        clearTimeout(S3.timer);S3.timer=setTimeout(()=>s3Send(),S3.retry);break;}
      op.done=1;S3.inflight=null;S3.out.shift();s3Save();sent++;S3.retry=0;
      /* sent. What comes from online can still be a moment older than this change: it stays laid over what comes until the online copy
         that holds it arrives (its time is later than the copy this change was joined to) */
      if(!((S3.tv.get(op.t+op.k)||0)>op.rt))S3.ack.push(op);}
  }finally{S3.inflight=null;S3.busy=false;}
  if(sent){S3.sent+=sent;SYNC.sent=(SYNC.sent||0)+sent;SYNC.lastAt=Date.now();trail('sync','sent '+sent);}
  if(!S3.out.length){SYNC.status='ok';SYNC.err='';S3.okAt=Date.now();}try{syncBadge();}catch(e){}}
/* changes are turned into operations ALWAYS (also while not connected or stopped), so an offline change is never forgotten */
function s3PushNow(){if(S3.seen&&!S3.diffed)s3Diff();S3.diffed=0;if(!S3.on)return Promise.resolve();s3Status();s3Send();return Promise.resolve();}
/* ---- receiving: online value, with this device's unsent operations laid over it ---- */
function s3Local(t,k,v){let val=v;S3.ack.concat(S3.out).forEach(op=>{if(op.t!==t||op.k!==k)return;
    if(op.m==null)val=null;else if(val==null)val=op.b==null?op.m:val;else val=s3Merge(k,op.b,op.m,val,op.done||op.n||op===S3.inflight);});return val;}
function s3Put(t,k,val){
  if(t==='rec'){const [c,id0]=k.split('\u0001');if(!REC_KEYS.includes(c))return false;const id=String(id0).replace(/#\d+$/,'');const arr=DB[c]=DB[c]||[];const i=arr.findIndex(x=>String(x.id||x._k)===id);
    if(val==null){if(i<0)return false;arr.splice(i,1);return true;}
    const o=JSON.parse(val);if(i>=0){const cur=arr[i];if(JSON.stringify(cur)===val)return false;
      /* same object kept (an open screen holds it): fields replaced in place */
      recInto(cur,o);}else arr.push(o);return true;}
  if(k.startsWith('#order:')){const c=k.slice(7);if(val==null||!REC_KEYS.includes(c))return false;const ids=[...new Set(JSON.parse(val).map(s3Id))],arr=DB[c]||[],by=new Map();arr.forEach(x=>{const i=String(x.id||x._k);if(!by.has(i))by.set(i,x);});
    const out=ids.map(id=>by.get(id)).filter(Boolean),has=new Set(out);arr.forEach(x=>{if(!has.has(x)){has.add(x);out.push(x);}});
    if(out.length===arr.length&&out.every((x,i)=>x===arr[i]))return false;DB[c]=out;return true;}
  if(REC_KEYS.includes(k))return false;
  if(val==null){if(!(k in DB))return false;delete DB[k];return true;}
  const o=JSON.parse(val);if(JSON.stringify(DB[k])===val)return false;
  if(S3isObj(o)&&S3isObj(DB[k])){const cur=DB[k];Object.keys(cur).forEach(f=>{delete cur[f];});Object.assign(cur,o);}else DB[k]=o;return true;}
function s3Apply(t,k,v){const val=s3Local(t,k,v);const ch=s3Put(t,k,val);
  /* what is now here counts as seen: it is not a change made here */
  if(S3.seen){const m=S3.seen[t];if(val==null)m.delete(k);else if(k.startsWith('#order:')&&REC_KEYS.includes(k.slice(7)))m.set(k,JSON.stringify((DB[k.slice(7)]||[]).map(x=>String(x.id||x._k))));else m.set(k,val);
    if(t==='rec'&&ch){const c=k.split('\u0001')[0];const ok='#order:'+c,arr=DB[c]||[];m===S3.seen.rec&&S3.seen.kv.set(ok,JSON.stringify(arr.map(x=>String(x.id||x._k))));}}
  return ch;}
function s3Docs(t,docs){let n=0;/* something changed here a moment ago and not noted yet: note it first, so what arrives is laid under it */if(docs.length&&STORE.pend&&S3.seen)s3Diff();docs.forEach(x=>{if(x.t&&x.t.toMillis)tsSet(x.t.toMillis());if(!x.k)return;
    /* an older copy that arrives late never goes over a newer one */
    const at=x.t&&x.t.toMillis?x.t.toMillis():0,q=t+x.k;if(at){if(at<(S3.tv.get(q)||0))return;S3.tv.set(q,at);if(S3.ack.length)S3.ack=S3.ack.filter(o=>!(o.t===t&&o.k===x.k&&at>o.rt));}
    if(s3Apply(t,x.k,x.del?null:x.v))n++;});return n;}
function s3After(n,how){if(!n)return;S3.got+=n;SYNC.got=(SYNC.got||0)+n;SYNC.lastAt=SYNC.gotAt=Date.now();trail('sync',how+' '+n);s3Keep();
  const ch=fixDupNumbers();flushNow();if(ch)s3PushNow();try{uiRefresh();}catch(e){}}
async function s3CatchUp(){const since=firebase.firestore.Timestamp.fromMillis(Math.max(0,tsGet()-120000));let n=0;
  for(const t of ['kv','rec']){const q=await wsRef().collection(S3C(t)).where('t','>',since).get(S3SRV);const L=[];q.forEach(d=>L.push(d.data()));n+=s3Docs(t,L);}
  s3After(n,'catch-up got');}
function s3Listen(){syncUnlisten();
  SYNC.unsub.push(wsRef().collection('meta').onSnapshot(qs=>{qs.forEach(d=>{if(d.id==='reset'){const at=+((d.data()||{}).at)||0;if(at>sinceGet()&&DB.ws)wipeLocal(T_('All data was deleted from another device. Sign in again or set up the workshop.'));}});},()=>{}));
  const since=firebase.firestore.Timestamp.fromMillis(Math.max(0,tsGet()-120000));
  ['kv','rec'].forEach(t=>{SYNC.unsub.push(wsRef().collection(S3C(t)).where('t','>',since).onSnapshot(qs=>{const L=[];
      qs.docChanges().forEach(ch=>{if(ch.type==='removed'||(ch.doc.metadata&&ch.doc.metadata.hasPendingWrites))return;L.push(ch.doc.data());});
      const n=s3Docs(t,L);if(SYNC.status==='err'&&!S3.retry)SYNC.status=S3.out.length?'sending':'ok';s3After(n,'got');},
    e=>{SYNC.status='err';SYNC.err=String(e&&e.message||e);trail('SYNC-ERR','listen '+t+': '+SYNC.err);syncRelisten(5000);}));});}
/* first time on this device: take the online data as it is */
async function s3Pull(keep){const d=blankDB();const kv=await wsRef().collection(S3C('kv')).get(S3SRV),rec=await wsRef().collection(S3C('rec')).get(S3SRV);const by={};let mx=0;
  [kv,rec].forEach(q=>q.forEach(doc=>{const t=doc.data().t;if(t&&t.toMillis)mx=Math.max(mx,t.toMillis());}));
  rec.forEach(doc=>{const x=doc.data();if(x.del)return;const [c,id]=x.k.split('\u0001');(by[c]=by[c]||new Map()).set(id,JSON.parse(x.v));});
  kv.forEach(doc=>{const x=doc.data();if(x.del||x.k.startsWith('#order:'))return;d[x.k]=JSON.parse(x.v);});
  kv.forEach(doc=>{const x=doc.data();if(x.del||!x.k.startsWith('#order:'))return;const c=x.k.slice(7),m=by[c]||new Map(),ids=JSON.parse(x.v);d[c]=ids.map(id=>m.get(id)).filter(Boolean);m.forEach((o,id)=>{if(!ids.includes(id))d[c].push(o);});});
  Object.keys(by).forEach(c=>{if(!d[c]||!d[c].length)d[c]=[...by[c].values()];});
  if(!d.ws)throw new Error('No workshop online yet');DB=d;S3.ack=[];S3.tv.clear();
  /* storage of this device was lost: its changes not sent yet are still in the outbox and stay on top; a new sign-in starts clean */
  if(keep&&S3.out.length){S3.seen=snapshot();S3.out.slice().forEach(op=>s3Apply(op.t,op.k,S3.seen[op.t].has(op.k)?S3.seen[op.t].get(op.k):null));}else{S3.out=[];s3Save();}
  S3.seen=snapshot();s3Keep();tsSet(mx);flushNow();S.user=null;render();}
async function s3Start(){if(SYNC.on||!SYNC.user)return;SYNC.on=true;S3.on=true;try{await SYNC.ready;}catch(e){}SYNC.status='starting';SYNC.startAt=Date.now();trail('sync','start v3');
  try{await s3LoadOut();
    const ra=await resetAt();if(ra&&ra>sinceGet()&&DB.ws){await wipeLocal(T_('All data was deleted from another device. Sign in again or set up the workshop.'));return;}
    const seeded=localStorage.getItem('ws_sync_seeded')==='1';
    if(!S3.seen)S3.seen=snapshot();else s3Diff();
    /* the storage of this device was emptied or damaged (no workshop, or far fewer records than last time): take everything again, delete nothing */
    const n0=+(localStorage.getItem('ws_sync3_n')||0),lost=seeded&&(!DB.ws||(n0>20&&s3Count()<n0*0.7));
    if(lost)trail('SYNC-ERR','storage lost here ('+s3Count()+' of '+n0+'): taking all again');
    /* moving from the old way: records it had not sent yet become operations (once) */
    if(!lost&&seeded&&localStorage.getItem('ws_sync3_mig')!=='1'){try{const L=await syncLoadLast();let base={};try{base=JSON.parse(localStorage.getItem('ws_sync_base')||'{}')||{};}catch(e){}
        if(L){const cur=t=>S3.seen[t];const gone=s3Lost(L.rec,cur('rec'));['kv','rec'].forEach(t=>L[t].forEach((v,k)=>{if(v==='\u0000old'){const c=cur(t).get(k);if(c!=null)s3Add(t,k,t==='rec'&&base[k]?base[k]:null,c);}
            else if(v==='\u0000gone'&&t==='rec'&&!gone)s3Add(t,k,null,null);}));
          /* made here and never sent (a car opened offline just before the update) */
          cur('rec').forEach((v,k)=>{if(!L.rec.has(k))s3Add('rec',k,null,v);});}}catch(e){}localStorage.setItem('ws_sync3_mig','1');}
    const any=await s3Timeout(wsRef().collection(S3C('kv')).limit(1).get(S3SRV),45000);
    if(any.empty){if(DB.ws){['kv','rec'].forEach(t=>S3.seen[t].forEach((v,k)=>s3Add(t,k,null,v)));sinceSet();}}
    else if(lost)await s3Timeout(s3Pull(true),120000);
    else if(!seeded){await s3Pull();sinceSet();}
    else await s3Timeout(s3CatchUp(),120000);
    localStorage.setItem('ws_sync_seeded','1');localStorage.setItem('ws_sync3_mig','1');try{localStorage.setItem('ws_sync_em',SYNC.user.email||'');}catch(e){}
    S3.ready=1;S3.again=0;s3Keep();s3Listen();SYNC.status=S3.out.length?'sending':'ok';trail('sync','started v3 in '+Math.round((Date.now()-SYNC.startAt)/1000)+' s · '+S3.out.length+' to send');s3Send();}
  catch(e){SYNC.status='err';SYNC.err=String(e&&e.message||e);trail('SYNC-ERR','start: '+SYNC.err);S3.on=true;s3Send();
    /* opened without internet, or an answer that never came: start again by itself (before, only closing the app did) */
    S3.again=Math.min(60000,(S3.again||2500)*2);clearTimeout(S3.againT);S3.againT=setTimeout(()=>{if(!S3.ready&&SYNC.user&&S3.on){SYNC.on=false;s3Start();}},S3.again);}
  try{if(S.r==='settings')render();}catch(e){}}
function s3Stop(){SYNC.on=false;S3.on=false;S3.ready=0;clearTimeout(S3.againT);syncUnlisten();clearTimeout(S3.timer);if(SYNC.status!=='err')SYNC.status='off';}
if(sync3On()){/* what the device holds when the app opens is the starting point: later changes become operations */
  const _si=storeInit;storeInit=async function(){const r=await _si.apply(this,arguments);try{await s3LoadOut();if(!S3.seen)S3.seen=snapshot();}catch(e){}return r;};
  syncPush=function(){try{if(S3.seen){if(s3Diff())s3SaveNow();S3.diffed=1;}}catch(e){}clearTimeout(SYNC.timer);SYNC.timer=setTimeout(syncPushNow,400);};
  const bye=()=>{try{if(S3.seen)s3Diff();}catch(e){}s3SaveNow();};STORE.snap=s3Snap;
  window.addEventListener('pagehide',bye);document.addEventListener('visibilitychange',()=>{if(document.hidden)bye();});syncStart=s3Start;syncStop=s3Stop;syncPull=s3Pull;syncPushNow=s3PushNow;syncListen=()=>{if(S3.ready)s3Listen();};syncCatchUp=s3CatchUp;
  /* a send waiting for a retry goes again as soon as the app or the internet is back */
  window.addEventListener('online',()=>{S3.retry=0;s3Send();if(!S3.ready&&S3.on&&SYNC.user&&SYNC.status==='err'){clearTimeout(S3.againT);SYNC.on=false;s3Start();}});document.addEventListener('visibilitychange',()=>{if(!document.hidden){S3.retry=0;s3Send();}});}
