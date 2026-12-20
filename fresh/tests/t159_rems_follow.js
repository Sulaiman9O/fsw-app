/* 2.45.0 (#1208): the job reminder list no longer freezes once the sticker/reminders were opened */
const {chromium}=require("playwright");const PORT=process.env.PORT||8811;
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1;};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:901,height:1397},hasTouch:true})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept().catch(()=>{}));
 await p.route('**/raw.githubusercontent.com/**',r=>r.abort());const key=async s=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await p.waitForTimeout(40);}};
 const W=t=>p.waitForTimeout(t),ev=(f,a)=>p.evaluate(f,a);
 await p.goto('http://localhost:'+PORT+'/');await W(900);await p.fill('#obn','FSW');await p.locator('.btn').first().click();await p.locator('input.field').first().fill('S');await p.locator('.btn').first().click();await key('1234');await key('1234');await W(900);
 await p.click('#nwdemo');await p.click('#nwl').catch(()=>{});await W(400);await ev(()=>{document.querySelectorAll('#tour').forEach(x=>x.remove());DB.ws.motionOff=1;save();});
 const r=await ev(()=>{const R={};const v=DB.vehicles.find(x=>x.cust);const oil=(DB.services||[]).find(s=>s.tag==='oil'||/oil change/i.test(s.name||''));
   const j={id:uid('j'),no:DB.ws.nextJob++,cust:v.cust,veh:v.id,km:50000,stage:'work',items:[],disc:0,t:now(),by:'S',log:[],pays:[]};DB.jobs.push(j);
   j.rems=JSON.parse(JSON.stringify(planRems(j)));R.empty=j.rems.length;           /* opened while empty (like #1208) */
   j.items.push({k:'svc',ref:oil&&oil.id,d:(oil&&oil.name)||'Engine Oil Change',tag:'oil',q:1,p:3,by:'S'});
   R.afterAdd=planRems(j).map(x=>x.kind).join(',');
   planRems(j)[0].mo=3;planRems(j)[0].on=false;R.keep=planRems(j)[0].mo===3&&planRems(j)[0].on===false;
   j.rems.push({kind:'other',name:'Brake check',mo:6,km:0,manual:1});
   j.items=[];R.afterRemove=planRems(j).map(x=>x.kind+':'+(x.name||'')).join(',');
   j.items.push({k:'svc',d:'Engine Oil Change',tag:'oil',q:1,p:3,by:'S'});j.stage='done';j.inv={no:1,t:now()};planRems(j).forEach(x=>x.on=true);makeReminders(j);
   R.made=DB.reminders.filter(x=>x.job===j.id).map(x=>x.kind).sort().join(',');return R;});
 ok(r.empty===0,'list saved while the job was empty');
 ok(r.afterAdd==='oil','oil change added later → oil reminder appears ('+r.afterAdd+')');
 ok(r.keep,'changes (months, off) are kept');
 ok(r.afterRemove==='other:Brake check','service taken off → its reminder goes; hand-made one stays ('+r.afterRemove+')');
 ok(r.made==='oil,other','closing makes the reminders ('+r.made+')');
 ok(!errs.length,'no page errors '+JSON.stringify(errs));await b.close();})();
