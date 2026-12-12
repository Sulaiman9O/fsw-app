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
 /* 2.43.9: an invoice opened to edit is never left without its invoice (QA 1.2, job #1187 sat without its invoice 4 times) */
 const st=await ev(()=>{const p=DB.parts.find(p=>+p.stock>=10&&+p.price>0);const j0=DB.jobs.find(j=>!isInvoiced(j)&&j.stage!=='estimate');const j=JSON.parse(JSON.stringify(j0));j.id=uid('j');j.no=DB.ws.nextJob++;j.disc=0;delete j.discPct;delete j.invEdit;delete j.inv;j.pays=[];
   const c=DB.customers.find(c=>c.name&&!isWalk(c));j.cust=c.id;j.items=[{k:'part',d:p.name,ref:p.id,q:1,u:'',p:+p.price,by:'S'},{k:'labour',d:'Labour',q:1,u:'',p:10,by:'S'}];DB.jobs.push(j);issueInvoice(j);const T=jobTotals(j);j.pays.push({m:'Cash',amt:T.total,t:now(),by:'S'});closeJob(j);save();
   return {id:j.id,pid:p.id,s0:+p.stock,no:j.inv.no,t:j.inv.t,tot:T.total,price:+p.price,np:DB.ws.nextInv};});
 const J=()=>ev(([id,pid])=>{const j=byId('jobs',id);const T=jobTotals(j);return {inv:j.inv&&j.inv.no,t:j.inv&&j.inv.t,ed:j.inv&&j.inv.edited,ie:!!j.invEdit,stage:j.stage,due:T.due,tot:T.total,pays:(j.pays||[]).length,stock:+byId('parts',pid).stock,inv2:isInvoiced(j),np:DB.ws.nextInv};},[st.id,st.pid]);
 ok(st.s0>0,'setup: invoiced #'+st.no+', paid in full, stock '+st.s0);
 const open=async()=>{await ev(id=>go('job',{id}),st.id);await W(300);await ev(id=>editInvAsk(byId('jobs',id)),st.id);await W(250);await p.click('#ieok');await W(400);};
 /* 1) edit: 2 of the part instead of 1, then leave with the work list */
 await open();ok(await ev(id=>S.r==='job'&&S.p.id===id,st.id),'«Edit the invoice» opens the job');
 ok(/saved|تنحفظ/i.test(await ev(()=>document.querySelector('#main').innerText)),'banner says the invoice is saved when you leave');
 await ev(id=>{const j=byId('jobs',id);j.items[0].q=2;save();render();},st.id);await ev(()=>go('work'));await W(300);let r=await J();
 ok(r.inv===st.no&&r.t===st.t,'leaving: same invoice number and date ('+r.inv+')');ok(!r.ie&&r.inv2,'leaving: no half state, invoice counts again');
 ok(Math.abs(r.stock-(st.s0-1))<0.001,'stock moved only by the difference: 1 more out (now '+r.stock+', after the first invoice '+st.s0+')');ok(Math.abs(r.due-st.price)<0.001,'the extra part is due ('+r.due+')');ok(r.stage!=='done','not paid in full → not closed');ok(r.np===st.np,'no new invoice number used');
 /* 2) edit with no change, leave with Home: nothing moves */
 const b2=await J();await open();await ev(()=>go('home'));await W(300);r=await J();ok(r.inv===st.no&&!r.ie&&Math.abs(r.stock-b2.stock)<0.001&&r.pays===b2.pays&&Math.abs(r.tot-b2.tot)<0.001,'no change: same number, stock, payments, total');
 /* 3) pay the rest, then edit down (remove the labour): money back and job done */
 await ev(id=>{const j=byId('jobs',id);j.pays.push({m:'Cash',amt:jobTotals(j).due,t:now(),by:'S'});closeJob(j);save();},st.id);
 await open();await ev(id=>{const j=byId('jobs',id);j.items.splice(1,1);save();render();},st.id);await ev(()=>go('work'));await W(300);r=await J();
 ok(r.inv===st.no&&!r.ie,'edit down: invoice kept');ok(Math.abs(r.due)<0.001&&r.stage==='done','edit down: paid back, job done (due '+r.due+', '+r.stage+')');
 ok(await ev(id=>byId('jobs',id).pays.some(p=>p.refund&&p.amt<0),st.id),'edit down: a give-back of 10 is recorded');
 /* 4) app closed in the middle of editing → back on another screen, it is saved */
 await open();await ev(id=>{const j=byId('jobs',id);j.items[0].q=3;save();},st.id);await W(2000);
 await p.reload();await W(1200);try{await key('1234');}catch(e){}await W(900);await ev(()=>{document.querySelectorAll('#tour').forEach(x=>x.remove());});
 await ev(()=>{if(S.user)go('home');});await W(400);r=await J();
 ok(r.inv===st.no&&!r.ie,'after the app was closed mid-edit: invoice back with the same number');ok(Math.abs(r.stock-(st.s0-2))<0.001,'stock = 3 out ('+r.stock+')');
 /* 5) another phone is editing it right now: this phone does not touch it */
 await ev(id=>{const j=byId('jobs',id);j.invEdit={no:j.inv.no,t:j.inv.t,edited:1,dev:'otherphone',at:now()};delete j.inv;save();},st.id);await ev(()=>go('work'));await W(300);
 ok(await ev(id=>!!byId('jobs',id).invEdit,st.id),'an edit open on another phone is left alone');
 /* … but an old one (no phone mark, untouched for an hour) is saved */
 await ev(id=>{const j=byId('jobs',id);j.invEdit={no:j.invEdit.no,t:j.invEdit.t,edited:1};(j.log=j.log||[]).forEach(l=>l[0]=Math.min(l[0],now()-3600e3));save();},st.id);await ev(()=>go('home'));await W(300);
 r=await J();ok(r.inv===st.no&&!r.ie,'a forgotten edit from before this version is saved again');
 await ev(()=>{DB.ws.lang='ar';S.user.lang='ar';});await open();ok(/تنحفظ/.test(await ev(()=>document.querySelector('#main').innerText)),'Arabic banner');await ev(()=>go('home'));
 ok(errs.length===0,'no page errors '+JSON.stringify(errs.slice(0,3)));await b.close();})();
