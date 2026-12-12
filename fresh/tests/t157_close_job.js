/* 2.43.8 (Sulaiman 9 Dec): a line marked «From outside» asks «We paid (each)»; empty = same as the price (no profit); a lower number leaves the difference as profit; works for parts and services */
const {chromium}=require('playwright');const path=require('path'),fs=require('fs');
const WWW=path.resolve(__dirname,process.env.WWW||'../www');const SHOT=process.env.SHOT||'';
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1;};
const MIME={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.webmanifest':'application/manifest+json'};
(async()=>{const b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:901,height:1397},hasTouch:true});await ctx.addInitScript(()=>{window.__ICONS_ON=1;});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept().catch(()=>{}));
 await p.route('http://localhost:8811/**',async r=>{let u=new URL(r.request().url()).pathname;if(u.endsWith('/'))u+='index.html';const f=path.join(WWW,decodeURIComponent(u));if(!f.startsWith(WWW)||!fs.existsSync(f))return r.fulfill({status:404,body:''});r.fulfill({status:200,contentType:MIME[path.extname(f)]||'application/octet-stream',body:fs.readFileSync(f)});});
 await p.route('**/raw.githubusercontent.com/**',r=>r.abort());await p.route('**/fonts.g*/**',r=>r.abort());
 const key=async s=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await p.waitForTimeout(50);}};
 const W=t=>p.waitForTimeout(t),ev=(f,a)=>p.evaluate(f,a);
 await p.goto('http://localhost:8811/');await W(900);await p.fill('#obn','FSW');await p.locator('.btn').first().click();await W(450);await p.locator('input.field').first().fill('S');await p.locator('.btn').first().click();await W(450);await key('1234');await W(450);await key('1234');await W(900);
 await p.click('#nwdemo');await W(500);await p.click('#nwl').catch(()=>{});await W(500);await ev(()=>{document.querySelectorAll('#tour').forEach(x=>x.remove());DB.ws.motionOff=1;save();});
 /* close-job (12 Dec 2026): #1206 #1207 #1212 were delivered and paid but never closed → not in profit, stock not taken out */
 const mk=(stage,items,ageDays)=>ev(([stage,items,ageDays])=>{const j0=DB.jobs.find(j=>j.veh&&j.cust);const j=JSON.parse(JSON.stringify(j0));j.id=uid('j');j.no=DB.ws.nextJob++;j.stage=stage;delete j.inv;delete j.invEdit;delete j.returned;delete j.credit;delete j.rems;j.pays=[];j.disc=0;delete j.discPct;
   j.cust=DB.customers.find(c=>c.name&&!isWalk(c)).id;j.items=items?[{k:'labour',d:'Labour',q:1,u:'',p:10,by:'S'}]:[];j.t=now()-ageDays*864e5;j.log=[[j.t,'In']];DB.jobs.push(j);save();return {id:j.id,no:j.no};},[stage,items,ageDays]);
 await ev(()=>{DB.jobs.forEach(j=>{if(!isInvoiced(j)&&j.stage!=='estimate'&&j.stage!=='done')j.stage='estimate';});save();});
 const A=await mk('work',1,0),B=await mk('ready',1,0),C=await mk('ready',1,2),E=await mk('work',0,3),N=await mk('new',0,0),X=await mk('estimate',1,0);
 const txt=()=>ev(()=>document.querySelector('#main').innerText);
 /* 1) the button */
 await ev(id=>go('job',{id}),A.id);await W(300);
 ok(/Close & take payment/.test(await ev(()=>(document.querySelector('#jpay')||{}).textContent||'')),'job bar: «Close & take payment»');
 await p.click('#jpay');await W(300);ok(/Close, payment later/.test(await ev(()=>(document.querySelector('#pmlater')||{}).textContent||'')),'sheet: «Close, payment later»');
 ok(/Nothing is sent to the customer/.test(await ev(()=>document.querySelector('.sheet,#sheet').innerText)),'sheet says nothing is sent to the customer');await ev(()=>closeSheet());
 /* 2) Delivered on a ready job that is not closed opens the close sheet; paying closes it */
 await ev(id=>go('job',{id}),B.id);await W(300);await p.click('#jnext');await W(300);
 ok(await ev(()=>!!document.querySelector('#pmlater')),'«Delivered» on a not-closed car opens the close sheet');
 await p.click('[data-pm="Cash"]');await W(400);ok(await ev(id=>{const j=byId('jobs',id);return isInvoiced(j)&&j.stage==='done'&&jobDue(j)<0.001;},B.id),'paid → invoiced, done, nothing due');
 /* … a worker who can't close sees a clear message and the car stays ready */
 await ev(id=>{window._ci=can.invoice;can.invoice=()=>false;go('job',{id});},C.id);await W(300);
 const nx=await ev(()=>!!document.querySelector('#jnext'));if(nx){await p.click('#jnext');await W(300);}
 ok(await ev(id=>{const j=byId('jobs',id);return j.stage==='ready'&&!isInvoiced(j);},C.id),'worker without close rights: car stays ready, not done without invoice');
 await ev(()=>{can.invoice=window._ci;});
 /* 3) the end-of-day reminder */
 await ev(()=>{DB.ws.closeRemH=0;go('home');});await W(300);let t=await txt();
 ok(/2 cars not closed/.test(t),'home: «2 cars not closed» ('+(t.match(/\d+ cars? not closed[^\n]*/)||[''])[0]+')');
 ok(t.includes('#'+A.no)&&t.includes('#'+C.no)&&!t.includes('#'+X.no+' ')&&!new RegExp('#'+B.no+'\\b').test(t.split('not closed')[1].split('\n')[0]),'lists the open working/ready cars only (no estimate, no closed one)');
 ok(/Empty open job/i.test(t)&&t.includes('#'+E.no),'empty open job older than a day mentioned apart (#'+E.no+')');
 ok(!new RegExp('#'+N.no+'\\b').test((t.match(/Empty open[^\n]*/)||[''])[0]),'today\'s empty job not listed');
 await p.click('[data-cj="'+A.id+'"]');await W(300);ok(await ev(id=>S.r==='job'&&S.p.id===id,A.id),'tap a number → that job');
 /* before the hour: only a car ready since an earlier day shows */
 await ev(()=>{DB.ws.closeRemH=25;go('home');});await W(300);t=await txt();
 ok(!new RegExp('#'+A.no+'\\b').test((t.match(/not closed[^\n]*/)||[''])[0])&&t.includes('#'+C.no),'before 7 pm: only the car ready from an earlier day ('+((t.match(/\d+ cars? not closed[^\n]*/)||['none'])[0])+')');
 await ev(()=>{DB.ws.closeRemH=19;});
 /* setting */
 await ev(()=>go('settings'));await W(300);ok(await ev(()=>!!document.querySelector('#scrh')&&document.querySelector('#scrh').value==='19'),'settings: reminder hour, 19 by default');
 /* Arabic */
 await ev(()=>{DB.ws.lang='ar';S.user.lang='ar';DB.ws.closeRemH=0;});
 await ev(id=>go('job',{id}),A.id);await W(300);ok(/إقفال واستلام الفلوس/.test(await ev(()=>(document.querySelector('#jpay')||{}).textContent||'')),'Arabic: «إقفال واستلام الفلوس»');
 await p.click('#jpay');await W(300);ok(/إقفال، الدفع بعدين/.test(await ev(()=>(document.querySelector('#pmlater')||{}).textContent||'')),'Arabic: «إقفال، الدفع بعدين»');await ev(()=>closeSheet());
 await ev(()=>go('home'));await W(300);t=await txt();ok(/(سيارتين|سيارات|سيارة وحدة) ما انقفل/.test(t),'Arabic home reminder');
 await p.setViewportSize({width:411,height:843});await W(200);await p.screenshot({path:'/tmp/t157_home_ar.png'});
 ok(errs.length===0,'no page errors '+JSON.stringify(errs.slice(0,3)));await b.close();})();
