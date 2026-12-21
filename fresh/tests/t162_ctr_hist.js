/* 2.45.0 (Lexus 67199): counter History opens the car visits; an empty duplicate car stands for the real one */
const {chromium}=require("playwright");const PORT=process.env.PORT||8811;
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1;};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:901,height:1397},hasTouch:true})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept().catch(()=>{}));
 await p.route('**/raw.githubusercontent.com/**',r=>r.abort());const key=async s=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await p.waitForTimeout(40);}};
 const W=t=>p.waitForTimeout(t),ev=(f,a)=>p.evaluate(f,a);
 await p.goto('http://localhost:'+PORT+'/');await W(900);await p.fill('#obn','FSW');await p.locator('.btn').first().click();await p.locator('input.field').first().fill('S');await p.locator('.btn').first().click();await key('1234');await key('1234');await W(900);
 await p.click('#nwdemo');await p.click('#nwl').catch(()=>{});await W(400);await ev(()=>{document.querySelectorAll('#tour').forEach(x=>x.remove());DB.ws.motionOff=1;save();});
 const ids=await ev(()=>{const c={id:uid('c'),name:'Salim Test',phone:'99785511',t:now()};DB.customers.push(c);const v={id:uid('v'),cust:c.id,make:'Lexus',model:'RX 350',year:'2013',plate:'OM 67100 Y',t:now()};
   const o={id:uid('v'),cust:'',make:'Lexus',model:'RX 350',year:'2013',plate:'OM 67100 Y',t:now()};DB.vehicles.push(v,o);
   DB.jobs.push({id:uid('j'),no:DB.ws.nextJob++,cust:c.id,veh:v.id,km:155000,stage:'done',items:[{k:'part',d:'Toyota Motor Oil 5W-30',q:6,u:'L',p:2.5,by:'S'}],disc:0,t:now()-9e8,inv:{no:777777,t:now()-9e8},pays:[],log:[]});
   const z={id:uid('v'),cust:'',make:'Kia',model:'Rio',plate:'55 ZZ',t:now()};DB.vehicles.push(z);save();return {c:c.id,v:v.id,o:o.id,z:z.id};});
 /* search shows the plate once */
 await ev(()=>{S.ctr=null;go('counter');});await W(300);await p.fill('#cq','67100');await W(300);
 ok(await ev(([v,o])=>!!document.querySelector('[data-cv="'+v+'"]')&&!document.querySelector('[data-cv="'+o+'"]'),[ids.v,ids.o]),'search: the real Lexus only, not its empty copy');
 /* counter remembered the empty copy (like the tablet today) → the real car is shown */
 await ev(o=>{S.ctr={q:'',vid:o,km:''};go('counter');},ids.o);await W(300);
 ok(await ev(v=>S.ctr.vid===v&&/Salim Test/.test(document.querySelector('#main').innerText),ids.v),'empty copy opened → real car with its customer shown');
 await p.click('#chist');await W(400);
 ok(await ev(([c,v])=>S.r==='custd'&&S.p.id===c&&S.p.tab==='visits'&&S.p.veh===v,[ids.c,ids.v]),'History → this car\'s visits straight away');
 ok(/777777|Motor Oil|5W-30/.test(await ev(()=>document.querySelector('#main').innerText)),'the last oil is on that page');
 /* car with no customer at all: no History button, nothing breaks */
 await ev(z=>{S.ctr={q:'',vid:z,km:''};go('counter');},ids.z);await W(300);ok(await ev(()=>!document.querySelector('#chist')&&S.r==='counter'),'car with no customer: no History button');
 ok(!errs.length,'no page errors '+JSON.stringify(errs));await b.close();})();
