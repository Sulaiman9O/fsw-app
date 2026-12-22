/* 2.45.2: cost typed on the part page fills the open order line */
const {chromium}=require("playwright");const PORT=process.env.PORT||8811;
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1;};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:901,height:1397},hasTouch:true})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept().catch(()=>{}));
 await p.route('**/raw.githubusercontent.com/**',r=>r.abort());const key=async s=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await p.waitForTimeout(40);}};
 const W=t=>p.waitForTimeout(t),ev=(f,a)=>p.evaluate(f,a);
 await p.goto('http://localhost:'+PORT+'/');await W(900);await p.fill('#obn','FSW');await p.locator('.btn').first().click();await p.locator('input.field').first().fill('S');await p.locator('.btn').first().click();await key('1234');await key('1234');await W(900);
 await p.click('#nwdemo');await p.click('#nwl').catch(()=>{});await W(400);await ev(()=>{document.querySelectorAll('#tour').forEach(x=>x.remove());DB.ws.motionOff=1;save();});
 const r=await ev(()=>{if(!DB.vendors.length)DB.vendors.push({id:uid('vd'),name:'G'});const pt={id:uid('p'),name:'Mitsubishi Oil Filter MZ691140',cat:'Oil filters',unit:'pc',price:2.5,cost:0,stock:0,t:now()};DB.parts.push(pt);S.user.role='worker';
   const o=newPo(DB.vendors[0].id,[{part:pt.id,q:20,cost:0}]);const o2=newPo(DB.vendors[0].id,[{part:pt.id,q:5,cost:1.9}]);const o3=newPo(DB.vendors[0].id,[{part:pt.id,q:5,cost:0}]);o3.status='received';go('po',{id:o.id});return {pt:pt.id,o:o.id,o2:o2.id,o3:o3.id};});await W(400);
 await p.click('[data-ol="0"]');await W(300);await p.click('#olpt');await W(400);await p.fill('#pco','1.680');await p.click('#pok');await W(400);
 const x=await ev(i=>({l:byId('pos',i.o).items[0].cost,l2:byId('pos',i.o2).items[0].cost,l3:byId('pos',i.o3).items[0].cost,txt:document.querySelector('#main').innerText}),r);
 ok(x.l===1.68,'order line got the cost ('+x.l+')');ok(/cost 1\.680/.test(x.txt),'order screen shows «cost 1.680»');ok(x.l2===1.9,'a line with its own price is kept ('+x.l2+')');ok(x.l3===0,'received order untouched');
 ok(!errs.length,'no page errors '+JSON.stringify(errs));await b.close();})();
