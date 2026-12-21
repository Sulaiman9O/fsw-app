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
 const jid=await ev(()=>{const j0=DB.jobs.find(j=>!isInvoiced(j)&&j.stage!=='estimate');const j=JSON.parse(JSON.stringify(j0));j.id=uid('j');j.no=DB.ws.nextJob++;j.items=[];j.disc=0;delete j.discPct;DB.jobs.push(j);save();go('job',{id:j.id});return j.id;});await W(400);
 const line=async(o)=>{await ev(([id,o])=>{const j=byId('jobs',id);j.items.push({k:o.k,d:o.d,q:o.q||1,u:'',p:0,neu:1,by:'S'});editItemSheet(j,j.items.length-1,true);},[jid,o]);await W(300);
   await ev(k=>document.querySelector(`#sheet [data-k="${k}"]`).click(),o.k);await p.fill('#ep',String(o.p));await p.fill('#eq',String(o.q||1));
   if(o.out){await p.click('#eo');await W(150);ok(await ev(()=>!document.querySelector('#eocw').hidden),o.d+': «We paid» shows when «From outside» is ticked');if(o.c!==undefined)await p.fill('#eoc',String(o.c));}
   await p.click('#eok');await W(300);return ev(id=>{const j=byId('jobs',id);const it=j.items[j.items.length-1];return {cost:it.cost,out:it.outside,T:jobTotals(j)};},jid);};
 let r=await line({k:'part',d:'Ball joint kit',p:40,out:1});ok(r.out&&r.cost===40,'outside part, «We paid» empty → cost = price 40 (no profit)');ok(Math.abs(r.T.profit-0)<0.001,'job profit 0');
 r=await line({k:'part',d:'Camber bolt',p:4,q:2,out:1,c:3});ok(r.cost===3,'outside part, paid 3 each → cost 3');ok(Math.abs(r.T.profit-2)<0.001,'profit = 2×(4−3) = 2 ('+r.T.profit+')');
 r=await line({k:'labour',d:'Press lower arm (outside)',p:4,out:1,c:2});ok(r.cost===2&&Math.abs(r.T.profit-4)<0.001,'outside service paid 2, sold 4 → profit +2 (total '+r.T.profit+')');ok(Math.abs(r.T.labour-4)<0.001,'it still counts as labour on the invoice');
 r=await line({k:'labour',d:'Our labour',p:10});ok(Math.abs(r.T.profit-14)<0.001,'own labour stays all profit (14)');
 /* edit an outside line: the field shows the saved cost */
 await ev(id=>{const j=byId('jobs',id);editItemSheet(j,1);},jid);await W(300);ok(await ev(()=>document.querySelector('#eoc').value==='3.000'&&document.querySelector('#eo').checked),'editing shows the saved «We paid» 3.000');
 await ev(()=>{DB.ws.lang='ar';S.user.lang='ar';render();});await ev(id=>{const j=byId('jobs',id);editItemSheet(j,1);},jid);await W(300);ok(/التكلفة \(للوحدة\)/.test(await ev(()=>document.querySelector('#sheet').innerText)),'Arabic: «التكلفة (للوحدة)؟»');
 if(SHOT)await p.screenshot({path:SHOT+'.png'});
 ok(errs.length===0,'no page errors '+JSON.stringify(errs.slice(0,3)));await b.close();})();
