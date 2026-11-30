/* 2.43.4: «Open the invoice» inside Take payment opens the invoice (it did nothing: [data-go] in sheets had no click handler).
   Run: node -r ./serve_hook.js t149_sheet_go.js */
const {chromium}=require('playwright');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1;};
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:420,height:880},hasTouch:true});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept().catch(()=>{}));
 await p.route('**/raw.githubusercontent.com/**',r=>r.abort());await p.route('**/fonts.g*/**',r=>r.abort());
 const key=async s=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await p.waitForTimeout(50);}};
 const W=t=>p.waitForTimeout(t),ev=(f,a)=>p.evaluate(f,a);
 await p.goto('http://localhost:8811/');await W(900);await p.fill('#obn','FSW');await p.locator('.btn').first().click();await W(450);await p.locator('input.field').first().fill('S');await p.locator('.btn').first().click();await W(450);await key('1234');await W(450);await key('1234');await W(900);
 await p.click('#nwdemo');await W(500);await p.click('#nwl').catch(()=>{});await W(500);await ev(()=>{document.querySelectorAll('#tour').forEach(x=>x.remove());DB.ws.motionOff=1;save();});
 const jid=await ev(()=>{const j=JSON.parse(JSON.stringify(DB.jobs[0]));j.id=uid('j');delete j.inv;delete j.invEdit;j.stage='work';j.pays=[];j.log=[];j.items=[{k:'labour',d:'Oil change',q:1,p:5}];DB.jobs.push(j);issueInvoice(j);save();go('job',{id:j.id});return j.id;});await W(500);
 await ev(id=>jobPaySheet(byId('jobs',id)),jid);await W(500);
 ok(!!(await p.$('#sheet [data-go^="inv:"]')),'Take payment shows «Open the invoice»');
 await p.click('#sheet [data-go^="inv:"]');await W(700);
 const r=await ev(()=>({r:S.r,id:S.p&&S.p.id,sheet:!!document.querySelector('#sheet .pnl')&&S.sheet}));
 ok(r.r==='inv'&&r.id===jid,'tap opens the invoice '+JSON.stringify(r));ok(!r.sheet,'the sheet is closed');
 ok(errs.length===0,'no page errors '+JSON.stringify(errs.slice(0,3)));
 await b.close();})();
