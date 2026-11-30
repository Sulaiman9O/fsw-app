/* 2.43.4: receiving at a new price makes the cost the weighted AVERAGE (supplier order and quick «Received» alike);
   the invoice takes the part's cost at the moment it is issued (unless typed by hand); a part with no cost is noted.
   Sulaiman's example: 5 cans at 8 on the shelf + 10 cans at 8.5 → 8.333; 15 sold at 9 → profit 10.
   Run: node -r ./serve_hook.js t148_avgcost.js */
const {chromium}=require('playwright');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1;};
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:420,height:880}});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept().catch(()=>{}));
 await p.route('**/raw.githubusercontent.com/**',r=>r.abort());await p.route('**/fonts.g*/**',r=>r.abort());
 const key=async s=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await p.waitForTimeout(50);}};
 const W=t=>p.waitForTimeout(t),ev=(f,a)=>p.evaluate(f,a);
 await p.goto('http://localhost:8811/');await W(900);await p.fill('#obn','FSW');await p.locator('.btn').first().click();await W(450);await p.locator('input.field').first().fill('S');await p.locator('.btn').first().click();await W(450);await key('1234');await W(450);await key('1234');await W(900);
 await p.click('#nwdemo');await W(500);await p.click('#nwl').catch(()=>{});await W(500);await ev(()=>{document.querySelectorAll('#tour').forEach(x=>x.remove());DB.ws.motionOff=1;save();});
 /* a can of oil: 5 on the shelf at 8, sells at 9 */
 await ev(()=>{DB.parts.push({id:'ptoy',name:'Toyota Oil 4L TEST',num:'TOY4',cat:'Other',unit:'pc',price:9,cost:8,stock:5,reorder:0,t:now()});if(!DB.vendors.length)DB.vendors.push({id:'vt',name:'Test supplier'});save();});
 ok(await ev(()=>avgCost(byId('parts','ptoy'),10,8.5))===8.333,'avgCost(5@8 + 10@8.5) = 8.333');
 ok(await ev(()=>avgCost({stock:0,cost:8},10,8.5))===8.5,'empty shelf → the new cost');
 ok(await ev(()=>avgCost({stock:4,cost:0},10,8.5))===8.5,'old cost missing → the new cost (no fake low average)');
 ok(await ev(()=>avgCost({stock:-2,cost:8},10,8.5))===8.5,'negative shelf counts as empty');
 /* 1) supplier order: 10 at 8.5 */
 await ev(()=>{const o=newPo(DB.vendors[0].id,[{part:'ptoy',q:10,cost:8.5}]);save();window.__po=o.id;receivePo(o);});await W(500);
 const btn=await p.$('#rcok');if(btn){await p.click('#rcok');}else{await p.locator('.sheet .btn').last().click();}await W(600);
 const r1=await ev(()=>{const x=byId('parts','ptoy');const o=byId('pos',window.__po);return {stock:x.stock,cost:x.cost,poCost:o.items[0].cost,st:o.status,vp:x.vprices&&Object.values(x.vprices)[0].cost,aud:DB.audit.filter(a=>/Cost of Toyota Oil 4L TEST/.test(a.d)).map(a=>a.d).pop()};});
 ok(r1.stock===15&&r1.cost===8.333,'supplier order: stock 15, cost becomes average 8.333 '+JSON.stringify(r1));
 ok(r1.poCost===8.5&&r1.vp===8.5,'the order line and the supplier price keep the real 8.5');
 ok(/average/.test(r1.aud||''),'cost change is written in the log: '+r1.aud);
 /* 2) a job opened BEFORE the receipt kept cost 8 on its line; at invoice it takes 8.333 */
 const r2=await ev(()=>{const j=DB.jobs.find(x=>!isInvoiced(x)&&x.stage!=='estimate');j.items=[{k:'part',ref:'ptoy',d:'Toyota Oil 4L TEST',q:15,p:9,cost:8}];save();issueInvoice(j);save();const it=j.items[0];const T=jobTotals(j);return {cost:it.cost,stock:byId('parts','ptoy').stock,profit:Math.round((it.p-it.cost)*it.q*1000)/1000,no:j.inv&&j.inv.no};});
 ok(r2.cost===8.333,'invoice takes the cost at issue time (8.333, not the 8 from when the line was added)');
 ok(Math.abs(r2.profit-10)<0.01,'profit of the 15 cans = 10 (was 7.5 before) → '+r2.profit);
 ok(r2.stock===0,'stock goes out on invoice (0 left)');
 /* 3) a cost typed by hand on the line is kept */
 const r3=await ev(()=>{const x=byId('parts','ptoy');x.stock=5;x.cost=8.333;const j=JSON.parse(JSON.stringify(DB.jobs[0]));j.id=uid('j');delete j.inv;delete j.invEdit;j.stage='work';j.pays=[];j.log=[];DB.jobs.push(j);j.items=[{k:'part',ref:'ptoy',d:'Toyota Oil 4L TEST',q:1,p:9,cost:7,costSet:1}];issueInvoice(j);save();return j.items[0].cost;});
 ok(r3===7,'hand-typed cost on the line stays (7)');
 /* 4) quick «Received» uses the same rule */
 await ev(()=>{const x=byId('parts','ptoy');x.stock=5;x.cost=8;save();receiveSheet(x);});await W(400);
 await p.fill('#rq','10');const rc=await p.$('#rc');if(rc)await p.fill('#rc','8.5');await W(200);await p.click('#rok');await W(400);
 ok(await ev(()=>byId('parts','ptoy').cost)===8.333,'quick Received gives the same average 8.333');
 /* 5) part with no cost is noted on the job and the log */
 const r5=await ev(()=>{const x=byId('parts','ptoy');x.cost=0;x.stock=5;const j=JSON.parse(JSON.stringify(DB.jobs[0]));j.id=uid('j');delete j.inv;delete j.invEdit;j.stage='work';j.pays=[];j.log=[];DB.jobs.push(j);j.items=[{k:'part',ref:'ptoy',d:'Toyota Oil 4L TEST',q:1,p:9,cost:0}];issueInvoice(j);save();return {log:(j.log||[]).map(l=>l[1]).filter(s=>/No cost/.test(s)),aud:DB.audit.filter(a=>/part without cost/.test(a.d)).length};});
 ok(r5.log.length===1&&r5.aud>=1,'no-cost part noted on the job and in the log '+JSON.stringify(r5));
 ok(errs.length===0,'no page errors '+JSON.stringify(errs.slice(0,3)));
 await b.close();})();
