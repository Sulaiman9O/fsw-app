/* 2.45.0: job card checks — 8-digit phone, «Missing:» line, check before closing (Fix now / Close anyway) */
const {chromium}=require("playwright");const PORT=process.env.PORT||8811;
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1;};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:901,height:1397},hasTouch:true})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept().catch(()=>{}));
 await p.route('**/raw.githubusercontent.com/**',r=>r.abort());const key=async s=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await p.waitForTimeout(40);}};
 const W=t=>p.waitForTimeout(t),ev=(f,a)=>p.evaluate(f,a);
 await p.goto('http://localhost:'+PORT+'/');await W(900);await p.fill('#obn','FSW');await p.locator('.btn').first().click();await p.locator('input.field').first().fill('S');await p.locator('.btn').first().click();await key('1234');await key('1234');await W(900);
 await p.click('#nwdemo');await p.click('#nwl').catch(()=>{});await W(400);await ev(()=>{document.querySelectorAll('#tour').forEach(x=>x.remove());DB.ws.motionOff=1;save();});
 ok(await ev(()=>['91234567','9123 4567','+96891234567','0096891234567','96891234567','9123-4567'].every(phoneOk)&&!['9123456','','912345678','abc','+9689123456'].some(phoneOk)),'phoneOk: 8 digits, +968/00968/968 and spaces ignored; 7 digits/empty refused');
 /* customer sheet warning */
 await ev(()=>custSheet());await W(300);await p.fill('#cp','9123456');await W(150);
 ok(await ev(()=>{const w=document.querySelector('.phw');return w&&!w.hidden&&/8 digits/.test(w.textContent);}),'customer sheet: «Phone number must be 8 digits» under the field');
 await p.fill('#cp','+968 9123 4567');await W(150);ok(await ev(()=>document.querySelector('.phw').hidden),'+968 9123 4567 → warning gone');
 await p.fill('#cp','9123456');await p.fill('#cn','Short Phone');await p.click('#cok');await W(300);ok(await ev(()=>DB.customers.some(c=>c.name==='Short Phone')),'saving is still allowed');
 /* new car in: phone field */
 await ev(()=>go('newjob'));await W(300);await p.click('#nclr').catch(()=>{});await W(200);await p.fill('#nphone','12345');await W(150);ok(await ev(()=>{const w=document.querySelector('.phw');return w&&!w.hidden;}),'new car in: warning under the phone');
 /* job with nothing: Missing line */
 const jid=await ev(()=>{const c={id:uid('c'),name:'Walk-in',phone:'',t:now()};DB.customers.push(c);const v={id:uid('v'),cust:c.id,make:'Toyota',model:'Corolla',year:'2015',plate:'',t:now()};DB.vehicles.push(v);
   const j={id:uid('j'),no:DB.ws.nextJob++,cust:c.id,veh:v.id,km:0,stage:'work',items:[{k:'part',d:'Oil filter',q:1,u:'',p:2,by:'S'}],disc:0,t:now(),by:'S',log:[],pays:[]};DB.jobs.push(j);save();go('job',{id:j.id});return j.id;});await W(400);
 const ml=await ev(()=>(document.querySelector('.jmiss')||{}).innerText||'');ok(/Missing:/.test(ml)&&/phone/.test(ml)&&/plate/.test(ml)&&/current km/.test(ml)&&/car photo/.test(ml),'«Missing:» phone, plate, current km, car photo ('+ml.replace(/\n/g,' ')+')');
 await p.click('[data-jmiss="km"]');await W(300);ok(await ev(()=>/Odometer|km/i.test(document.querySelector('#sheet').innerText)),'tap «current km» → km sheet');await ev(()=>closeSheet());
 await p.click('[data-jmiss="plate"]');await W(300);ok(await ev(()=>!!document.querySelector('#vp')),'tap «plate» → car sheet');await ev(()=>closeSheet());
 await p.click('[data-jmiss="phone"]');await W(300);ok(await ev(()=>!!document.querySelector('#cp')),'tap «phone» → customer sheet');await ev(()=>closeSheet());
 /* before closing: Walk-in + no phone → reminder sheet */
 await ev(()=>render());await W(300);await p.click('#jpay');await W(300);
 const sh=await ev(()=>document.querySelector('#sheet').innerText);ok(/Before closing/.test(sh)&&/Walk-in/.test(sh)&&/No phone number/.test(sh),'close: «Before closing» lists Walk-in and no phone');
 await p.click('#ckfix');await W(300);ok(await ev(()=>!!document.querySelector('#cn')),'«Fix now» opens the customer');await p.fill('#cn','Ali Test');await p.fill('#cp','9876 5432');await p.click('#cok');await W(300);
 await p.click('#jpay');await W(300);ok(await ev(()=>!!document.querySelector('#pmlater')&&!/Before closing/.test(document.querySelector('#sheet').innerText)),'fixed → closing goes straight to payment');await ev(()=>closeSheet());
 /* Close anyway */
 const j2=await ev(()=>{const j0=byId('jobs',S.p.id);const c={id:uid('c'),name:'Walk-in',phone:'',t:now()};DB.customers.push(c);const j=JSON.parse(JSON.stringify(j0));j.id=uid('j');j.no=DB.ws.nextJob++;j.cust=c.id;j.log=[];DB.jobs.push(j);save();go('job',{id:j.id});return j.id;});await W(300);
 await p.click('#jpay');await W(300);await p.click('#ckany');await W(300);ok(await ev(()=>!!document.querySelector('#pmlater')),'«Close anyway» → payment sheet');
 await p.click('#pmlater');await W(400);await p.click('#plok');await W(400);ok(await ev(id=>isInvoiced(byId('jobs',id))&&/Closed with missing: name, phone/.test(byId('jobs',id).log.map(x=>x[1]).join('|')),j2),'closed, and the job history says what was missing');
 /* sale without car: phone only */
 ok(await ev(()=>{const c={id:uid('c'),name:'Counter',phone:'',t:now()};DB.customers.push(c);const j={id:uid('j'),kind:'sale',cust:c.id,veh:'',items:[],stage:'new'};return jobMissing(j).map(x=>x[0]).join(',')==='phone';}),'sale without a car: only the phone');
 /* complete job: no line */
 ok(await ev(id=>{const j=byId('jobs',id),v=vehOf(j);v.plate='12345 A';j.km=100000;v.ph=['x'];save();render();return !document.querySelector('.jmiss');},jid),'all filled → no «Missing:» line');
 /* Arabic */
 await ev(id=>{const j=byId('jobs',id);vehOf(j).plate='';DB.ws.lang='ar';S.user.lang='ar';save();go('job',{id});},jid);await W(400);ok(/بيانات ناقصة:/.test(await ev(()=>(document.querySelector('.jmiss')||{}).innerText||'')),'Arabic: «بيانات ناقصة:»');
 ok(!errs.length,'no page errors '+JSON.stringify(errs));await b.close();})();
