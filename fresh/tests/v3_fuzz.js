/* Two devices doing random work on the same jobs, parts and customers at the same time, with a slow network, answers that never come, no internet
   and reloads. At the end: both devices and the online copy are the same, every payment, line and stock movement counted exactly once.
   Usage: node -r ./serve_hook.js v3_fuzz.js [seed] [rounds] */
const {chromium}=require('playwright');const M=require('./fbmock.js');let sd=+(process.argv[2]||1);const ROUNDS=+(process.argv[3]||60);
const rnd=()=>{sd=(sd*1103515245+12345)&0x7fffffff;return sd/0x7fffffff;},pick=a=>a[Math.floor(rnd()*a.length)];const Z=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await chromium.launch();const errs=[];let lost=0;
 const mk=async()=>{const ctx=await b.newContext({viewport:{width:412,height:900}});
  await M.attach({exposeBinding:(n,f)=>ctx.exposeBinding(n,async(src,op,a)=>{if(op!=='auth'&&op!=='listen')await Z(rnd()*60);const r=await f(src,op,a);if(op==='txcommit'&&r&&rnd()<0.12){lost++;await Z(700);}return r;})});
  await ctx.addInitScript(M.init);await ctx.addInitScript(()=>{const e=window.__fbEmit;let q=Promise.resolve();window.__fbEmit=(i,d)=>{q=q.then(()=>new Promise(r=>setTimeout(r,Math.random()*150))).then(()=>e(i,d));};});
  const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.route('**/raw.githubusercontent.com/**',r=>r.abort());return p;};
 const key=async(p,s)=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await Z(30);}};
 const arm=p=>p.evaluate(()=>{closeSheet();const t=document.getElementById('tour');if(t)t.remove();DB.ws.motionOff=1;S.user=DB.users[0];SYNC.commitMs=450;setInterval(()=>{S3.retry=0;s3Send();},300);});
 const A=await mk(),B=await mk();await A.goto('http://localhost:8811/');await Z(500);await A.fill('#obn','G');await A.locator('.btn').first().click();await A.locator('input.field').first().fill('S');await A.locator('.btn').first().click();await key(A,'1234');await key(A,'1234');await Z(600);await A.click('#nwdemo');await A.click('#nwl').catch(()=>{});await arm(A);
 await A.evaluate(()=>{const v=DB.vehicles[0];for(let i=0;i<3;i++)DB.jobs.push({id:'f'+i,no:DB.ws.nextJob++,cust:v.cust,veh:v.id,km:0,stage:'work',items:[{k:'labour',d:'base',q:1,p:100}],t:1,by:'S',log:[],pays:[]});save();go('settings');});await Z(150);await A.fill('#syem','shop@test.com');await A.fill('#sypw','secret1');await A.click('#syin');
 for(let i=0;i<60&&!await A.evaluate(()=>S3.ready&&!S3.out.length);i++)await Z(300);
 await B.goto('http://localhost:8811/');await Z(500);await B.click('#objoin');await B.fill('#jem','shop@test.com');await B.fill('#jpw','secret1');await B.click('#jgo');for(let i=0;i<40&&!await B.evaluate(()=>S3.ready);i++)await Z(200);await arm(B);
 const PID=await A.evaluate(()=>DB.parts.slice(0,3).map(p=>p.id));const start=await A.evaluate(P=>P.map(i=>+byId('parts',i).stock),PID),mv={0:0,1:0,2:0},pays=new Set(),items=new Set();let n=0;const count={};
 const act=async p=>{const j='f'+Math.floor(rnd()*3),r=rnd(),id='u'+(++n);let k;
  if(r<.25){k='pay';await p.evaluate(([j,id])=>{byId('jobs',j).pays.push({m:'Cash',amt:1,t:id,by:'x'});save();},[j,id]);pays.add(id);}
  else if(r<.45){k='item';await p.evaluate(([j,id])=>{byId('jobs',j).items.push({k:'part',d:id,q:1,p:1});save();},[j,id]);items.add(id);}
  else if(r<.75){k='stock';const i=Math.floor(rnd()*3),q=pick([-1,-1,-2,3]);mv[i]+=q;await p.evaluate(([i,q])=>{mv(byId('parts',i),q,'fz');save();},[PID[i],q]);}
  else if(r<.85){k='price';await p.evaluate(j=>{byId('jobs',j).items[0].p++;save();},j);}
  else if(r<.93){k='cust';await p.evaluate(id=>{DB.customers[0].phone=id;save();},id);}
  else if(r<.97){k='offline';if(process.env.NOOFF)return;;await p.evaluate(()=>{S3.on=!S3.on;if(S3.on){s3Listen();s3Send();}else syncUnlisten();});}
  else{k='reload';if(process.env.NOREL)return;await p.evaluate(()=>flushNow());await Z(260);await p.reload();await Z(700);await arm(p);}
  count[k]=(count[k]||0)+1;};
 const go=async p=>{for(let i=0;i<ROUNDS;i++){await act(p);await Z(rnd()*220);}};await Promise.all([go(A),go(B)]);
 for(const p of [A,B])await p.evaluate(()=>{if(!S3.on){S3.on=true;s3Listen();s3Send();}});
 let z=0;const tl=[];for(let i=0;i<100;i++){await Z(300);const w=[await A.evaluate(()=>S3.out.length),await B.evaluate(()=>S3.out.length)];if(i%6===0)tl.push(w.join('/'));if(w[0]+w[1])z=0;else if(++z>4)break;}await Z(600);console.log('waiting to be sent, over time:',tl.join(' '));
 const dump=p=>p.evaluate(P=>({jobs:['f0','f1','f2'].map(i=>byId('jobs',i)),parts:P.map(i=>+byId('parts',i).stock),sd:P.map(i=>byId('parts',i).sd),c:DB.customers[0].phone,out:S3.out.length,n:DB.jobs.length}),PID);
 const srt=o=>JSON.stringify(o,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.keys(v).sort().reduce((a,q)=>(a[q]=v[q],a),{}):v);
 let a,c,w=0;for(;w<160;w++){a=await dump(A);c=await dump(B);if(srt(a)===srt(c))break;await Z(300);}console.log('settled after',w*300,'ms');let bad=0;const ok=(x,m)=>{if(!x)bad++;console.log((x?'PASS ':'FAIL ')+m);};
 ok(srt(a)===srt(c),'both devices the same');const on=['f0','f1','f2'].map(i=>{let r;M.store.forEach((d,k)=>{if(d.k==='jobs\u0001'+i)r=JSON.parse(d.v);});return r;});ok(srt(on)===srt(a.jobs),'online the same');
 if(process.env.DBG){const d=(x,y,q)=>Object.keys(x).forEach(k=>{if(srt(x[k])!==srt(y[k]))console.log(q+k,JSON.stringify(x[k]).slice(0,300),'\n   ',JSON.stringify(y[k]).slice(0,300));});a.jobs.forEach((j,i)=>d(j,c.jobs[i],'j'+i+'.'));d(a,c,'');}
 const P=a.jobs.flatMap(j=>j.pays.map(x=>x.t)),I=a.jobs.flatMap(j=>j.items.map(x=>x.d)).filter(x=>x!=='base');ok(P.length===pays.size&&new Set(P).size===pays.size,'payments '+P.length+' of '+pays.size);ok(I.length===items.size&&new Set(I).size===items.size,'lines '+I.length+' of '+items.size);
 ok(a.jobs.every(j=>j.items.filter(x=>x.d==='base').length===1),'a line changed on both is still one line');ok(a.parts.every((s,i)=>Math.abs(s-start[i]-mv[i])<.001),'stock '+a.parts+' expected '+start.map((s,i)=>s+mv[i]));
 console.log(JSON.stringify(count),'answers lost',lost,'errors',[...new Set(errs)]);await b.close();process.exit(bad||errs.length?1:0);})().catch(e=>{console.log('ERR',e.message.slice(0,500));process.exit(1);});
