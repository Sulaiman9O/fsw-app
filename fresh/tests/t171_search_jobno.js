/* 27 Dec 2026: the search on the home page finds a car by its job card number or invoice number, also typed with Arabic digits.
   Serve ../www first (or set URL to another build). SHOT=folder saves screenshots. */
const {chromium}=require('playwright');const URL=process.env.URL||'http://localhost:8811/';
(async()=>{const b=await chromium.launch();const errs=[],R=[];const ok=(c,m)=>{R.push(!!c);console.log((c?'PASS ':'FAIL ')+m);};
 for(const lang of ['en','ar']){const ctx=await b.newContext({viewport:{width:412,height:900},hasTouch:true,isMobile:true,deviceScaleFactor:2});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.route('**/raw.githubusercontent.com/**',r=>r.abort());
  const W=ms=>p.waitForTimeout(ms);const key=async s=>{for(const k of s){await p.locator('.key',{hasText:new RegExp('^'+k+'$')}).first().tap();await W(40);}};
  await p.goto(URL);await W(900);await p.fill('#obn','Garage');await p.locator('.btn').first().tap();await p.locator('input.field').first().fill('S');await p.locator('.btn').first().tap();await key('1234');await key('1234');await W(900);await p.click('#nwdemo').catch(()=>{});await p.click('#nwl').catch(()=>{});await W(300);
  await p.evaluate(lang=>{const t=document.getElementById('tour');if(t)t.remove();closeSheet();DB.ws.motionOff=1;DB.ws.lang=lang;DB.users[0].lang=lang;
   const c={id:'cT',name:'Test Owner',phone:'90001111',t:now()},v={id:'vT',cust:'cT',make:'Toyota',model:'Sequoia',year:'2023',plate:'777 T',km:5};DB.customers.push(c);DB.vehicles.push(v);
   DB.jobs.push({id:'jT',no:1295,cust:'cT',veh:'vT',km:5,stage:'done',items:[{k:'labour',d:'Oil change',q:1,p:26.7}],disc:0,t:now()-864e5,by:'S',log:[],inv:{no:1242,t:now()-864e5},pays:[{m:'Card',amt:26.7,t:now()-864e5,by:'S'},{m:'Card',amt:26.725,t:now()-863e5,by:'S'}]});save();S.user=DB.users[0];go('home');},lang);await W(300);
  await p.tap('.srch');await W(300);
  const find=async q=>{await p.fill('#cq',q);await W(250);return p.evaluate(()=>/Sequoia/.test(document.querySelector('#cres').textContent));};
  for(const [q,m] of [['Sequoia','car name'],['777','plate'],['٧٧٧','plate, Arabic digits'],['90001111','phone'],['٩٠٠٠١١١١','phone, Arabic digits'],['1242','invoice number'],['1295','job number'],['#1295','#job number'],['١٢٩٥','job number, Arabic digits']])ok(await find(q),lang+': '+m+' '+q);
  ok(!(await find('129')),lang+': part of a job number finds nothing');
  await p.fill('#cq','1295');await W(250);if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/search-'+lang+'.png'});
  ok(await p.evaluate(ar=>/أمر عمل/.test(document.querySelector('#cres').textContent)===ar,lang==='ar'),lang+': heading in the right language');
  const row=await p.$('#cres [data-go="job:jT"]');ok(row,lang+': the job card is listed');
  if(row){ok(!(await p.$('#cres .hint')),lang+': no «not found» beside it');await row.tap();await W(300);ok(await p.evaluate(()=>S.r==='job'&&S.p.id==='jT'),lang+': tap opens the job card');}
  await p.evaluate(()=>go('inv',{id:'jT'}));await W(300);const pay=await p.$('[data-pyi="1"]');const bx=await pay.boundingBox();const cdp=await ctx.newCDPSession(p);const pt={x:bx.x+60,y:bx.y+bx.height/2};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]});await W(900);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await W(300);
  ok(await p.evaluate(()=>/26\.725/.test((document.querySelector('#sheet')||{}).textContent||'')),lang+': press and hold the payment asks to cancel it');await ctx.close();}
 ok(!errs.length,'no page errors '+errs.join('|'));console.log(R.every(x=>x)?'ALL PASS':'SOME FAIL');await b.close();process.exit(R.every(x=>x)?0:1);})();
