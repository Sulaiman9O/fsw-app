/* 2.43.6 (Sulaiman 8 Dec): a job with a service can't be invoiced for a «Walk-in» customer until the name is written; parts-only is not asked.
   Home search shows customers (name/phone, even with no car) with call / WhatsApp; tapping opens the customer page. */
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
 const mk=async(o)=>ev(o=>{let c={id:uid('c'),name:o.walk?'Walk-in':'Named Guy',phone:o.phone||'',t:now()};DB.customers.push(c);const v={id:uid('v'),cust:c.id,make:'Toyota',model:'Camry',year:'2019',plate:'Q '+Math.floor(Math.random()*9999),km:1000,t:now()};DB.vehicles.push(v);
   const s=DB.services[0],pt=DB.parts.find(p=>+p.price>0);const items=[];if(o.svc)items.push({k:'labour',ref:s.id,d:s.name,q:1,p:+s.price||5});if(o.part)items.push({k:'part',ref:pt.id,d:pt.name,q:1,p:+pt.price,cost:+pt.cost||0});
   const j={id:uid('j'),no:DB.ws.nextJob++,cust:c.id,veh:v.id,km:0,stage:'work',items,disc:0,t:now(),by:'S',log:[],pays:[]};DB.jobs.push(j);save();go('job',{id:j.id});return {jid:j.id,cid:c.id,vid:v.id};},o);
 /* 1: walk-in + service → asked */
 let a=await mk({walk:1,svc:1,part:1});await W(400);await ev(id=>payNow(byId('jobs',id)),a.jid);await W(400);
 let st=await ev(()=>({name:!!document.querySelector('#ngn'),dis:document.querySelector('#ngok')&&document.querySelector('#ngok').disabled}));
 ok(st.name,'walk-in + service: the name is asked before the invoice');ok(st.dis,'«Save and continue» is off while the name is empty');
 await ev(()=>document.querySelector('#sheet [data-close]').click());await W(300);ok(await ev(id=>!byId('jobs',id).inv,a.jid),'closing it makes no invoice');
 await ev(id=>payNow(byId('jobs',id)),a.jid);await W(400);await p.fill('#ngn','Ahmed Test');await p.fill('#ngp','91234567');await p.click('#ngok');await W(500);
 ok(await ev(id=>byId('customers',id).name==='Ahmed Test'&&byId('customers',id).phone==='91234567',a.cid),'the name and phone are saved on the customer');
 ok(await ev(()=>!!document.querySelector('#sheet [data-pm]')),'then the payment sheet opens as usual');
 await ev(()=>document.querySelector('#sheet [data-pm]').click());await W(500);ok(await ev(id=>!!byId('jobs',id).inv,a.jid),'and the invoice is made');
 /* 2: parts only → not asked */
 a=await mk({walk:1,part:1});await W(300);await ev(id=>payNow(byId('jobs',id)),a.jid);await W(400);ok(await ev(()=>!document.querySelector('#ngn')&&!!document.querySelector('#ckany')),'walk-in buying parts only: name not required, 2.45.0 reminder shown');await p.click('#ckany');await W(300);ok(await ev(()=>!!document.querySelector('#sheet [data-pm]')),'… «Close anyway» → payment');await ev(()=>closeSheet());
 /* 3: named → not asked */
 a=await mk({svc:1});await W(300);await ev(id=>payNow(byId('jobs',id)),a.jid);await W(400);ok(await ev(()=>!document.querySelector('#ngn')),'named customer: not asked');await ev(()=>closeSheet());
 /* 4: job screen «Make invoice» path too */
 a=await mk({walk:1,svc:1});await W(300);await ev(id=>makeInvoice(byId('jobs',id)),a.jid);await W(400);ok(await ev(()=>!!document.querySelector('#ngn')),'«Make invoice» on the job asks too');
 /* 5: known phone → link to that customer */
 const known=await ev(()=>{const c={id:uid('c'),name:'Salim Known',phone:'+968 9555 1234',t:now()};DB.customers.push(c);save();return c.id;});
 await p.fill('#ngp','95551234');await W(200);ok(await ev(()=>/Salim Known/.test((document.querySelector('[data-ngk]')||{}).textContent||'')),'a phone we know offers Salim Known');
 await p.click('[data-ngk]');await W(500);ok(await ev(([j,k])=>byId('jobs',j).cust===k&&vehOf(byId('jobs',j)).cust===k,[a.jid,known]),'tapping it puts the job and car under him');
 ok(await ev(()=>/Make invoice|الفاتورة/.test((document.querySelector('#sheet')||{}).textContent||'')),'then «Make invoice» continues');await ev(()=>closeSheet());
 /* 5b: by name too, in the gate and in «Add the customer name» */
 a=await mk({walk:1,svc:1});await W(300);await ev(id=>makeInvoice(byId('jobs',id)),a.jid);await W(400);await p.fill('#ngn','salim kn');await W(200);
 ok(await ev(()=>[...document.querySelectorAll('[data-ngk]')].some(b=>/Salim Known/.test(b.textContent))),'typing part of the name suggests Salim Known');await ev(()=>closeSheet());
 await ev(id=>{go('job',{id});jobCustSheet(byId('jobs',id));},a.jid);await W(400);await p.fill('#jcn','salim');await W(200);
 ok(await ev(()=>[...document.querySelectorAll('[data-jc]')].some(b=>/Salim Known/.test(b.textContent))),'«Add the customer name»: typing the name suggests him');
 await p.click('[data-jc]');await W(400);ok(await ev(([j,k])=>byId('jobs',j).cust===k,[a.jid,known]),'tapping him puts the job under him');
 /* 6: home search finds customers */
 await ev(()=>{const c={id:uid('c'),name:'Zahran NoCar',phone:'99887766',t:now()};DB.customers.push(c);save();go('counter');});await W(400);
 await p.fill('#cq','zahran');await W(400);
 let r=await ev(()=>({rows:[...document.querySelectorAll('#cres [data-cu]')].map(b=>b.textContent),call:!!document.querySelector('#cres a[href^="tel:"]'),wa:!!document.querySelector('#cres [data-cwa]')}));
 ok(r.rows.some(t=>/Zahran NoCar/.test(t)),'search by name finds a customer with no car');ok(r.call&&r.wa,'the row has call and WhatsApp');
 if(SHOT)await p.screenshot({path:SHOT+'-search.png'});
 await p.fill('#cq','99887');await W(300);ok(await ev(()=>[...document.querySelectorAll('#cres [data-cu]')].some(b=>/Zahran/.test(b.textContent))),'search by phone finds him');
 await p.click('#cres [data-cu]');await W(400);ok(await ev(()=>S.r==='custd'),'tapping the name opens his page');
 await ev(()=>go('counter'));await W(300);await p.fill('#cq','walk');await W(300);ok(await ev(()=>!document.querySelectorAll('#cres [data-cu]').length),'«Walk-in» records are not listed as customers');
 await ev(()=>{DB.ws.lang='ar';S.user.lang='ar';render();});await W(300);a=await mk({walk:1,svc:1});await W(300);await ev(id=>payNow(byId('jobs',id)),a.jid);await W(400);
 ok(/اسم الزبون/.test(await ev(()=>document.querySelector('#sheet').innerText)),'Arabic: «اسم الزبون»');if(SHOT)await p.screenshot({path:SHOT+'-name.png'});
 ok(errs.length===0,'no page errors '+JSON.stringify(errs.slice(0,3)));await b.close();})();
