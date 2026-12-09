/* 2.43.8 (worker request 9 Dec): Quick sale button on the home screen */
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
 for(const [w,hh,tag] of [[901,1397,'tab'],[411,843,'ph']]){await p.setViewportSize({width:w,height:hh});await ev(()=>go('home'));await W(500);
  const r=await ev(()=>{const b=document.querySelector('#main [data-go="sale"]');if(!b)return null;const bb=b.getBoundingClientRect();return {w:Math.round(bb.width),h:Math.round(bb.height),top:Math.round(bb.top),txt:b.innerText};});
  ok(!!r,tag+': home has Quick sale');ok(r&&r.h>=48&&r.top<hh,tag+': big enough and on screen without scrolling ('+(r&&r.w)+'x'+(r&&r.h)+' at '+(r&&r.top)+')');
  if(SHOT)await p.screenshot({path:SHOT+'-'+tag+'.png'});}
 await p.click('#main [data-go="sale"]');await W(500);ok(await ev(()=>S.r==='sale'),'tapping it opens Quick sale');
 await ev(()=>{DB.ws.lang='ar';S.user.lang='ar';go('home');});await W(400);ok(/بيع سريع/.test(await ev(()=>document.querySelector('#main [data-go="sale"]').innerText)),'Arabic: «بيع سريع»');
 ok(errs.length===0,'no page errors '+JSON.stringify(errs.slice(0,3)));await b.close();})();
