/* 2.44.0: the owner moves an invoice (and its payments) to the real day it was done; nothing else changes; workers never see it */
const {chromium}=require('playwright');const PORT=process.env.PORT||8811;
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1;};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:400,height:868}})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept().catch(()=>{}));
 await p.route('**/raw.githubusercontent.com/**',r=>r.abort());const key=async s=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await p.waitForTimeout(40);}};
 await p.goto('http://localhost:'+PORT+'/');await p.waitForTimeout(900);await p.fill('#obn','FSW');await p.locator('.btn').first().click();await p.locator('input.field').first().fill('S');await p.locator('.btn').first().click();await key('1234');await key('1234');await p.waitForTimeout(900);
 await p.click('#nwdemo');await p.click('#nwl').catch(()=>{});await p.waitForTimeout(400);await p.evaluate(()=>document.querySelectorAll('#tour').forEach(x=>x.remove()));
 /* an invoice made today and paid by card today, like #1179 */
 const A=await p.evaluate(()=>{const j=DB.jobs.find(j=>isInvoiced(j)&&!j.returned&&jobTotals(j).total>0);const T=jobTotals(j);const t=now()-60e3;j.inv.t=t;j.pays=[{m:'Card',amt:T.total,t:t+30e3,by:'sushan'}];j.stage='done';save();
   const m0=rangeOf('month');return {id:j.id,no:j.inv.no,t,total:T.total,items:JSON.stringify(j.items),km:j.km,next:DB.ws.nextInv,rem:JSON.stringify(DB.reminders||[]),inMonth:sumRange(m0).inv.some(x=>x.id===j.id),paidMonth:sumRange(m0).paid};});
 ok(A.inMonth,'before: invoice counts in this month');
 await p.evaluate(id=>go('inv',{id}),A.id);await p.waitForTimeout(400);ok(!!(await p.$('#idate')),'owner sees «Change the invoice date»');
 await p.click('#idate');await p.waitForTimeout(400);
 const fut=await p.evaluate(()=>{const d=new Date(Date.now()+3*864e5);return d.toISOString().slice(0,10);});
 await p.fill('#idnew',fut);await p.click('#idok');await p.waitForTimeout(300);ok(await p.evaluate(id=>dayKey(byId('jobs',id).inv.t)===today(),A.id),'a future date is refused');
 const target=await p.evaluate(()=>{const d=new Date(rangeOf('month')-20*864e5);return dayKey(d.getTime());});
 await p.fill('#idnew',target);await p.dispatchEvent('#idnew','input');await p.waitForTimeout(150);ok(/→/.test(await p.textContent('#idpv')),'preview shows old → new');
 await p.click('#idok');await p.waitForTimeout(500);
 const B=await p.evaluate(id=>{const j=byId('jobs',id);const m0=rangeOf('month');return {no:j.inv.no,t:j.inv.t,day:dayKey(j.inv.t),pay:j.pays[0],payDay:dayKey(j.pays[0].t),total:jobTotals(j).total,items:JSON.stringify(j.items),km:j.km,next:DB.ws.nextInv,rem:JSON.stringify(DB.reminders||[]),
   log:j.dateLog,hist:(j.log||[]).slice(-1)[0][1],aud:DB.audit.slice(-1)[0],inMonth:sumRange(m0).inv.some(x=>x.id===j.id),paidMonth:sumRange(m0).paid};},A.id);
 ok(B.day===target&&B.payDay===target,'invoice and payment moved to '+target+' ('+B.day+', '+B.payDay+')');
 ok(((B.t-A.t)%864e5+864e5)%864e5===0,'time of day kept');
 ok(B.no===A.no&&B.next===A.next&&B.total===A.total&&B.items===A.items&&B.km===A.km&&B.rem===A.rem&&B.pay.m==='Card'&&B.pay.amt===A.total,'number, lines, total, km, reminders, method unchanged');
 ok(!B.inMonth&&Math.abs(A.paidMonth-B.paidMonth-A.total)<0.001,'this month no longer has it (sales and collected)');
 ok(B.log&&B.log.length===1&&B.log[0].from===A.t&&B.log[0].to===B.t&&B.log[0].by==='S'&&B.log[0].pays.length===1,'dateLog has old/new/who');
 ok(/date changed/.test(B.hist)&&B.aud.a==='invoice'&&/date changed/.test(B.aud.d),'job history and audit written');
 /* the old day's report holds it */
 ok(await p.evaluate(([id,d])=>DB.jobs.filter(j=>isInvoiced(j)&&dayKey(j.inv.t)===d).some(j=>j.id===id),[A.id,target]),'it sits on '+target);
 /* re-editing the invoice keeps the moved date */
 await p.evaluate(id=>{const j=byId('jobs',id);reopenInvoice(j);issueInvoice(j);save();},A.id);ok(await p.evaluate(([id,d])=>dayKey(byId('jobs',id).inv.t)===d,[A.id,target]),'edit invoice keeps the moved date');
 /* Arabic label */
 await p.evaluate(()=>{DB.ws.lang='ar';S.user.lang='ar';langApply();});await p.evaluate(id=>go('inv',{id}),A.id);await p.waitForTimeout(400);ok(/تغيير تاريخ الفاتورة/.test(await p.textContent('#idate')),'Arabic button');
 /* a worker or manager never sees it, and the function refuses */
 for(const r of ['manager','worker']){const R=await p.evaluate(([id,r])=>{const u=S.user;S.user=Object.assign({},u,{role:r,perm:{}});go('inv',{id});const seen=!!document.querySelector('#idate');const did=invDateApply(byId('jobs',id),'2020-01-01',[]);S.user=u;return {seen,did};},[A.id,r]);
   ok(!R.seen&&!R.did,r+': no button, change refused');}
 ok(errs.length===0,'no page errors '+errs.join(' | '));await b.close();})();
