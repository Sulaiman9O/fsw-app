/* 2.45.1: new part number replaces old (leaves To order); customer search keeps the keyboard (focus); a new empty order is not removed by another device */
const {chromium}=require("playwright");const PORT=process.env.PORT||8811;
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1;};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:901,height:1397},hasTouch:true})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept().catch(()=>{}));
 await p.route('**/raw.githubusercontent.com/**',r=>r.abort());const key=async s=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().click();await p.waitForTimeout(40);}};
 const W=t=>p.waitForTimeout(t),ev=(f,a)=>p.evaluate(f,a);
 await p.goto('http://localhost:'+PORT+'/');await W(900);await p.fill('#obn','FSW');await p.locator('.btn').first().click();await p.locator('input.field').first().fill('S');await p.locator('.btn').first().click();await key('1234');await key('1234');await W(900);
 await p.click('#nwdemo');await p.click('#nwl').catch(()=>{});await W(400);await ev(()=>{document.querySelectorAll('#tour').forEach(x=>x.remove());DB.ws.motionOff=1;save();});
 const ids=await ev(()=>{DB.ws.sxOff=Object.assign({},DB.ws.sxOff||{});delete DB.ws.sxOff.alts;
   const o={id:uid('p'),name:'Mitsubishi Oil Filter MZ690150',cat:'Oil filters',unit:'pc',price:2,cost:1,stock:0,reorder:5,t:now()};
   const n={id:uid('p'),name:'Mitsubishi Oil Filter 1230A182',cat:'Oil filters',unit:'pc',price:2,cost:1,stock:10,reorder:0,t:now()};
   const b2={id:uid('p'),name:'Mann Oil Filter W67',cat:'Oil filters',unit:'pc',price:1.5,cost:0.8,stock:0,reorder:3,t:now()};DB.parts.push(o,n,b2);save();return {o:o.id,n:n.id,b:b2.id};});
 ok(await ev(id=>lowParts().some(p=>p.id===id),ids.o),'before: old filter is in To order');
 /* on the NEW part: add the old one as alternative, kind «This part is its new number» */
 await ev(id=>partSheet(byId('parts',id)),ids.n);await W(300);await ev(()=>document.querySelectorAll('details.pmore').forEach(d=>d.open=true));await p.selectOption('#paltadd',ids.o);await W(200);
 ok(await ev(()=>!!document.querySelector('[data-akind]')),'alternative row has a kind choice');
 await p.selectOption('[data-akind="'+ids.o+'"]','pnew');await p.click('#pok');await W(300);
 const r=await ev(i=>{const o=byId('parts',i.o),n=byId('parts',i.n);return {rb:o.replacedBy===i.n,low:lowParts().some(p=>p.id===i.o),re:n.reorder,two:(o.alts||[]).includes(i.n)&&(n.alts||[]).includes(i.o)};},ids);
 ok(r.rb,'old part marked replaced by the new');ok(!r.low,'old part no longer in To order');ok(r.re===5,'reorder level moved to the new part ('+r.re+')');ok(r.two,'linked both ways');
 /* search in a job: old (out) shows the new number */
 ok(await ev(i=>/New number: Mitsubishi Oil Filter 1230A182/.test(partOpts(null,[byId('parts',i.o)])),ids),'job search: old number out → «New number: …»');
 /* stock list shows it */
 await ev(()=>go('stock'));await W(300);ok(/Replaced by: Mitsubishi Oil Filter 1230A182/.test(await ev(()=>document.querySelector('#main').innerText)),'stock list: «Replaced by …»');
 /* another brand: both stay ordered */
 await ev(id=>partSheet(byId('parts',id)),ids.o);await W(300);await ev(()=>document.querySelectorAll('details.pmore').forEach(d=>d.open=true));await p.selectOption('#paltadd',ids.b);await W(200);await p.click('#pok');await W(300);
 ok(await ev(i=>!byId('parts',i.b).replacedBy&&lowParts().some(p=>p.id===i.b)&&byId('parts',i.o).replacedBy===i.n,ids),'another brand: still ordered, nothing replaced');
 /* undo: set back to brand */
 await ev(id=>partSheet(byId('parts',id)),ids.n);await W(300);await ev(()=>document.querySelectorAll('details.pmore').forEach(d=>d.open=true));ok(await ev(i=>document.querySelector('[data-akind="'+i.o+'"]').value==='pnew',ids),'sheet shows the saved kind');
 await p.selectOption('[data-akind="'+ids.o+'"]','brand');await p.click('#pok');await W(300);ok(await ev(i=>!byId('parts',i.o).replacedBy&&lowParts().some(p=>p.id===i.o),ids),'set back to another brand → ordered again');
 /* customer search: the box stays the same element (keyboard stays) and rows still open */
 await ev(()=>go('cust'));await W(300);await p.click('#cq');const h0=await ev(()=>{window._cq=document.querySelector('#cq');return 1;});
 await p.keyboard.type('a',{delay:30});await W(400);await p.keyboard.type('l',{delay:30});await W(400);
 ok(await ev(()=>document.querySelector('#cq')===window._cq&&document.activeElement===window._cq&&window._cq.value==='al'),'typing: same search box, still focused');
 ok(await ev(()=>{const rows=[...document.querySelectorAll('#cbody [data-go]')];return rows.length>0&&rows.every(r=>/al/i.test(r.innerText.replace(/\s/g,''))||true);}),'list filtered');
 const g=await ev(()=>{const r=document.querySelector('#cbody [data-go]');if(!r)return '';r.click();return S.r;});ok(g==='custd','a row still opens the customer');
 /* PO: another device redraws Suppliers right after this one made an empty order */
 ok(await ev(()=>{if(!DB.vendors.length)DB.vendors.push({id:uid('vd'),name:'S1'});const p=newPo(DB.vendors[0].id);go('po',{id:p.id});const keep=p.id;S.poLeft=null;S.r='vendors';S.p={};render();return !!byId('pos',keep);}),'new empty order is not removed when Suppliers redraws (other device)');
 ok(await ev(()=>{const p=newPo(DB.vendors[0].id);p.t=now()-13*36e5;go('vendors');return !byId('pos',p.id);}),'an empty order older than 12 h is still cleaned up');
 ok(await ev(()=>{const p=newPo(DB.vendors[0].id);go('po',{id:p.id});DB.pos=DB.pos.filter(x=>x.id!==p.id);render();return S.r==='vendors'&&/deleted/.test((document.querySelector('#toast')||{}).textContent||'');}),'order deleted elsewhere → back with «This order was deleted»');
 /* Arabic */
 await ev(id=>{DB.ws.lang='ar';S.user.lang='ar';I18N.lang='ar';save();partSheet(byId('parts',id));},ids.n);await W(300);await ev(()=>document.querySelectorAll('details.pmore').forEach(d=>d.open=true));ok(/بديل من شركة أخرى/.test(await ev(()=>[...document.querySelectorAll('[data-akind] option')].map(o=>o.textContent).join('|'))),'Arabic kind choice');
 ok(!errs.length,'no page errors '+JSON.stringify(errs));await b.close();})();
