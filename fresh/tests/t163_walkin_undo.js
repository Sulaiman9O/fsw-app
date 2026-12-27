/* 2.45.1: «Continue as walk-in» with a confirmation; the Undo bar sits at the top and goes away */
const {chromium}=require("playwright");const PORT=process.env.PORT||8811;
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1;};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:901,height:1397},hasTouch:true})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept().catch(()=>{}));
 await p.route('**/raw.githubusercontent.com/**',r=>r.abort());const key=async s=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await p.waitForTimeout(40);}};
 const W=t=>p.waitForTimeout(t),ev=(f,a)=>p.evaluate(f,a);
 await p.goto('http://localhost:'+PORT+'/');await W(900);await p.fill('#obn','FSW');await p.locator('.btn').first().click();await p.locator('input.field').first().fill('S');await p.locator('.btn').first().click();await key('1234');await key('1234');await W(900);
 await p.click('#nwdemo');await p.click('#nwl').catch(()=>{});await W(400);await ev(()=>{document.querySelectorAll('#tour').forEach(x=>x.remove());DB.ws.motionOff=1;save();});
 const jid=await ev(()=>{const c={id:uid('c'),name:'Walk-in',phone:'',t:now()};DB.customers.push(c);const v={id:uid('v'),cust:c.id,make:'Toyota',model:'Yaris',plate:'1 A',t:now()};DB.vehicles.push(v);
   const j={id:uid('j'),no:DB.ws.nextJob++,cust:c.id,veh:v.id,km:1000,stage:'work',items:[{k:'labour',d:'Engine Oil Change',q:1,u:'',p:2.5,by:'S'},{k:'labour',d:'Wash',q:1,u:'',p:1,by:'S'}],disc:0,t:now(),by:'S',log:[],pays:[]};DB.jobs.push(j);save();go('job',{id:j.id});return j.id;});await W(400);
 await p.click('#jpay');await W(300);ok(await ev(()=>!!document.querySelector('#ngwalk')),'name sheet has «Continue as walk-in»');
 await p.click('#ngwalk');await W(300);ok(await ev(()=>/Continue without the customer/.test(document.querySelector('#sheet').innerText)&&!!document.querySelector('#cfy')),'asks to confirm first');
 /* back = nothing happens */
 await ev(()=>closeSheet());await W(200);ok(await ev(id=>!isInvoiced(byId('jobs',id))&&!/walk-in \(no name\)/.test(byId('jobs',id).log.map(x=>x[1]).join('|')),jid),'cancel → nothing done');
 await p.click('#jpay');await W(300);await p.click('#ngwalk');await W(300);await p.click('#cfy');await W(400);
 ok(await ev(()=>!!document.querySelector('#pmlater')&&!/Before closing/.test(document.querySelector('#sheet').innerText)),'confirmed → straight to payment (no second reminder)');
 await p.click('#pmlater');await W(400);await p.click('#plok');await W(400);ok(await ev(id=>isInvoiced(byId('jobs',id))&&/Closed as walk-in \(no name\)/.test(byId('jobs',id).log.map(x=>x[1]).join('|')),jid),'closed, written in the job history');
 /* undo bar */
 const j2=await ev(()=>{const j0=DB.jobs.find(j=>!isInvoiced(j)&&j.stage!=='estimate'&&(j.items||[]).length>1)||(()=>{const v=DB.vehicles.find(x=>x.cust);const j={id:uid('j'),no:DB.ws.nextJob++,cust:v.cust,veh:v.id,stage:'work',items:[{k:'labour',d:'A',q:1,p:1,by:'S'},{k:'labour',d:'B',q:1,p:1,by:'S'}],disc:0,t:now(),log:[],pays:[]};DB.jobs.push(j);save();return j;})();go('job',{id:j0.id});return j0.id;});await W(400);
 const n0=await ev(id=>byId('jobs',id).items.length,j2);await ev(()=>{const r=document.querySelector('[data-i]');r&&r.dispatchEvent(new Event('contextmenu'));});
 await ev(id=>{const j=byId('jobs',id);const it0=j.items.splice(0,1)[0];save();render();undoBar('Removed '+it0.d,()=>{j.items.splice(0,0,it0);save();render();});},j2);await W(300);
 const pos=await ev(()=>{const u=document.querySelector('#undob').getBoundingClientRect();return {top:u.top,bottom:u.bottom,h:innerHeight};});ok(pos.top<140&&pos.bottom<pos.h/2,'undo bar is at the top '+JSON.stringify(pos));
 await p.click('#undob .ubu');await W(300);ok(await ev(([id,n])=>byId('jobs',id).items.length===n,[j2,n0]),'Undo still works');
 await ev(()=>undoBar('Removed X',()=>{}));await W(500);await p.mouse.click(450,900);await W(200);ok(await ev(()=>document.querySelector('#undob').hidden),'tap elsewhere hides it');
 await ev(()=>undoBar('Removed X',()=>{}));await W(200);await p.click('#undob .ubx');ok(await ev(()=>document.querySelector('#undob').hidden),'✕ hides it');
 await ev(()=>undoBar('Removed X',()=>{}));await W(4300);ok(await ev(()=>document.querySelector('#undob').hidden),'goes away by itself after 4 s');
 /* Arabic */
 await ev(()=>{DB.ws.lang='ar';S.user.lang='ar';const c={id:uid('c'),name:'Walk-in',t:now()};DB.customers.push(c);const v=DB.vehicles[0];const j={id:uid('j'),no:DB.ws.nextJob++,cust:c.id,veh:v.id,stage:'work',items:[{k:'labour',d:'X',q:1,p:1,by:'S'}],disc:0,t:now(),log:[],pays:[]};DB.jobs.push(j);save();go('job',{id:j.id});});await W(400);
 await p.click('#jpay');await W(300);ok(/المتابعة كعميل عابر/.test(await ev(()=>document.querySelector('#sheet').innerText)),'Arabic button');await p.click('#ngwalk');await W(300);ok(/هل تريد المتابعة دون اسم العميل/.test(await ev(()=>document.querySelector('#sheet').innerText)),'Arabic confirmation');
 ok(!errs.length,'no page errors '+JSON.stringify(errs));await b.close();})();
