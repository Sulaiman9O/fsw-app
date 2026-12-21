/* 2.43.6 (Sulaiman 3 Dec): customer page — every car has a big «Open a job» button; adding a new car asks to open a job for it. */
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
 const cid=await ev(()=>{const c=DB.customers.find(c=>DB.vehicles.some(v=>v.cust===c.id));return c.id;});
 for(const [w,h,tag] of [[901,1397,'tab'],[411,843,'ph']]){await p.setViewportSize({width:w,height:h});
 await ev(id=>go('custd',{id}),cid);await W(500);
 const r=await ev(()=>{const b=[...document.querySelectorAll('#main .ccar .cjob')];const n=document.querySelectorAll('#main .ccar').length;const bb=b[0]&&b[0].getBoundingClientRect();const hb=document.querySelector('#main .ccar .h b').getBoundingClientRect();return {n,b:b.length,w:bb&&Math.round(bb.width),h:bb&&Math.round(bb.height),txt:b[0]&&b[0].textContent,nameW:Math.round(hb.width),old:document.querySelectorAll('#main .ccar .h [data-ctr]').length};});
 ok(r.b===r.n&&r.b>0,tag+': every car card has the «Open a job» button ('+r.b+'/'+r.n+')');ok(r.h>=44&&r.w>200,tag+': it is big ('+r.w+'x'+r.h+')');ok(r.old===0,tag+': the small «Car in» link is gone');ok(r.nameW>100,tag+': car name has room ('+r.nameW+'px)');
 if(SHOT)await p.screenshot({path:SHOT+'-'+tag+'.png'});if(process.env.DBG)console.log(await ev(()=>{const h=document.querySelector('#main .ccar .h');return [...h.querySelectorAll('*')].map(e=>e.tagName+'.'+e.className+':'+Math.round(e.getBoundingClientRect().width)+' '+getComputedStyle(e).display+' ws='+getComputedStyle(e).whiteSpace+' wb='+getComputedStyle(e).wordBreak).join(' | ')+' H:'+getComputedStyle(h).display+' '+h.outerHTML.slice(0,300);}));}
 const vid=await ev(()=>document.querySelector('#main .ccar .cjob').dataset.ctr);await p.click('#main .ccar .cjob');await W(500);
 ok(await ev(v=>S.r==='counter'&&S.p.vid===v,vid),'tapping it goes to the counter with that car');
 /* add a new car → asked */
 await ev(id=>go('custd',{id}),cid);await W(400);const n0=await ev(()=>DB.vehicles.length);await p.click('#vadd2');await W(400);await p.fill('#vp','T 4242');await p.fill('#vk','12000');await p.click('#vok');await W(500);
 const ask=await ev(()=>({t:(document.querySelector('#sheet')||{}).innerText||'',n:DB.vehicles.length}));ok(ask.n===n0+1,'the new car is saved');ok(/Open a job|فتح أمر عمل/.test(ask.t),'the app asks to open a job for it');
 if(SHOT)await p.screenshot({path:SHOT+'-ask.png'});
 const nv=await ev(()=>DB.vehicles[DB.vehicles.length-1].id);await p.click('#ncj');await W(500);ok(await ev(v=>S.r==='counter'&&S.p.vid===v,nv),'«Open a job» goes to the counter with the new car');
 /* «Not now» just closes */
 await ev(id=>go('custd',{id}),cid);await W(400);await p.click('#vadd2');await W(400);await p.fill('#vp','T 4343');await p.click('#vok');await W(500);await p.click('#sheet [data-close]');await W(300);ok(await ev(()=>S.r==='custd'&&!document.querySelector('#sheet')),'«Close» stays on the customer page');
 /* editing a car does not ask */
 await ev(()=>{const b=document.querySelector('#main [data-ve2]');b.click();});await W(400);await p.click('#vok');await W(400);ok(await ev(()=>!document.querySelector('#ncj')),'editing a car does not ask');
 /* Arabic */
 await ev(()=>{DB.ws.lang='ar';S.user.lang='ar';render();});await W(300);ok(/فتح أمر عمل/.test(await ev(()=>document.querySelector('#main').innerText)),'Arabic: «فتح أمر عمل»');
 ok(errs.length===0,'no page errors '+JSON.stringify(errs.slice(0,3)));await b.close();})();
