/* 2.43.5 (Sulaiman 30 Nov): adding an oil-change service adds NO oil by itself. A sheet asks which oil (most sold, last time first) and which filter;
   one tap adds service + chosen filter + oil in the right litres. «No filter» and «No oil» work; adding a filter part alone adds nothing else; Undo restores. */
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
 const fresh=async()=>ev(()=>{const j0=DB.jobs.find(j=>!isInvoiced(j)&&j.stage!=='estimate'&&vehOf(j)&&!isEV(vehOf(j)));const j=JSON.parse(JSON.stringify(j0));j.id=uid('j');j.no=DB.ws.nextJob++;j.items=[];delete j.rx;DB.jobs.push(j);save();go('job',{id:j.id});
   const s=DB.services.find(s=>rxOf(s)==='oil');return {jid:j.id,sid:s&&s.id,sname:s&&s.name};});
 const items=id=>ev(id=>DB.jobs.find(j=>j.id===id).items.map(i=>({k:i.k,d:i.d,q:i.q,cat:(byId('parts',i.ref)||{}).cat||''})),id);
 const openSvc=async a=>{await p.click('#jadd');await W(500);await p.fill('#aq',a.sname.slice(0,12));await W(500);await p.click(`#sheet [data-sv="${a.sid}"]`);await W(600);};
 let a=await fresh();await W(500);ok(!!a.sid,'demo has an oil-change service: '+a.sname);
 await openSvc(a);
 const sh=await ev(()=>({h:(document.querySelector('#sheet h3')||{}).textContent||'',oils:document.querySelectorAll('#sheet [data-oil]').length,filt:document.querySelectorAll('#sheet [data-of]').length,no:!!document.querySelector('#opno')}));
 ok(/Oil change|تغيير الزيت/.test(sh.h),'tapping the service opens the oil sheet ('+sh.h.trim()+')');
 ok((await items(a.jid)).length===0,'nothing is added before an oil is chosen');
 ok(sh.oils>0&&sh.oils<=7,'it shows the top oils ('+sh.oils+')');ok(sh.filt>=1&&sh.no,'filter chips (with «No filter») and «No oil» are there');
 if(SHOT)await p.screenshot({path:SHOT+'-sheet.png'});
 const pick=await ev(()=>{const b=document.querySelector('#sheet [data-oil]');const pt=byId('parts',b.dataset.oil);return {id:pt.id,name:pt.name};});
 const fsel=await ev(()=>{const b=document.querySelector('#sheet [data-of][aria-pressed="true"]');return b?b.dataset.of:'';});
 await p.click(`#sheet [data-oil="${pick.id}"]`);await W(600);
 let it=await items(a.jid);
 ok(it.some(i=>i.k==='labour'&&i.d===a.sname),'one tap: the service is added');
 ok(it.some(i=>i.d===pick.name&&i.cat==='Engine oil'),'the chosen oil is added');
 ok(!fsel||it.some(i=>i.cat==='Oil filters'),'the chosen filter is added'+(fsel?'':' (no filter offered)'));
 ok(it.filter(i=>i.cat==='Engine oil').length===1,'only one oil, no extra guessed oil');
 ok(await ev(id=>!DB.jobs.find(j=>j.id===id).rx,a.jid),'no «Usual / Maker» bar (no recipe marker)');
 /* Undo puts it all back */
 const ub=await p.locator('#undo button, .undo button, [id*=undo] button').first();if(await ub.count()){await ub.click();await W(500);ok((await items(a.jid)).length===0,'Undo takes the oil change back out');}
 /* No filter + No oil = service only */
 a=await fresh();await W(400);await openSvc(a);await ev(()=>document.querySelector('#sheet [data-of=""]').click());await W(200);await p.click('#opno');await W(600);
 it=await items(a.jid);ok(it.length===1&&it[0].k==='labour','«No filter» + «No oil» = the service only ('+it.map(i=>i.d).join(', ')+')');
 /* No oil keeps the filter */
 a=await fresh();await W(400);await openSvc(a);const hadF=await ev(()=>!!document.querySelector('#sheet [data-of][aria-pressed="true"]:not([data-of=""])'));await p.click('#opno');await W(600);
 it=await items(a.jid);ok(!it.some(i=>i.cat==='Engine oil')&&(!hadF||it.some(i=>i.cat==='Oil filters')),'«No oil» keeps the service and filter, no oil');
 /* litres change follows into the line */
 a=await fresh();await W(400);await openSvc(a);await p.fill('#opq','5.5');await p.locator('#opq').dispatchEvent('change');await W(300);
 const lp=await ev(()=>{const b=[...document.querySelectorAll('#sheet [data-oil]')].find(b=>byId('parts',b.dataset.oil).unit==='L');return b&&b.dataset.oil;});
 if(lp){await p.click(`#sheet [data-oil="${lp}"]`);await W(500);it=await items(a.jid);ok(it.some(i=>i.cat==='Engine oil'&&+i.q===5.5),'litres typed in the sheet go on the oil line (5.5 L)');}else{await ev(()=>closeSheet());ok(true,'(no drum oil in demo, litres check skipped)');}
 /* search + other oil */
 a=await fresh();await W(400);await openSvc(a);const n0=await ev(()=>document.querySelectorAll('#sheet [data-oil]').length);const tot=await ev(()=>DB.parts.filter(p=>p.cat==='Engine oil').length);
 if(tot>6){await p.click('#opall');await W(300);ok(await ev(()=>document.querySelectorAll('#sheet [data-oil]').length)===tot,'«Other oil…» shows all '+tot+' oils');}
 const word=await ev(()=>byId('parts',document.querySelectorAll('#sheet [data-oil]')[document.querySelectorAll('#sheet [data-oil]').length-1].dataset.oil).name.split(' ')[0]);
 await p.fill('#ops',word);await W(300);ok(await ev(w=>[...document.querySelectorAll('#sheet [data-oil]')].every(b=>byId('parts',b.dataset.oil).name.toLowerCase().includes(w.toLowerCase())),word),'search filters the oils by name ('+word+')');
 await ev(()=>closeSheet());
 /* last time first */
 const last=await ev(id=>{const j=DB.jobs.find(x=>x.id===id);const v=vehOf(j);const oils=DB.parts.filter(p=>p.cat==='Engine oil');const pt=oils[oils.length-1];DB.jobs.push({id:uid('j'),no:9999,veh:v.id,cust:j.cust,stage:'done',items:[{k:'part',ref:pt.id,d:pt.name,q:4,p:+pt.price}],pays:[],inv:{no:99999,t:now()-864e5},t:now()-2*864e5});save();return pt.id;},a.jid);
 a=await fresh();await W(400);await openSvc(a);
 ok(await ev(l=>{const b=document.querySelector('#sheet [data-oil]');return b&&b.dataset.oil===l&&/Last time|آخر مرة/.test(b.textContent);},last),'the oil this car had last time is first, marked «Last time»');
 await ev(()=>closeSheet());
 /* adding a filter part alone adds nothing else */
 a=await fresh();await W(400);const fp=await ev(()=>{const f=DB.parts.find(p=>p.cat==='Oil filters');return f&&{id:f.id,name:f.name};});
 if(fp){await p.click('#jadd');await W(500);await p.fill('#aq',fp.name.slice(0,14));await W(500);await p.click(`#sheet [data-pt="${fp.id}"]`);await W(600);await ev(()=>closeSheet());await W(300);it=await items(a.jid);ok(it.length===1&&it[0].cat==='Oil filters','adding an oil filter part alone adds only the filter ('+it.map(i=>i.d).join(', ')+')');}
 /* Arabic */
 a=await fresh();await ev(()=>{DB.ws.lang='ar';S.user.lang='ar';render();});await W(400);await openSvc(a);
 const ar=await ev(()=>document.querySelector('#sheet').innerText);ok(/أي زيت/.test(ar)&&/بدون فلتر/.test(ar)&&/بدون زيت/.test(ar),'Arabic words show');
 if(SHOT)await p.screenshot({path:SHOT+'-ar.png'});
 ok(errs.length===0,'no page errors '+JSON.stringify(errs.slice(0,3)));
 await b.close();})();
