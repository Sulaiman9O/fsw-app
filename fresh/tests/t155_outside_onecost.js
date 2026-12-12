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
 /* 10 Dec 2026 QA 1.1: owner with the eye on saw two cost fields on an outside line; what was typed in «Cost each» was lost */
 const jid=await ev(()=>{const j0=DB.jobs.find(j=>!isInvoiced(j)&&j.stage!=='estimate');const j=JSON.parse(JSON.stringify(j0));j.id=uid('j');j.no=DB.ws.nextJob++;j.items=[{k:'part',d:'Ball joint kit',q:1,u:'',p:40,cost:40,costSet:1,outside:true,by:'S'},{k:'part',d:'Shop part',q:1,u:'',p:5,cost:2,by:'S'}];j.disc=0;delete j.discPct;DB.jobs.push(j);save();S.eye=Date.now();go('job',{id:j.id});return j.id;});await W(400);
 const vis=sel=>ev(s=>{const e=document.querySelector(s);if(!e)return false;const w=e.closest('label')||e;return !w.hidden&&w.getBoundingClientRect().height>0;},sel);
 await ev(id=>{S.eye=Date.now();editItemSheet(byId('jobs',id),0);},jid);await W(300);
 ok(await vis('#eoc'),'outside line: «We paid» shows');ok(!(await vis('#ec')),'outside line: no second «Cost each» field');
 await p.fill('#eoc','30');await p.click('#eok');await W(300);
 ok(await ev(id=>byId('jobs',id).items[0].cost===30,jid),'typed 30 → cost saved 30');
 /* untick outside: the owner cost field comes back, «We paid» hides */
 await ev(id=>{S.eye=Date.now();editItemSheet(byId('jobs',id),0);},jid);await W(300);await p.click('#eo');await W(150);
 ok(await vis('#ec')&&!(await vis('#eoc')),'untick «From outside» → «Cost each» shows, «We paid» hides');
 await p.fill('#ec','25');await p.click('#eok');await W(300);ok(await ev(id=>{const it=byId('jobs',id).items[0];return it.cost===25&&!it.outside;},jid),'not outside, owner typed 25 → cost 25');
 /* tick it again: one field only, and it starts with the cost */
 await ev(id=>{S.eye=Date.now();editItemSheet(byId('jobs',id),0);},jid);await W(300);await p.click('#eo');await W(150);
 ok(!(await vis('#ec'))&&await vis('#eoc'),'tick again → only «We paid»');
 /* a normal stock-type part keeps its owner cost field */
 await ev(id=>{S.eye=Date.now();editItemSheet(byId('jobs',id),1);},jid);await W(300);ok(await vis('#ec'),'normal part: «Cost each» shows for the owner');
 ok(errs.length===0,'no page errors '+JSON.stringify(errs.slice(0,3)));await b.close();})();
