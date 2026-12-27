/* 27 Dec 2026: hold a payment on the invoice page → «Cancel this payment?» stays open after the finger is lifted, also when the
   finger was over the dark part above the sheet; the button then cancels only that payment. Other taps work straight after.
   Serve ../www first (or set URL to another build). SHOT=folder saves screenshots. */
const {chromium}=require('playwright');const URL=process.env.URL||'http://localhost:8811/';
(async()=>{const b=await chromium.launch();const errs=[],R=[];const ok=(c,m)=>{R.push(!!c);console.log((c?'PASS ':'FAIL ')+m);};
 for(const lang of ['en','ar']){const ctx=await b.newContext({viewport:{width:412,height:900},hasTouch:true,isMobile:true,deviceScaleFactor:2});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.route('**/raw.githubusercontent.com/**',r=>r.abort());
  const W=ms=>p.waitForTimeout(ms);const key=async s=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().tap();await W(40);}};
  await p.goto(URL);await W(900);await p.fill('#obn','Garage');await p.locator('.btn').first().tap();await p.locator('input.field').first().fill('S');await p.locator('.btn').first().tap();await key('1234');await key('1234');await W(900);await p.click('#nwdemo').catch(()=>{});await p.click('#nwl').catch(()=>{});await W(300);
  await p.evaluate(lang=>{const t=document.getElementById('tour');if(t)t.remove();closeSheet();DB.ws.lang=lang;DB.users[0].lang=lang;const y=now()-864e5;
   DB.customers.push({id:'cT',name:'Test Owner',phone:'90001111',t:y});DB.vehicles.push({id:'vT',cust:'cT',make:'Toyota',model:'Sequoia',year:'2023',plate:'777 T',km:5});
   DB.jobs.push({id:'jT',no:1295,cust:'cT',veh:'vT',km:5,stage:'done',items:[{k:'labour',d:'Oil change',q:1,p:26.7}],disc:0,t:y,by:'S',log:[],inv:{no:1242,t:y},pays:[{m:'Card',amt:26.7,t:y,by:'S'},{m:'Card',amt:26.725,t:y+3e5,by:'S'}]});save();S.user=DB.users[0];go('inv',{id:'jT'});},lang);await W(500);
  const cdp=await ctx.newCDPSession(p);
  for(const block of ['center','end']){const pay=p.locator('[data-pyi="1"]');await pay.evaluate((e,b)=>{e.scrollIntoView({block:b});if(b==='end')scrollBy(0,120);/* above the bottom bar */},block);await W(300);if(process.env.SHOT&&block==='center')await p.screenshot({path:process.env.SHOT+'/pay-'+lang+'.png'});
   const bb=await pay.boundingBox();await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:bb.x+80,y:bb.y+bb.height/2}]});await W(900);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await W(500);
   ok(await p.evaluate(()=>/26\.725/.test((document.querySelector('#sheet')||{}).textContent||'')),lang+'/'+block+': the question stays open after the finger is lifted');
   if(process.env.SHOT&&block==='center')await p.screenshot({path:process.env.SHOT+'/confirm-'+lang+'.png'});
   if(block==='center'){const c=p.locator('#sheet [data-close]');if(await c.count())await c.tap();await W(400);ok(!(await p.$('#sheet')),lang+': the first tap after it works (Close)');}}
  const y=p.locator('#sheet button',{hasText:'✕'});if(await y.count())await y.first().tap();else await p.locator('#sheet button.btn:not(.ghost)').first().tap({timeout:800}).catch(()=>{});await W(400);
  ok(await p.evaluate(()=>JSON.stringify(byId('jobs','jT').pays.map(x=>x.amt)))==='[26.7]',lang+': only 26.725 is cancelled');ok(await p.evaluate(()=>byId('jobs','jT').inv.no===1242&&!byId('jobs','jT').returned),lang+': the invoice stays');await ctx.close();}
 ok(!errs.length,'no page errors '+errs.join('|'));console.log(R.every(x=>x)?'ALL PASS':'SOME FAIL');await b.close();process.exit(R.every(x=>x)?0:1);})();
