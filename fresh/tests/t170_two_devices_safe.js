/* 2.46.2 — two devices, fake Firebase, made-up data. Each block is a loss found in the audit of 27 Dec 2026:
   1 payment while the other device changes the job · 2 typed note and price · 3 one customer edited on both · 4 restore of a backup
   5 a device whose storage was emptied · 6 closed on the other device meanwhile · 7 mass delete lock · 8 update from the old sync
   9 a device opened without internet while the other one takes a payment
   Usage: node -r ./serve_hook.js t170_two_devices_safe.js [block numbers] */
const {chromium}=require('playwright');const M=require('./fbmock.js');const only=process.argv.slice(2).map(Number);
(async()=>{const b=await chromium.launch();const errs=[],R=[];const ok=(c,m)=>{R.push(!!c);console.log((c?'PASS ':'FAIL ')+m);};const run=n=>!only.length||only.includes(n);
 const W=(p,ms)=>p.waitForTimeout(ms);const key=async(p,s)=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await W(p,30);}};
 const mk=async old=>{const ctx=await b.newContext({viewport:{width:412,height:900}});await M.attach(ctx);await ctx.addInitScript(M.init);if(old)await ctx.addInitScript(()=>{try{if(!sessionStorage.getItem('upd')&&!localStorage.getItem('__upd'))localStorage.setItem('ws_sync3','0');}catch(e){}});
   const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.route('**/raw.githubusercontent.com/**',r=>r.abort());return p;};
 const clean=p=>p.evaluate(()=>{closeSheet();const t=document.getElementById('tour');if(t)t.remove();DB.ws.motionOff=1;S.user=DB.users[0];go('home');});
 const setup=async p=>{await p.goto('http://localhost:8811/');await W(p,500);await p.fill('#obn','Garage');await p.locator('.btn').first().click();await p.locator('input.field').first().fill('S');await p.locator('.btn').first().click();await key(p,'1234');await key(p,'1234');await W(p,600);await p.click('#nwdemo');await p.click('#nwl').catch(()=>{});await W(p,200);await clean(p);
   await p.evaluate(()=>go('settings'));await W(p,150);await p.fill('#syem','shop@test.com');await p.fill('#sypw','secret1');await p.click('#syin');await W(p,1800);await clean(p);};
 const join=async p=>{await p.goto('http://localhost:8811/');await W(p,500);await p.click('#objoin');await p.fill('#jem','shop@test.com');await p.fill('#jpw','secret1');await p.click('#jgo');await W(p,1800);await clean(p);};
 const pair=async old=>{M.store.clear();const A=await mk(old),B=await mk(old);await setup(A);await join(B);return [A,B];};
 const job=async(A,B,id,part)=>{await A.evaluate(([id,part])=>{const v=DB.vehicles[0],c=byId('customers',v.cust);const p=part?DB.parts.find(x=>+x.stock>=3):null;DB.jobs.push({id,no:DB.ws.nextJob++,dev:syncDev(),cust:v.cust,veh:v.id,km:5,stage:'work',items:[p?{k:'part',ref:p.id,d:'Filter',q:2,u:'',p:5,cost:1}:{k:'part',d:'Test part',q:1,u:'',p:10,cost:1,custPart:1}],disc:0,t:Date.now(),by:'S',log:[[Date.now(),'open']],pays:[]});save();go('job',{id});},[id,part]);await W(A,1200);
   if(!await B.evaluate(id=>!!byId('jobs',id),id))ok(false,id+' did not reach B');};
 const j=(p,id)=>p.evaluate(id=>{const j=byId('jobs',id);return j&&{inv:j.inv?j.inv.no:0,stage:j.stage,pays:(j.pays||[]).map(x=>x.amt),notes:j.notes||'',km:j.km,items:j.items.map(i=>[i.d,i.q,i.p])};},id);
 const pay=async(p,open)=>{if(open){await p.click('#jpay');await W(p,250);if(await p.$('#ckany')){await p.click('#ckany');await W(p,250);}}else await p.click('[data-pm="Cash"]');};
 if([1,2,3,4,6,7].some(run)){const [A,B]=await pair();
  if(run(1)){await job(A,B,'jT1',1);const pid=await A.evaluate(()=>byId('jobs','jT1').items[0].ref),s0=await A.evaluate(i=>byId('parts',i).stock,pid);
   await pay(A,1);await B.evaluate(()=>{byId('jobs','jT1').notes='from B';save();});await W(A,1300);await pay(A);await W(A,1500);const a=await j(A,'jT1'),x=await j(B,'jT1');
   ok(a.inv&&a.pays.length===1&&a.pays[0]===10&&a.stage==='done','1a. payment and invoice kept here '+JSON.stringify(a));ok(JSON.stringify(a)===JSON.stringify(x)&&x.notes==='from B','1b. the other device has the same, with its note');
   ok(await B.evaluate(i=>byId('parts',i).stock,pid)===s0-2,'1c. stock left once');}
  if(run(2)){await job(A,B,'jT2');await A.click('#jnotes');await A.keyboard.type('Customer wants ');await B.evaluate(()=>{byId('jobs','jT2').km=777;save();});await W(A,1300);await A.keyboard.type('old parts');await A.evaluate(()=>document.activeElement.blur());await W(A,1300);
   let x=await j(B,'jT2');ok(x.notes==='Customer wants old parts'&&x.km===777,'2a. typed note kept, other change too '+JSON.stringify(x));
   await A.evaluate(()=>{closeSheet();editItemSheet(byId('jobs','jT2'),0);});await A.fill('#ep','25');await B.evaluate(()=>{const j=byId('jobs','jT2');j.km=888;j.items[0].q=2;j.items.unshift({k:'labour',d:'From B',q:1,p:1});save();});await W(A,1300);await A.click('#eok');await W(A,1300);
   x=await j(B,'jT2');ok(x.km===888&&x.items.length===2&&x.items.some(i=>i[0]==='Test part'&&i[2]===25)&&x.items.some(i=>i[0]==='From B'),'2b. typed price kept on its line '+JSON.stringify(x.items));ok(JSON.stringify(x)===JSON.stringify(await j(A,'jT2')),'2c. both devices the same');}
  if(run(3)){const cid=await A.evaluate(()=>DB.customers[0].id);await Promise.all([A.evaluate(c=>{byId('customers',c).name='New Name';save();},cid),B.evaluate(c=>{byId('customers',c).phone='99990000';save();},cid)]);await W(A,1800);
   const g=p=>p.evaluate(c=>{const x=byId('customers',c);return x.name+'|'+x.phone;},cid);ok(await g(A)==='New Name|99990000'&&await g(B)==='New Name|99990000','3. same moment, name on one and phone on the other: both kept '+await g(A)+' / '+await g(B));}
  if(run(4)){await job(A,B,'jOLD');await A.evaluate(()=>{window.__old=JSON.stringify(DB);});await B.evaluate(()=>{const v=DB.vehicles[0];DB.customers.push({id:'cNEW',name:'New',t:Date.now()});DB.jobs.push({id:'jNEW',no:DB.ws.nextJob++,dev:syncDev(),cust:v.cust,veh:v.id,km:1,stage:'work',items:[],t:Date.now(),by:'B',log:[],pays:[]});byId('jobs','jOLD').notes='newer';save();});await W(B,900);
   await A.evaluate(()=>{DB.jobs=DB.jobs.filter(x=>x.id!=='jOLD');save();});await W(A,1200);
   const rs=()=>A.evaluate(()=>{S.user=DB.users[0];go('settings');document.querySelector('#srs').click();const dt=new DataTransfer();dt.items.add(new File([window.__old],'b.json'));document.querySelector('#rf').files=dt.files;document.querySelector('#rok').click();});
   await rs();await W(A,400);const txt=await A.evaluate(()=>document.querySelector('#sheet').innerText);await A.click('#cfy');await W(A,1500);
   for(const [n,p] of [['A',A],['B',B]])ok(await p.evaluate(()=>!!byId('jobs','jNEW')&&!!byId('customers','cNEW')&&!!byId('jobs','jOLD')),'4. '+n+': new job and customer stay, the deleted job is back');
   ok(/missing|الناقص/i.test(txt),'4c. the question says what happens: '+txt.replace(/\s+/g,' ').slice(0,120));await clean(A);}
  if(run(6)){await job(A,B,'jT6',1);const pid=await A.evaluate(()=>byId('jobs','jT6').items[0].ref),s0=await A.evaluate(i=>byId('parts',i).stock,pid);await B.evaluate(()=>go('job',{id:'jT6'}));await W(B,200);await pay(A,1);await pay(B,1);await pay(B);await W(A,1500);await pay(A);await W(A,1300);
   const a=await j(A,'jT6');ok(a.pays.length===1&&a.inv&&await A.evaluate(()=>S.r)==='inv','6a. closed on B while the sheet was open on A: one payment, one invoice '+JSON.stringify(a.pays));ok(await A.evaluate(i=>byId('parts',i).stock,pid)===s0-2,'6b. stock left once');await clean(A);
   await job(A,B,'jT7');await pay(A,1);await B.evaluate(()=>{byId('jobs','jT7').items.push({k:'labour',d:'x',q:1,p:4});save();});await W(A,1300);await pay(A);await W(A,300);ok(!(await j(A,'jT7')).inv&&/14\.000/.test(await A.evaluate(()=>(document.querySelector('#sheet')||{}).innerText||'')),'6c. total changed meanwhile: asks again with the new total');await clean(A);
   await job(A,B,'jT8');await pay(A,1);await B.evaluate(()=>{DB.jobs=DB.jobs.filter(j=>j.id!=='jT8');save();});await W(A,1300);const ni=await A.evaluate(()=>DB.ws.nextInv);await pay(A);await W(A,600);ok(!(await j(A,'jT8'))&&await A.evaluate(()=>DB.ws.nextInv)===ni,'6d. deleted on B: no invoice number used up');await clean(A);}
  if(run(7)){await A.evaluate(()=>{for(let i=0;i<40;i++)DB.customers.push({id:'cm'+i,name:'M'+i,t:1});save();});await W(A,1800);const n=await B.evaluate(()=>[DB.customers.length,DB.jobs.length]);await A.evaluate(()=>{DB.customers=[];DB.jobs=[];DB.vehicles=[];save();});await W(A,2000);
   const c=p=>p.evaluate(()=>[DB.customers.length,DB.jobs.length]);ok(String(await c(A))===String(n)&&String(await c(B))===String(n),'7a. customers and jobs vanish on one device: put back, nothing deleted '+n+' → '+await c(A)+' / '+await c(B));
   await A.evaluate(()=>{DB.customers=DB.customers.filter(x=>x.id!=='cm1');save();});await W(A,1000);ok(!await B.evaluate(()=>!!byId('customers','cm1')),'7b. deleting one customer still works');
   await A.evaluate(()=>{wipeData();});await W(A,2500);ok((await c(B))[0]===0,'7c. «Delete all data» still deletes everywhere '+await c(B));}
  await A.context().close();await B.context().close();}
 if(run(5)){const [A,B]=await pair();await A.evaluate(()=>{for(let i=0;i<30;i++)DB.customers.push({id:'cm'+i,name:'M'+i,t:1});save();});await W(A,1500);const c=p=>p.evaluate(()=>[!!DB.ws,DB.customers.length,DB.jobs.length,DB.parts.length]);const n=await c(B);
  /* a change made without internet, then the storage is lost */
  await A.evaluate(async()=>{S3.on=false;byId('customers','cm3').name='Offline name';save();await flushNow();});await W(A,500);
  await A.evaluate(()=>new Promise(r=>{syncStop();const tx=IDB.transaction('d','readwrite');tx.objectStore('d').clear();tx.oncomplete=()=>{STORE.err='x';r();};}));await A.reload();await W(A,3000);
  ok(String(await c(A))===String(n)&&String(await c(B))===String(n),'5a. emptied device gets everything back, the other loses nothing '+n+' → '+await c(A)+' / '+await c(B));
  ok(await B.evaluate(()=>byId('customers','cm3').name)==='Offline name','5b. its unsent change is not lost');let del=0;M.store.forEach((d,k)=>{if(/\/rec\/(jobs|customers|vehicles)/.test(k)&&d.del)del++;});ok(!del,'5c. nothing marked deleted online');
  await A.evaluate(()=>new Promise(r=>{syncStop();const tx=IDB.transaction('d','readwrite');const s=tx.objectStore('d');s.openCursor().onsuccess=e=>{const q=e.target.result;if(!q)return;if(/^r:(customers|jobs)/.test(q.key))q.delete();q.continue();};tx.oncomplete=()=>{STORE.err='x';r();};}));await A.reload();await W(A,3000);
  ok(String(await c(A))===String(n)&&String(await c(B))===String(n),'5d. only part of the storage lost: same '+await c(A)+' / '+await c(B));await A.context().close();await B.context().close();}
 if(run(8)){const [A,B]=await pair(true);ok(await A.evaluate(()=>!S3.on&&SYNC.on),'8. both start on the old sync');await job(A,B,'jU');
  /* A changes things without internet on the old version, B changes the same job; then both get the update */
  await A.evaluate(()=>{syncStop();const j=byId('jobs','jU');j.items.push({k:'labour',d:'Offline line',q:1,p:3});j.pays.push({m:'Cash',amt:1,t:5,by:'A'});const p=DB.parts.find(x=>+x.stock>=3);window.P=p.id;mv(p,-1,'t');DB.customers.push({id:'cOFF',name:'Off',t:1});save();});const pid=await A.evaluate(()=>P),s0=await B.evaluate(i=>byId('parts',i).stock,pid);await W(A,600);
  await B.evaluate(i=>{const j=byId('jobs','jU');j.km=4321;mv(byId('parts',i),-1,'t');save();},pid);await W(B,900);
  for(const p of [A,B]){await p.evaluate(()=>{localStorage.setItem('__upd','1');localStorage.removeItem('ws_sync3');});await p.reload();await W(p,2200);}
  const st=p=>p.evaluate(i=>{const j=byId('jobs','jU');return JSON.stringify([S3.on,j.km,j.items.map(x=>x.d),j.pays.length,byId('parts',i).stock,!!byId('customers','cOFF')]);},pid);const a=await st(A),x=await st(B);
  ok(a===x&&a===JSON.stringify([true,4321,['Test part','Offline line'],1,s0-2,true]),'8b. after the update nothing lost or doubled '+a+' / '+x);
  /* switched back to the old sync: takes everything from online first */
  await B.evaluate(()=>localStorage.setItem('ws_sync3','0'));await B.reload();await W(B,2500);await B.evaluate(()=>{byId('customers','cOFF').name='Back';save();});await W(B,1200);ok(await A.evaluate(()=>byId('customers','cOFF').name)==='Back'&&await A.evaluate(()=>byId('jobs','jU').items.length)===2,'8c. one device back on the old sync still works with the new');}
 if(run(9)){const [A,B]=await pair();await job(A,B,'jN');await A.evaluate(()=>localStorage.setItem('__fbOff','1'));
  await B.evaluate(()=>{const j=byId('jobs','jN');j.pays.push({m:'Cash',amt:10,t:1,by:'B'});j.stage='done';j.inv={no:DB.ws.nextInv++,t:Date.now(),total:10};save();});await W(B,900);
  await A.reload();await W(A,2500);await A.evaluate(()=>{byId('jobs','jN').notes='written without internet';save();});await W(A,900);ok(!(await j(A,'jN')).inv,'9. opened without internet: shows the old copy');
  await A.evaluate(()=>{localStorage.setItem('__fbOff','0');window.dispatchEvent(new Event('online'));});await W(A,3500);const a=await j(A,'jN'),x=await j(B,'jN');
  ok(x.inv&&x.pays.length===1&&x.stage==='done'&&x.notes==='written without internet'&&JSON.stringify(a)===JSON.stringify(x),'9b. internet back: the invoice and payment stay, and the note is added '+JSON.stringify([a,x]));await A.context().close();await B.context().close();}
 console.log('errors',[...new Set(errs)]);console.log(R.filter(x=>x).length+'/'+R.length);await b.close();process.exit(R.every(x=>x)&&!errs.length?0:1);})().catch(e=>{console.log('ERR',e.message.slice(0,600));process.exit(1);});
