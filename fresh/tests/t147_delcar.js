/* 2.45.0: owner deletes a car added twice by mistake; refused when the car has any visit, estimate or reminder; workers never see it */
const {chromium}=require('playwright');const PORT=process.env.PORT||8811;
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1;};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:400,height:868}})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept().catch(()=>{}));
 await p.route('**/raw.githubusercontent.com/**',r=>r.abort());const key=async s=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await p.waitForTimeout(40);}};
 await p.goto('http://localhost:'+PORT+'/');await p.waitForTimeout(900);await p.fill('#obn','FSW');await p.locator('.btn').first().click();await p.locator('input.field').first().fill('S');await p.locator('.btn').first().click();await key('1234');await key('1234');await p.waitForTimeout(900);
 await p.click('#nwdemo');await p.click('#nwl').catch(()=>{});await p.waitForTimeout(400);await p.evaluate(()=>document.querySelectorAll('#tour').forEach(x=>x.remove()));
 /* a customer with the real car (has a visit) and a duplicate (nothing on it) */
 const A=await p.evaluate(()=>{const used=DB.vehicles.find(v=>DB.jobs.some(j=>j.veh===v.id));const c=byId('customers',used.cust);
   const dup={id:uid('v'),cust:c.id,make:'BYD',model:'Seal EV',year:'2024',plate:'',vin:'',km:'1247'};DB.vehicles.push(dup);
   const remCar={id:uid('v'),cust:c.id,make:'BYD',model:'Seal EV',year:'2023',plate:''};DB.vehicles.push(remCar);DB.reminders=DB.reminders||[];DB.reminders.push({id:uid('r'),veh:remCar.id,cust:c.id,due:now()+864e5,sent:false});
   save();return {cust:c.id,used:used.id,dup:dup.id,rem:remCar.id,n:DB.vehicles.length,jobs:DB.jobs.length,remN:DB.reminders.length};});
 const sees=async id=>{await p.evaluate(([c,v])=>{closeSheet();vehSheet(byId('customers',c),byId('vehicles',v));},[A.cust,id]);await p.waitForTimeout(300);return !!(await p.$('#vdelcar'));};
 ok(!(await sees(A.used)),'car with a visit: no delete button');
 ok(!(await sees(A.rem)),'car with a reminder: no delete button');
 ok(await sees(A.dup),'duplicate car with nothing on it: delete button shown');
 await p.click('#vdelcar');await p.waitForTimeout(300);ok(/2024|Seal/.test(await p.textContent('#sheet h3')),'confirm names the car');
 await p.click('#cfy');await p.waitForTimeout(400);
 const B=await p.evaluate(A=>({gone:!byId('vehicles',A.dup),n:DB.vehicles.length,jobs:DB.jobs.length,remN:DB.reminders.length,used:!!byId('vehicles',A.used),aud:DB.audit.slice(-1)[0],scr:S.s}),A);
 ok(B.gone&&B.n===A.n-1,'only the duplicate is deleted');ok(B.used&&B.jobs===A.jobs&&B.remN===A.remN,'other car, jobs and reminders untouched');
 ok(B.aud.a==='delete'&&/BYD Seal EV/.test(B.aud.d),'audit written');
 /* the function itself refuses a car with history */
 ok(await p.evaluate(A=>{deleteCar(byId('vehicles',A.used));return !!byId('vehicles',A.used);},A),'deleteCar refuses a car with a visit');
 /* Arabic */
 await p.evaluate(()=>{DB.ws.lang='ar';S.user.lang='ar';langApply();});const d2=await p.evaluate(c=>{const v={id:uid('v'),cust:c,make:'BYD',model:'Seal'};DB.vehicles.push(v);return v.id;},A.cust);
 await sees(d2);ok(/حذف السيارة/.test(await p.textContent('#vdelcar')),'Arabic button');
 /* worker/manager without delete permission never sees it */
 for(const r of ['manager','worker']){const R=await p.evaluate(([c,v,r])=>{const u=S.user;S.user=Object.assign({},u,{role:r,perm:{}});closeSheet();vehSheet(byId('customers',c),byId('vehicles',v));const seen=!!document.querySelector('#vdelcar');deleteCar(byId('vehicles',v));const still=!!byId('vehicles',v);S.user=u;closeSheet();return {seen,still};},[A.cust,d2,r]);
   ok(!R.seen&&R.still,r+': no button, delete refused');}
 ok(errs.length===0,'no page errors '+errs.join(' | '));await b.close();})();
