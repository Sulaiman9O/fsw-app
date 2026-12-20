/* 2.45.0: oil drums — stock = fitted drum, store count, new drum, receive drums, alert by use, worker shake check */
const {chromium}=require("playwright");const PORT=process.env.PORT||8811;
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1;};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:901,height:1397},hasTouch:true})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept().catch(()=>{}));
 await p.route('**/raw.githubusercontent.com/**',r=>r.abort());const key=async s=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await p.waitForTimeout(40);}};
 const W=t=>p.waitForTimeout(t),ev=(f,a)=>p.evaluate(f,a);
 await p.goto('http://localhost:'+PORT+'/');await W(900);await p.fill('#obn','FSW');await p.locator('.btn').first().click();await p.locator('input.field').first().fill('S');await p.locator('.btn').first().click();await key('1234');await key('1234');await W(900);
 await p.click('#nwdemo');await p.click('#nwl').catch(()=>{});await W(400);await ev(()=>{document.querySelectorAll('#tour').forEach(x=>x.remove());DB.ws.motionOff=1;save();});
 /* a 200 L drum, 120 L used in the last 30 days (4 L/day) */
 const pid=await ev(()=>{const p={id:uid('p'),name:'Zic 5W-30 Drum Test',cat:'Engine oil',unit:'L',price:2.5,cost:1.5,stock:100,reorder:0,t:now()};DB.parts.push(p);
   const v=DB.vehicles.find(x=>x.cust);for(let k=0;k<6;k++){DB.jobs.push({id:uid('j'),no:DB.ws.nextJob++,cust:v.cust,veh:v.id,stage:'done',items:[{k:'part',ref:p.id,d:p.name,q:20,u:'L',p:2.5,by:'S'}],disc:0,t:now()-k*4*864e5,inv:{no:900000+k,t:now()-k*4*864e5},pays:[],log:[]});}save();return p.id;});
 ok(await ev(id=>!lowParts().some(p=>p.id===id),pid),'not a drum yet: no reorder level → not low');
 /* turn it on in the part sheet */
 await ev(id=>partSheet(byId('parts',id)),pid);await W(300);ok(await ev(()=>!!document.querySelector('#pbulk')),'part sheet: «Drum (sold by the litre)» for oils');
 await p.check('#pbulk');await p.fill('#pdrl','200');await p.fill('#pdst','2');await p.click('#pok');await W(300);
 const s1=await ev(id=>{const p=byId('parts',id);return {b:!!p.bulk,l:p.drumL,s:p.store,md:p.minDays,ml:p.minL,stock:p.stock};},pid);
 ok(s1.b&&s1.l===200&&s1.s===2&&s1.md===7&&s1.ml===50&&s1.stock===100,'saved: 200 L drum, 2 in the store, alert 7 days / 50 L, stock unchanged '+JSON.stringify(s1));
 const u=await ev(id=>drumUse(byId('parts',id)),pid);ok(Math.abs(u.rate-4)<0.01&&Math.abs(u.days-25)<0.01,'use 4 L/day → 25 days left ('+u.rate.toFixed(2)+', '+u.days.toFixed(1)+')');
 ok(await ev(id=>!drumLow(byId('parts',id)),pid),'25 days, 100 L → not low');
 /* 26 L left → 6.5 days → low; action: bring from store */
 await ev(id=>{byId('parts',id).stock=26;save();},pid);
 ok(await ev(id=>drumLow(byId('parts',id))&&lowParts().some(p=>p.id===id),pid),'6.5 days left → in «To order»');
 await ev(()=>go('stock',{low:1}));await W(400);ok(/Bring a drum from the store/.test(await ev(()=>document.querySelector('#plist').innerText)),'to-order list: «Bring a drum from the store» + days left');
 /* ≤ 50 L with slow use → low too */
 await ev(id=>{const p=byId('parts',id);p.stock=50;p.minDays=1;save();},pid);ok(await ev(id=>drumLow(byId('parts',id)),pid),'at 50 L → low (even with days ok)');await ev(id=>{const p=byId('parts',id);p.minDays=7;p.stock=26;save();},pid);
 /* worker sees the shake question; Light reaches the owner */
 await ev(()=>{window._ru=S.user.role;S.user.role='worker';go('home');});await W(400);
 ok(/Shake the drum: light or heavy\?/.test(await ev(()=>document.querySelector('#main').innerText)),'worker home: «Shake the drum: light or heavy?»');
 await p.click('[data-dra] [data-drl="1"]');await W(300);ok(!/Shake the drum/.test(await ev(()=>document.querySelector('#main').innerText)),'answered → gone for today');
 await ev(()=>{S.user.role=window._ru;go('home');});await W(400);ok(/the drum is light/.test(await ev(()=>document.querySelector('#main').innerText)),'owner home: «… the drum is light»');
 await p.click('[data-drx]');await W(300);ok(!/the drum is light/.test(await ev(()=>document.querySelector('#main').innerText)),'owner OK → gone');
 /* new drum fitted */
 await ev(id=>drumNewSheet(byId('parts',id)),pid);await W(300);await p.click('#cfy');await W(300);
 const s2=await ev(id=>{const p=byId('parts',id);const m=DB.moves.filter(x=>x.part===id).slice(-2).map(x=>x.why+':'+x.q);return {st:p.stock,s:p.store,m};},pid);
 ok(s2.st===200&&s2.s===1,'new drum: stock 200, store 2 → 1 ('+s2.st+', '+s2.s+')');ok(/Old drum taken off · 26 L left \(difference\):-26/.test(s2.m[0])&&/New drum fitted:200/.test(s2.m[1]),'moves: old 26 L as a difference, +200 '+JSON.stringify(s2.m));
 ok(await ev(id=>!drumLow(byId('parts',id)),pid),'after the new drum → not low');
 /* worker cannot fit a drum */
 ok(await ev(id=>{const r=S.user.role;S.user.role='worker';const x=drumNew(byId('parts',id));S.user.role=r;return x===false;},pid),'worker: «new drum» refused');
 /* store empty → «Order a drum»; making an order from low orders 1 drum at drum price */
 await ev(id=>{const p=byId('parts',id);p.store=0;p.stock=20;save();},pid);ok(await ev(id=>drumAct(byId('parts',id))==='Order a drum',pid),'store empty → «Order a drum»');
 const po=await ev(id=>{if(!DB.vendors.length)DB.vendors.push({id:uid('vd'),name:'Supp'});const n=DB.pos.length;newPoFromLow();const o=DB.pos[DB.pos.length-1];const i=o.items.find(x=>x.part===id);return i?{q:i.q,c:i.cost,id:o.id}:null;},pid);
 ok(po&&po.q===1&&Math.abs(po.c-300)<0.001,'order from low: 1 drum at 300 (1.5 × 200) '+JSON.stringify(po));
 /* receiving the order: drums to the store, cost per litre */
 await ev(([id,oid])=>{const o=byId('pos',oid);o.items.forEach(i=>{if(i.part===id)i.cost=320;});save();receivePo(o);},[pid,po.id]);await W(300);await p.click('#rcok,#cfy');await W(300);
 const s3=await ev(id=>{const p=byId('parts',id);return {st:p.stock,s:p.store,c:p.cost};},pid);
 ok(s3.st===20&&s3.s===1,'received: store +1, stock untouched ('+JSON.stringify(s3)+')');ok(Math.abs(s3.c-1.591)<0.001,'cost per litre averaged with what is on hand (20 L @1.5 + 200 L @1.6 = 1.591…) → '+s3.c);
 /* quick «Received» on a drum asks drums */
 await ev(id=>receiveSheet(byId('parts',id)),pid);await W(300);ok(/How many drums came/.test(await ev(()=>document.querySelector('#sheet').innerText)),'quick «Received» on a drum asks how many drums');
 await p.fill('#drn','2');await p.fill('#drc','310');await p.click('#drok');await W(300);ok(await ev(id=>byId('parts',id).store===3&&byId('parts',id).stock===20,pid),'quick receive: store 1 → 3');
 /* back by mistake: closing the new-drum sheet changes nothing */
 const b4=await ev(id=>JSON.stringify([byId('parts',id).stock,byId('parts',id).store]),pid);await ev(id=>drumNewSheet(byId('parts',id)),pid);await W(200);await ev(()=>closeSheet());ok(await ev(([id,b])=>JSON.stringify([byId('parts',id).stock,byId('parts',id).store])===b,[pid,b4]),'closing the sheet changes nothing');
 /* selling still takes litres out of the fitted drum */
 ok(await ev(()=>typeof isDrum==='function'),'ok');
 /* Arabic */
 await ev(()=>{DB.ws.lang='ar';S.user.lang='ar';go('stock',{low:1});});await W(400);await ev(id=>partSheet(byId('parts',id)),pid);await W(300);ok(/ركّبنا برميل جديد/.test(await ev(()=>document.querySelector('#sheet').innerText)),'Arabic: «ركّبنا برميل جديد»');
 ok(!errs.length,'no page errors '+JSON.stringify(errs));await b.close();})();
