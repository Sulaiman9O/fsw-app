/* 2.45.1: workers can type the purchase price (part, order, receiving) but still see no profit; red warning under a line sold at no profit / below cost */
const {chromium}=require("playwright");const PORT=process.env.PORT||8811;
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1;};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:901,height:1397},hasTouch:true})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept().catch(()=>{}));
 await p.route('**/raw.githubusercontent.com/**',r=>r.abort());const key=async s=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await p.waitForTimeout(40);}};
 const W=t=>p.waitForTimeout(t),ev=(f,a)=>p.evaluate(f,a);
 await p.goto('http://localhost:'+PORT+'/');await W(900);await p.fill('#obn','FSW');await p.locator('.btn').first().click();await p.locator('input.field').first().fill('S');await p.locator('.btn').first().click();await key('1234');await key('1234');await W(900);
 await p.click('#nwdemo');await p.click('#nwl').catch(()=>{});await W(400);await ev(()=>{document.querySelectorAll('#tour').forEach(x=>x.remove());DB.ws.motionOff=1;save();});
 const ids=await ev(()=>{const pt={id:uid('p'),name:'Test Filter X1',cat:'Oil filters',unit:'pc',price:2,cost:1.5,stock:10,t:now()};DB.parts.push(pt);
   const v=DB.vehicles.find(x=>x.cust);const j={id:uid('j'),no:DB.ws.nextJob++,cust:v.cust,veh:v.id,stage:'work',items:[
     {k:'part',ref:pt.id,d:'Filter OK',q:1,p:2,cost:1.5,by:'S'},{k:'part',ref:pt.id,d:'Filter zero',q:1,p:1.5,cost:1.5,by:'S'},{k:'part',ref:pt.id,d:'Filter neg',q:1,p:1,by:'S'},
     {k:'labour',d:'Labour',q:1,p:5,by:'S'},{k:'labour',d:'Outside job',q:1,p:3,cost:4,outside:1,by:'S'},{k:'part',ref:pt.id,d:'Customer part',q:1,p:0,cost:1.5,custPart:1,by:'S'}],disc:0,t:now(),log:[],pays:[]};
   DB.jobs.push(j);if(!DB.vendors.length)DB.vendors.push({id:uid('vd'),name:'S1'});save();S.user.role='worker';return {pt:pt.id,j:j.id};});
 ok(await ev(()=>!can.cost()&&can.costIn()),'worker: may type cost, may not see profit');
 await ev(id=>go('job',{id}),ids.j);await W(400);
 const w=await ev(()=>{const o=[];document.querySelectorAll('[data-it]').forEach(b=>{const n=b.nextElementSibling;o[+b.dataset.it]=(n&&n.classList.contains('lpw'))?n.textContent:'';});return o;});
 ok(w[0]===''&&/No profit/.test(w[1])&&/below cost/.test(w[2])&&w[3]===''&&/below cost/.test(w[4])&&w[5]==='','warnings: zero → no profit, under cost → below cost, ok/labour/customer part → none '+JSON.stringify(w));
 ok(await ev(()=>!/profit/i.test(document.querySelector('.jb-r.tot').innerText)&&!document.querySelector('[data-eye]')),'worker still sees no profit total / eye');
 ok(await ev(()=>!/\d\.\d{3}/.test([...document.querySelectorAll('.lpw')].map(x=>x.textContent).join(''))),'warning shows no money');
 /* part page: worker sees the cost field and can save it */
 await ev(id=>partSheet(byId('parts',id)),ids.pt);await W(300);ok(await ev(()=>!!document.querySelector('#pco')),'worker: part page has «Cost (purchase price)»');
 await p.fill('#pco','1.700');await p.click('#pok');await W(300);ok(await ev(id=>Math.abs(byId('parts',id).cost-1.7)<1e-9,ids.pt),'worker saved the cost');
 /* supplier order line + receive */
 const po=await ev(id=>{const o=newPo(DB.vendors[0].id,[{part:id,q:2,cost:0}]);go('po',{id:o.id});return o.id;},ids.pt);await W(400);
 await p.click('[data-ol="0"]');await W(300);ok(await ev(()=>!!document.querySelector('#olc')),'worker: order line has the cost field');
 await p.fill('#olc','1.800');await p.click('#olok');await W(300);ok(await ev(id=>byId('pos',id).items[0].cost===1.8,po),'order line cost saved');
 ok(await ev(()=>/Total \(cost\)/.test(document.querySelector('#main').innerText)),'worker sees the order total');
 /* fix the price → warning goes */
 ok(await ev(id=>{const j=byId('jobs',id);j.items[1].p=2;j.items[2].p=2;save();go('job',{id});return document.querySelectorAll('.lpw').length===1;},ids.j),'price fixed → only the outside line still warned');
 /* owner too */
 ok(await ev(id=>{S.user.role='owner';render();return document.querySelectorAll('.lpw').length===1;},ids.j),'owner sees the warning too');
 /* Arabic */
 await ev(()=>{I18N.lang='ar';DB.ws.lang='ar';S.user.lang='ar';render();});await W(300);ok(/السعر أقل من التكلفة/.test(await ev(()=>document.querySelector('.lpw').textContent)),'Arabic warning');
 ok(!errs.length,'no page errors '+JSON.stringify(errs));await b.close();})();
