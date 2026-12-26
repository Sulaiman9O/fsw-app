/* 2.46.1: a slow second press on «Close & take payment» never makes an unpaid invoice; «Close, payment later» asks first with name and amount */
const {chromium}=require('playwright');const PORT=process.env.PORT||8811;
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1;};
(async()=>{const b=await chromium.launch();
 const one=async([w,h])=>{const ctx=await b.newContext({viewport:{width:w,height:h},hasTouch:true});await ctx.addInitScript(()=>{window.__GUARD_ON=1;});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept().catch(()=>{}));const W=t=>p.waitForTimeout(t),ev=(f,a)=>p.evaluate(f,a),Z=w+'x'+h+': ';
  await p.route('**/raw.githubusercontent.com/**',r=>r.abort());const key=async s=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await W(50);}};
  await p.goto('http://localhost:'+PORT+'/');await W(900);await p.fill('#obn','FSW');await p.locator('.btn').first().click();await W(450);await p.locator('input.field').first().fill('S');await p.locator('.btn').first().click();await W(450);await key('1234');await W(450);await key('1234');await W(900);
  await p.click('#nwdemo');await W(500);await p.click('#nwl').catch(()=>{});await W(500);await ev(()=>{document.querySelectorAll('#tour').forEach(x=>x.remove());DB.ws.motionOff=1;save();});
  const s=await ev(()=>{const j=DB.jobs.find(j=>!j.inv&&j.stage==='work');return {id:j.id,json:JSON.stringify(j),name:byId('customers',j.cust).name,due:f3(jobTotals(j).due)};});
  const reset=async()=>{const n=await ev(s=>{closeSheet();const i=DB.jobs.findIndex(j=>j.id===s.id);DB.jobs[i]=JSON.parse(s.json);go('home');go('job',{id:s.id});return DB.ws.nextInv;},s);await W(500);await p.locator('#jpay').scrollIntoViewIfNeeded();return n;};
  const st=n=>ev(([n,id])=>({inv:!!byId('jobs',id).inv,num:DB.ws.nextInv-n}),[n,s.id]);
  for(const [gap,times] of [[330,2],[420,2],[700,2],[1000,2],[420,5],[800,5]]){const n=await reset();const r=await p.locator('#jpay').boundingBox();
   for(let i=0;i<times;i++){await p.mouse.click(r.x+r.width/2,r.y+r.height/2);await W(gap);}await W(300);const o=await st(n);ok(!o.inv&&o.num===0,Z+times+' presses, '+gap+' ms apart: no invoice');}
  let n=await reset();await p.click('#jpay');await W(500);await p.click('#pmlater');await W(500);const t=await ev(()=>document.querySelector('#sheet').innerText);
  ok(t.includes(s.name)&&t.includes(s.due),Z+'the question shows the name and the amount');ok(!(await st(n)).inv,Z+'nothing made before «Yes»');
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'_'+w+'_en.png'});
  await p.click('#plback');await W(500);ok(await ev(()=>!!document.querySelector('#pmlater'))&&!(await st(n)).inv,Z+'Back returns to the payment sheet, no invoice');
  await p.click('#pmlater');await W(500);await ev(()=>{const k=document.querySelector('#plok');k.click();k.click();k.click();});await W(400);const o=await st(n);
  ok(o.inv&&o.num===1&&await ev(s=>{const j=byId('jobs',s.id);return !(j.pays||[]).length&&f3(jobTotals(j).due)===s.due&&S.r==='inv';},s),Z+'«Yes» pressed 3 times: one unpaid invoice, same amount');
  n=await reset();await p.click('#jpay');await W(500);await p.click('#sheet [data-pm="Cash"]');await W(400);ok((await st(n)).inv&&await ev(id=>jobTotals(byId('jobs',id)).due===0,s.id),Z+'paying now is unchanged: no extra question');
  await ev(()=>{DB.ws.lang='ar';S.user.lang='ar';langApply();});n=await reset();await p.click('#jpay');await W(500);await p.click('#pmlater');await W(500);const a=await ev(()=>document.querySelector('#sheet').innerText);
  ok(/إقفال بدون دفع؟/.test(a)&&/نعم، الدفع لاحقاً/.test(a)&&/رجوع/.test(a),Z+'Arabic');if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'_'+w+'_ar.png'});
  ok(!errs.length,Z+'no page errors '+errs.join(' | '));await ctx.close();};
 await Promise.all([[360,640],[400,868],[412,915],[901,1397]].map(one));await b.close();})();
