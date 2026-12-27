/* 26 Dec 2026: (1) a car with an open job card never gets a second one without a question, from the Counter or the quick price;
   (2) one job closed and paid on two devices before they synced: both payments kept, and the app says «Payment recorded twice?» until one is cancelled */
const {chromium}=require('playwright');const M=require('./fbmock.js');const PORT=process.env.PORT||8811;
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1;};
(async()=>{const b=await chromium.launch();const errs=[];
 const mk=async()=>{const ctx=await b.newContext({viewport:{width:412,height:915},hasTouch:true});await M.attach(ctx);await ctx.addInitScript(M.init);await ctx.addInitScript(()=>{window.__GUARD_ON=1;});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept().catch(()=>{}));await p.route('**/raw.githubusercontent.com/**',r=>r.abort());return p;};
 const W=(p,t)=>p.waitForTimeout(t),key=async(p,s)=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await W(p,60);}};
 const A=await mk();await A.goto('http://localhost:'+PORT+'/');await W(A,900);await A.fill('#obn','FSW');await A.locator('.btn').first().click();await W(A,450);await A.locator('input.field').first().fill('S');await A.locator('.btn').first().click();await W(A,450);await key(A,'1234');await W(A,450);await key(A,'1234');await W(A,900);
 await A.click('#nwdemo');await W(A,500);await A.click('#nwl').catch(()=>{});await W(A,500);
 const vid=await A.evaluate(()=>{document.querySelectorAll('#tour').forEach(x=>x.remove());DB.ws.motionOff=1;DB.jobs.forEach(j=>{if(!isInvoiced(j))j.stage='done';});const j=DB.jobs.find(j=>j.veh&&j.cust&&!isEV(byId('vehicles',j.veh))&&(j.items||[]).some(i=>i.k==='part'));save();return j.veh;});
 const ctr=async()=>{await A.evaluate(v=>{closeSheet();S.ctr=null;go('home');go('counter',{vid:v});},vid);await W(A,500);};
 const open=()=>A.evaluate(v=>DB.jobs.filter(j=>j.veh===v&&!isInvoiced(j)&&j.stage!=='done'&&j.stage!=='estimate').map(j=>j.no),vid);
 const sheet=()=>A.evaluate(()=>(document.querySelector('#sheet')||{}).innerText||'');
 await ctr();{const t=await A.evaluate(v=>{const lv=DB.jobs.filter(j=>j.veh===v&&(j.items||[]).length).sort((a,b)=>b.t-a.t)[0];return {t:document.querySelector('#crep').innerText,p:f3(jobTotals(lv).total),L:(lv.items.find(i=>i.u==='L')||{}).q};},vid);ok(t.t.includes(t.p)&&(!t.L||t.t.includes(t.L+' L')),'the button shows last time\'s price and the litres ('+t.p+(t.L?', '+t.L+' L':'')+')');}
 if(process.env.SHOT){await A.evaluate(()=>{DB.ws.lang='ar';S.user.lang='ar';langApply();render();});await W(A,3500);await A.screenshot({path:process.env.SHOT+'_car_new.png'});await A.evaluate(()=>{DB.ws.lang='en';S.user.lang='en';langApply();render();});}
 await A.click('#crep');await W(A,500);const first=await open();ok(first.length===1&&!(await sheet()),'no open card: «Same as last visit» opens one, no question');
 await ctr();ok(await A.evaluate(()=>!!document.querySelector('#coj')&&!document.querySelector('#crep')&&!document.querySelector('#coil')),'open card: the car page shows that card only, no «Same as last visit» or «Oil change»');
 if(process.env.SHOT){await A.evaluate(()=>{DB.ws.lang='ar';S.user.lang='ar';langApply();render();});await W(A,3500);await A.screenshot({path:process.env.SHOT+'_car_open.png'});await A.evaluate(()=>{DB.ws.lang='en';S.user.lang='en';langApply();render();});}
 await A.click('#cadd');await W(A,500);{const t=await sheet();ok(/already has an open job card/.test(t)&&t.includes('#'+first[0])&&(await open()).length===1,'«Other work»: asks, no second card');}
 await A.click('#ojo');await W(A,500);ok(await A.evaluate(n=>S.r==='job'&&byId('jobs',S.p.id).no===n,first[0]),'«Open job» goes to the open card');
 await ctr();const bx=await (await A.$('#cadd')).boundingBox();for(let i=0;i<4;i++){await A.mouse.click(bx.x+bx.width/2,bx.y+bx.height/2);await W(A,450);}ok((await open()).length===1,'4 slow presses in the same place: still one card');
 await ctr();await A.click('#cadd');await W(A,500);await A.click('#ojn');await W(A,500);ok((await open()).length===2,'«Open a new job card anyway» still works');
 await A.evaluate(v=>{DB.jobs.filter(j=>j.veh===v&&!isInvoiced(j)&&j.stage!=='done').slice(1).forEach(x=>{DB.jobs=DB.jobs.filter(j=>j!==x);});save();},vid);
 await ctr();await A.click('#cqp');await W(A,700);const qp=await A.$('[data-qp]');if(!qp)ok(false,'quick price has offers');else{await qp.click();await W(A,500);await A.click('#qok');await W(A,500);ok(/already has an open job card/.test(await sheet())&&(await open()).length===1,'quick price: asks too');}
 /* two devices */
 await A.evaluate(()=>{closeSheet();go('settings');});await W(A,400);await A.fill('#syem','shop@test.com');await A.fill('#sypw','secret1');await A.click('#syin');await W(A,2500);
 const B=await mk();await B.goto('http://localhost:'+PORT+'/');await W(B,700);await B.click('#objoin');await B.fill('#jem','shop@test.com');await B.fill('#jpw','secret1');await B.click('#jgo');await W(B,2500);await B.click('.person').catch(()=>{});await key(B,'1234');await W(B,700);
 const jid=await A.evaluate(v=>DB.jobs.find(j=>j.veh===v&&!isInvoiced(j)&&j.stage!=='done').id,vid);ok(await B.evaluate(id=>!!byId('jobs',id),jid),'both devices have the job');
 await A.evaluate(()=>syncStop());await B.evaluate(()=>syncStop());
 const pay=(p,d)=>p.evaluate(([id,d])=>{const j=byId('jobs',id);j.disc=d;issueInvoice(j);j.pays.push({m:'Card',amt:jobTotals(j).due,t:now(),by:'x'});closeJob(j);save();},[jid,d]);
 await pay(A,0.025);await W(A,300);await pay(B,0);await W(B,300);
 await A.evaluate(()=>{SYNC.on=false;syncStart();});await W(A,1500);await B.evaluate(()=>{SYNC.on=false;syncStart();});await W(B,2500);await W(A,1500);
 for(const [n,p] of [['A',A],['B',B]]){const r=await p.evaluate(id=>{go('home');const h=(document.querySelector('#paid2')||{}).innerText||'';go('inv',{id});return {n:byId('jobs',id).pays.length,h,no:byId('jobs',id).no,i:!!document.querySelector('#paid2')};},jid);
  ok(r.n===2&&/recorded twice/.test(r.h)&&r.h.includes('#'+r.no)&&r.i,n+': both payments kept, warning on Home and on the invoice');}
 if(process.env.SHOT){await A.evaluate(()=>go('home'));await W(A,400);await A.screenshot({path:process.env.SHOT+'_home.png'});}
 await A.evaluate(id=>{go('inv',{id});payCancel(byId('jobs',id),1);},jid);await W(A,500);await A.click('#cfy');await W(A,500);ok(await A.evaluate(id=>{go('home');return !document.querySelector('#paid2')&&byId('jobs',id).pays.length===1;},jid),'one payment cancelled: the warning is gone');
 ok(await A.evaluate(id=>{const j=JSON.parse(JSON.stringify(byId('jobs',id)));const T=jobTotals(j).total,P=a=>a.map(x=>({m:'Cash',amt:x,t:now()}));const c=a=>{j.pays=P(a);return paidTwice(j);};return !c([T/2,T/2])&&!c([T,0.094])&&!c([T+5,-5])&&!c([T])&&c([T,T])>0;},jid),'part payments, small rounding and money given back give no warning');
 /* 3) both devices open a card for the same car before they sync: no question is possible, the mark comes after the sync */
 const v2=await A.evaluate(()=>{const j=DB.jobs.find(j=>j.veh&&isInvoiced(j)&&Date.now()-j.t>3*864e5&&(j.items||[]).length&&!DB.jobs.some(o=>o.veh===j.veh&&Date.now()-o.t<2*864e5));return j.veh;});
 await A.evaluate(()=>syncStop());await B.evaluate(()=>syncStop());
 for(const p of [A,B]){await p.evaluate(v=>{closeSheet();S.ctr=null;go('home');go('counter',{vid:v});},v2);await W(p,600);await p.click('#crep');await W(p,600);}
 const mine=p=>p.evaluate(v=>DB.jobs.filter(j=>j.veh===v&&!isInvoiced(j)&&j.stage!=='done').map(j=>j.id),v2);
 ok((await mine(A)).length===1&&(await mine(B)).length===1&&!/already has an open/.test(await B.evaluate(()=>document.body.innerText)),'not synced: each device opens its own card, no question possible');
 await A.evaluate(()=>{SYNC.on=false;syncStart();});await W(A,1500);await B.evaluate(()=>{SYNC.on=false;syncStart();});await W(B,2500);await W(A,1500);
 const mark=p=>p.evaluate(()=>{go('home');return (document.querySelector('#twin')||{}).innerText||'';});
 for(const [n,p] of [['A',A],['B',B]]){const ids=await mine(p);const t=await mark(p);const nos=await p.evaluate(i=>i.map(x=>'#'+byId('jobs',x).no),ids);ok(ids.length===2&&nos[0]!==nos[1]&&nos.every(x=>t.includes(x)),n+': after the sync Home names both cards '+nos.join(' '));}
 if(process.env.SHOT){await W(A,300);await A.screenshot({path:process.env.SHOT+'_twin.png'});}
 const two=await mine(A);ok(await A.evaluate(([a,c])=>{const x=byId('jobs',a);issueInvoice(x);x.pays.push({m:'Cash',amt:jobTotals(x).due,t:now(),by:'S'});closeJob(x);save();go('job',{id:c});return /already closed/.test((document.querySelector('#twin')||{}).innerText||'');},two),'one card paid, the other still open: its page says the car was already closed for the same amount');
 ok(await A.evaluate(c=>{byId('jobs',c).items.push({k:'labour',d:'Other work',q:1,p:4});save();go('job',{id:c});return !document.querySelector('#twin');},two[1]),'other work, another total: no mark');
 ok(!errs.length,'no page errors '+errs.join(' | '));await b.close();})();
