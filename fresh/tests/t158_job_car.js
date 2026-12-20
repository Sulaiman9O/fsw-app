/* 2.45.0 (20 Dec 2026): #1249 — Quick price Camry, known customer with one Pajero → job opened on the Pajero.
   Now the chosen car stays; and an open job's car can be changed by tapping the car name. */
const {chromium}=require('playwright');const PORT=process.env.PORT||8811;
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1;};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:901,height:1397},hasTouch:true})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept().catch(()=>{}));
 await p.route('**/raw.githubusercontent.com/**',r=>r.abort());const key=async s=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await p.waitForTimeout(40);}};
 const W=t=>p.waitForTimeout(t),ev=(f,a)=>p.evaluate(f,a);
 await p.goto('http://localhost:'+PORT+'/');await W(900);await p.fill('#obn','FSW');await p.locator('.btn').first().click();await p.locator('input.field').first().fill('S');await p.locator('.btn').first().click();await key('1234');await key('1234');await W(900);
 await p.click('#nwdemo');await p.click('#nwl').catch(()=>{});await W(400);await ev(()=>{document.querySelectorAll('#tour').forEach(x=>x.remove());DB.ws.motionOff=1;save();});
 /* a customer with one Pajero (like Saif), and one with a Camry 2019 */
 const ids=await ev(()=>{const c1={id:uid('c'),name:'Saif Test',phone:'91440001',t:now()},c2={id:uid('c'),name:'Camry Owner',phone:'91440002',t:now()};DB.customers.push(c1,c2);
   const v1={id:uid('v'),cust:c1.id,make:'Mitsubishi',model:'Pajero',year:'2014',plate:'13399 S',t:now()},v2={id:uid('v'),cust:c2.id,make:'Toyota',model:'Camry',year:'2019',plate:'22222 T',t:now()};DB.vehicles.push(v1,v2);save();return {c1:c1.id,c2:c2.id,v1:v1.id,v2:v2.id};});
 const quickTo=()=>ev(()=>{S.pendQuote={items:[{k:'part',d:'Toyota Motor Oil 5W-30',q:4.5,u:'L',p:2.5,by:'S'}],kind:'oil'};go('newjob',{n:{phone:'',name:'',plate:'',make:'Toyota',model:'Camry',year:'2019',km:'',vin:'',engine:'A25A',est:false,custId:null,vehId:null}});});
 /* 1) the #1249 steps */
 await quickTo();await W(300);await p.fill('#nphone','91440001');await p.dispatchEvent('#nphone','input');await W(200);
 await p.click('[data-pc="'+ids.c1+'"]');await W(300);
 ok(await ev(()=>!!document.querySelector('#nplate')&&!document.querySelector('[data-pv]')),'known customer with a different car: «new car» form shown, his Pajero not picked');
 ok(/Toyota Camry 2019/.test(await ev(()=>document.querySelector('#ncp').innerText)),'the Quick-price car is still filled in');
 await p.fill('#nplate','55555 C');await p.click('#ngo');await W(500);
 const r1=await ev(c=>{const j=byId('jobs',S.p.id);const v=byId('vehicles',j.veh);return {car:carName(v),cust:j.cust===c,items:j.items.length,vc:v.cust===c,pl:v.plate};},ids.c1);
 ok(r1.car==='Toyota Camry 2019'&&r1.pl==='55555 C','job opened on a new Camry 2019 ('+r1.car+')');ok(r1.cust&&r1.vc,'… for the chosen customer');ok(r1.items===1,'Quick-price lines kept');
 ok(await ev(v=>byId('vehicles',v).make==='Mitsubishi',ids.v1),'his Pajero untouched');
 /* 2) customer who has that car: it is picked */
 await quickTo();await W(300);await p.fill('#nphone','91440002');await p.dispatchEvent('#nphone','input');await W(200);await p.click('[data-pc="'+ids.c2+'"]');await W(300);
 ok(await ev(v=>S.p.n.vehId===v&&!!document.querySelector('[data-pv="'+v+'"].selr'),ids.v2),'customer with the same Camry: his Camry picked');
 /* 3) no car chosen first (normal New car in): one car still auto-picked as before */
 await ev(()=>go('home'));await W(200);await ev(()=>go('newjob'));await W(400);await p.click('#nclr').catch(()=>{});await W(300);const c3=await ev(()=>{const c={id:uid('c'),name:'One Car',phone:'91440003',t:now()};DB.customers.push(c);DB.vehicles.push({id:uid('v'),cust:c.id,make:'Honda',model:'Accord',year:'2016',t:now()});save();render();return c.id;});await W(200);
 await p.fill('#nphone','91440003');await p.dispatchEvent('#nphone','input');await W(200);await p.click('[data-pc="'+c3+'"]');await W(300);
 ok(await ev(()=>{const v=byId('vehicles',S.p.n.vehId);return !!v&&v.make==='Honda';}),'no car chosen first: his only car is picked (unchanged)');
 /* 4) change the car of an open job */
 const jid=await ev(([c,v])=>{const j={id:uid('j'),no:DB.ws.nextJob++,cust:c,veh:v,km:0,stage:'work',items:[{k:'labour',d:'Labour',q:1,u:'',p:5,by:'S'}],disc:0,t:now(),by:'S',log:[],pays:[]};DB.jobs.push(j);DB.reminders.push({id:'rtest',veh:v,cust:c,kind:'oil',due:now()+9e9,job:j.id,sent:0});save();go('job',{id:j.id});return j.id;},[ids.c1,ids.v1]);await W(300);
 ok(await ev(()=>!!document.querySelector('[data-jcar]')),'open job: car name is tappable');
 await p.click('[data-jcar]');await W(300);ok(/Change the car/.test(await ev(()=>document.querySelector('.sheet,#sheet').innerText)),'sheet «Change the car»');
 const camry=await ev(c=>DB.vehicles.find(v=>v.cust===c&&v.make==='Toyota').id,ids.c1);
 await p.click('[data-jcv="'+camry+'"]');await W(300);ok(await ev(()=>/already has an open job card/.test(document.querySelector('#sheet').innerText)),'car with its own open job: asks first');await p.click('#cfy');await W(300);
 ok(await ev(([id,v])=>{const j=byId('jobs',id);return j.veh===v&&/Car changed: Mitsubishi Pajero 2014 13399 S → Toyota Camry 2019/.test(j.log.map(x=>x[1]).join('|'));},[jid,camry]),'moved to his Camry, written in history');
 ok(await ev(v=>DB.reminders.find(r=>r.id==='rtest').veh===v,camry),'its reminders follow');
 ok(await ev(()=>/Camry/.test(document.querySelector('[data-jcar]').innerText)),'job head shows the new car');
 /* another customer's car by plate: job customer follows the car */
 await p.click('[data-jcar]');await W(300);await p.fill('#jcpl','2222');await W(200);await p.click('[data-jcv="'+ids.v2+'"]');await W(300);
 ok(await ev(([id,v,c])=>{const j=byId('jobs',id);return j.veh===v&&j.cust===c;},[jid,ids.v2,ids.c2]),'another car by plate: job and customer follow');
 /* new car */
 await p.click('[data-jcar]');await W(300);await p.click('#jcnew');await W(400);
 await ev(()=>{const d={make:'Nissan',model:'Sunny',year:'2018',engine:''};const j=byId('jobs',S.p.id);closeSheet();jobCarNew(j,d);});await W(300);
 await p.fill('#jnp','77777 N');await p.fill('#jnk','123000');await p.click('#jnok');await W(300);
 ok(await ev(id=>{const j=byId('jobs',id),v=byId('vehicles',j.veh);return v.make==='Nissan'&&v.plate==='77777 N'&&v.cust===j.cust&&j.km===123000;},jid),'new car made for the customer, job moved, km set');
 await p.click('[data-jcar]');await W(300);await p.click('#jcnew');await W(300);await ev(()=>{const j=byId('jobs',S.p.id);closeSheet();jobCarNew(j,{make:'Kia'});});await W(200);await p.fill('#jnp','22222 t');await p.click('#jnok');await W(200);
 ok(await ev(()=>DB.vehicles.filter(v=>v.plate==='22222 T').length===1),'a plate already in the app is not made twice');await ev(()=>closeSheet());
 /* back by mistake: closing the sheet changes nothing */
 const before=await ev(id=>byId('jobs',id).veh,jid);await p.click('[data-jcar]');await W(200);await ev(()=>closeSheet());await W(200);ok(await ev(([id,v])=>byId('jobs',id).veh===v,[jid,before]),'closing the sheet changes nothing');
 /* invoiced: no button, refused */
 ok(await ev(id=>{const j=byId('jobs',id);j.inv={no:999999,t:now()};save();go('job',{id});return !document.querySelector('[data-jcar]')&&jobCarMove(j,DB.vehicles[0])===false;},jid),'invoiced job: no button, move refused');
 /* Arabic */
 await ev(id=>{const j=byId('jobs',id);delete j.inv;DB.ws.lang='ar';S.user.lang='ar';save();go('job',{id});},jid);await W(400);
 await p.click('[data-jcar]').catch(()=>{});await W(300);ok(/تغيير السيارة/.test(await ev(()=>(document.querySelector('.sheet,#sheet')||{}).innerText||'')),'Arabic: «تغيير السيارة»');
 ok(!errs.length,'no page errors '+JSON.stringify(errs));await b.close();})();
