/* writes, end to end, against the fake Firestore: owner vs read-only, preview → confirm, conflicts, stock, invoices */
const crypto=require('crypto');const B='http://localhost:8788',FS='http://localhost:9099';
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+m);};
async function login(pw){
 const reg=await (await fetch(B+'/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({redirect_uris:['https://claude.ai/api/mcp/auth_callback'],client_name:'Claude',token_endpoint_auth_method:'client_secret_post',grant_types:['authorization_code','refresh_token'],response_types:['code']})})).json();
 const ver=crypto.randomBytes(32).toString('base64url'),ch=crypto.createHash('sha256').update(ver).digest('base64url');
 const au=new URL(B+'/authorize');Object.entries({client_id:reg.client_id,redirect_uri:'https://claude.ai/api/mcp/auth_callback',response_type:'code',code_challenge:ch,code_challenge_method:'S256',state:'s',resource:B+'/mcp'}).forEach(([k,v])=>au.searchParams.set(k,v));
 const rq=((await (await fetch(au)).text()).match(/name="req" value="([^"]+)"/)||[])[1];
 const g=await fetch(B+'/login',{method:'POST',redirect:'manual',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({req:rq,password:pw})});
 const code=new URL(g.headers.get('location')).searchParams.get('code');
 return (await (await fetch(B+'/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',code,code_verifier:ver,redirect_uri:'https://claude.ai/api/mcp/auth_callback',client_id:reg.client_id,client_secret:reg.client_secret})})).json()).access_token;}
const rpc=async(tok,method,params)=>{const r=await fetch(B+'/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream',Authorization:'Bearer '+tok},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});return r.json();};
const call=async(tok,name,args)=>{const j=await rpc(tok,'tools/call',{name,arguments:args});if(j.error)return {RPCERR:j.error.message};const t=j.result.content[0].text;try{return JSON.parse(t);}catch(e){return {TEXT:t,isError:j.result.isError};}};
const dump=async()=>(await fetch(FS+'/__dump')).json();
(async()=>{
 const OW=await login(process.env.PW1),RD=await login(process.env.PW2);ok(OW&&RD,'owner and read-only both signed in');
 const lo=(await rpc(OW,'tools/list',{})).result.tools.map(t=>t.name),lr=(await rpc(RD,'tools/list',{})).result.tools.map(t=>t.name);
 ok(lo.length===15&&lo.includes('close_and_pay')&&lo.includes('move_car')&&lo.includes('merge_cars'),'owner sees 15 tools ('+lo.slice(10).join(', ')+')');ok(lr.length===10&&!lr.some(n=>/open_job|edit_job|close_and_pay|move_car|merge_cars/.test(n)),'read-only sees 10 reading tools only');
 const rw=await call(RD,'close_and_pay',{jobs:[{job_no:1214,method:'Cash'}]});ok(rw.RPCERR||rw.isError||/not found/i.test(rw.TEXT||''),'read-only calling close_and_pay is refused ('+(rw.RPCERR||rw.TEXT||'').slice(0,60)+')');
 let D0=await dump();const c0=D0.commits;
 /* close two jobs: one with parts */
 const nc=await call(OW,'list_jobs',{stage:'not_closed'});const withParts=nc.jobs.map(x=>x.job_no);
 const jp=D0.jobs.find(j=>withParts.includes(j.no)&&j.items.some(i=>i.k==='part'&&i.ref))||D0.jobs.find(j=>withParts.includes(j.no));
 const jl=D0.jobs.find(j=>withParts.includes(j.no)&&j.no!==jp.no);
 const part=jp.items.find(i=>i.k==='part'&&i.ref);const st0=part?D0.parts.find(p=>p.id===part.ref).stock:null;
 const args={jobs:[{job_no:jp.no,method:'Card'},{job_no:jl.no,pay_later:true}]};
 const pv=await call(OW,'close_and_pay',args);ok(pv.preview&&pv.confirm_token&&pv.jobs.length===2,'close 2 jobs → preview with a token');
 ok((await dump()).commits===c0,'preview wrote nothing');
 if(part)ok(pv.stock.some(s=>s.change<0),'preview shows the parts the app will take out: '+JSON.stringify(pv.stock));
 const bad=await call(OW,'close_and_pay',{jobs:[{job_no:jp.no,method:'Cash'},{job_no:jl.no,pay_later:true}],confirm_token:pv.confirm_token});ok(bad.done===false&&/does not match/.test(bad.problem),'token for other arguments refused');
 const dn=await call(OW,'close_and_pay',{...args,confirm_token:pv.confirm_token});ok(dn.done&&dn.written>0,'confirmed → written ('+dn.written+' records)');
 let D1=await dump();const J1=D1.jobs.find(j=>j.no===jp.no),J2=D1.jobs.find(j=>j.no===jl.no);
 ok(J1.inv&&J1.stage==='done'&&J1.pays.some(p=>p.m==='Card'),'#'+jp.no+': invoice #'+(J1.inv&&J1.inv.no)+', done, paid by Card');
 ok(J2.inv&&J2.credit&&J2.stage==='done'&&J2.inv.no!==J1.inv.no,'#'+jl.no+': invoice #'+(J2.inv&&J2.inv.no)+', on credit, done');
 ok(J1.log.slice(-3).every(l=>/· Claude$/.test(l[1])),'history lines signed «· Claude»: '+J1.log.slice(-3).map(l=>l[1]).join(' | '));
 ok(D1.ws.nextInv===D0.ws.nextInv+2,'invoice counter moved by 2 ('+D0.ws.nextInv+'→'+D1.ws.nextInv+')');
 if(part){const q=[J1,J2].flatMap(j=>j.items).filter(i=>i.ref===part.ref).reduce((s,i)=>s+(+i.q||0),0);const st1=D1.parts.find(p=>p.id===part.ref);ok(Math.abs(st1.stock-(st0-q))<0.001&&st1.sd&&st1.sd.claude===-q,'stock '+st0+' → '+st1.stock+' (−'+q+'), counted on device «claude»');}
 ok((D1.moves||[]).length>0||!part,'stock moves recorded: '+(D1.moves||[]).length);ok((D1.audit||[]).some(a=>/Invoice #/.test(a.d)),'audit line for the invoice');
 const again=await call(OW,'close_and_pay',{...args,confirm_token:pv.confirm_token});ok(again.preview&&again.CHANGED&&(await dump()).commits===D1.commits,'same approval used again → nothing written, new preview');
 /* edit an open job: add an oil, discount */
 const open=D1.jobs.find(j=>['new','work'].includes(j.stage)&&!j.inv&&j.cust&&j.veh);const oil=D1.parts.find(p=>/5W-30/i.test(p.name)&&/zic/i.test(p.name)&&!/DUPLICATE/.test(p.name));
 const ea={job_no:open.no,add:[{item:oil.name,qty:4.5}],discount:{amount:1}};
 const ep=await call(OW,'edit_job',ea);ok(ep.preview&&ep.after.lines.some(l=>l.name===oil.name&&l.qty===4.5)&&ep.after.discount===1,'edit preview: '+oil.name.slice(0,30)+' ×4.5, discount 1');
 const ed=await call(OW,'edit_job',{...ea,confirm_token:ep.confirm_token});ok(ed.done,'edit written');
 let D2=await dump();const O2=D2.jobs.find(j=>j.id===open.id);ok(O2.items.some(i=>i.ref===oil.id&&i.q===4.5)&&O2.disc===1&&!O2.inv,'job has the oil and the discount, still open');
 ok(D2.parts.find(p=>p.id===oil.id).stock===D1.parts.find(p=>p.id===oil.id).stock,'adding to an OPEN job does not touch stock');
 /* conflict: someone changes the job on the tablet between preview and yes */
 const cp=await call(OW,'edit_job',{job_no:open.no,notes:'from Claude'});
 const tab=JSON.parse(JSON.stringify(O2));tab.items.push({k:'labour',d:'Tablet line',q:1,u:'',p:3,by:'sushan'});await fetch(FS+'/__poke',{method:'POST',body:JSON.stringify({k:'jobs\u0001'+open.id,v:tab})});
 const cc=await call(OW,'edit_job',{job_no:open.no,notes:'from Claude',confirm_token:cp.confirm_token});ok(cc.preview&&cc.CHANGED,'job changed on the tablet after the preview → not written, new preview');
 const cc2=await call(OW,'edit_job',{job_no:open.no,notes:'from Claude',confirm_token:cc.confirm_token});let D3=await dump();const O3=D3.jobs.find(j=>j.id===open.id);
 ok(cc2.done&&O3.notes==='from Claude'&&O3.items.some(i=>i.d==='Tablet line'),'after a new yes: written, and the tablet\'s line is kept');
 /* edit a CLOSED job: qty down → stock back by the difference, same invoice number */
 if(part){const ln=J1.items.findIndex(i=>i.ref===part.ref)+1,q0=J1.items[ln-1].q;const sB=D3.parts.find(p=>p.id===part.ref).stock;
  const xp=await call(OW,'edit_job',{job_no:jp.no,change:[{line:ln,qty:q0+1}]});const xd=await call(OW,'edit_job',{job_no:jp.no,change:[{line:ln,qty:q0+1}],confirm_token:xp.confirm_token});
  let D4=await dump();const J4=D4.jobs.find(j=>j.no===jp.no);const sA=D4.parts.find(p=>p.id===part.ref).stock;
  ok(xd.done&&J4.inv.no===J1.inv.no&&!J4.invEdit,'closed job changed: same invoice #'+J4.inv.no+', no half state');ok(Math.abs(sA-(sB-1))<0.001,'stock moved only by the difference: '+sB+' → '+sA);
  ok(J4.stage==='done'&&(D4.reminders||[]).some(r=>r.job===J4.id),'closed job stays done after the edit, its reminder made again ('+J4.stage+')');}
 /* open a job: car with an open job is refused; a new car works */
 const exist=D3.vehicles.find(v=>D3.jobs.some(j=>j.veh===v.id&&['new','work','ready'].includes(j.stage)&&!j.inv)&&v.plate);
 const r1=await call(OW,'open_job',{plate:exist.plate});ok(r1.done===false&&/already has an open job/.test(r1.problem),'open_job on a car that already has an open job → refused ('+exist.plate+')');
 const nj={plate:'99999 ZZ',new_car:{make:'Toyota',model:'Hilux',year:'2020'},customer_name:'Test Customer',phone:'90000001',km:120000,add:[{item:'Engine Oil Change – SUV'}]};
 const op=await call(OW,'open_job',nj);ok(op.preview&&op.new_car&&op.new_customer&&op.lines.length===1,'new car + new customer + oil change → preview');
 const od=await call(OW,'open_job',{...nj,confirm_token:op.confirm_token});let D5=await dump();const NJ=D5.jobs.find(j=>j.no===od.job_no_new);
 ok(od.done&&NJ&&NJ.stage==='new'&&D5.vehicles.find(v=>v.id===NJ.veh).plate==='99999 ZZ'&&D5.customers.find(c=>c.id===NJ.cust).name==='Test Customer','job #'+od.job_no_new+' opened for the new car and customer');
 ok(D5.ws.nextJob===D3.ws.nextJob+1,'job counter moved by 1');
 require('fs').writeFileSync('/tmp/fake_after.json',JSON.stringify(D5));
 console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);})().catch(e=>{console.error(e);process.exit(1);});
function jobDueOK(){return true;}
