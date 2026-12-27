/* the same OAuth + MCP steps Claude does, against a running server */
const crypto=require('crypto');const B=process.env.B||'http://localhost:8787',PW=require('fs').readFileSync('/tmp/mcp_pw','utf8').trim();
const ok=(c,m)=>console.log((c?'PASS ':'FAIL ')+m);
(async()=>{
 const reg=await (await fetch(B+'/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({redirect_uris:['https://claude.ai/api/mcp/auth_callback'],client_name:'Claude',token_endpoint_auth_method:'client_secret_post',grant_types:['authorization_code','refresh_token'],response_types:['code']})})).json();
 ok(reg.client_id&&reg.client_secret,'register a client');
 const ver=crypto.randomBytes(32).toString('base64url'),ch=crypto.createHash('sha256').update(ver).digest('base64url');
 const au=new URL(B+'/authorize');Object.entries({client_id:reg.client_id,redirect_uri:'https://claude.ai/api/mcp/auth_callback',response_type:'code',code_challenge:ch,code_challenge_method:'S256',state:'st1',scope:'shopflo.read',resource:B+'/mcp'}).forEach(([k,v])=>au.searchParams.set(k,v));
 const page=await (await fetch(au)).text();const rq=(page.match(/name="req" value="([^"]+)"/)||[])[1];ok(rq&&/كلمة السر/.test(page),'sign-in page shows (Arabic)');
 const bad=await fetch(B+'/login',{method:'POST',redirect:'manual',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({req:rq,password:'wrong-password'})});ok(bad.status===401,'wrong password refused');
 const good=await fetch(B+'/login',{method:'POST',redirect:'manual',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({req:rq,password:PW})});
 const loc=new URL(good.headers.get('location')||'http://x/');ok(good.status===302&&loc.searchParams.get('state')==='st1'&&loc.searchParams.get('code'),'right password → back to Claude with a code');
 const tk=async b=>(await fetch(B+'/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(b)})).json();
 const T=await tk({grant_type:'authorization_code',code:loc.searchParams.get('code'),code_verifier:ver,redirect_uri:'https://claude.ai/api/mcp/auth_callback',client_id:reg.client_id,client_secret:reg.client_secret});
 ok(T.access_token&&T.refresh_token,'code → access + refresh token');
 const T2=await tk({grant_type:'authorization_code',code:loc.searchParams.get('code'),code_verifier:ver,redirect_uri:'https://claude.ai/api/mcp/auth_callback',client_id:reg.client_id,client_secret:reg.client_secret});ok(!T2.access_token,'same code twice refused');
 const T3=await tk({grant_type:'authorization_code',code:loc.searchParams.get('code')+'x',code_verifier:ver,client_id:reg.client_id,client_secret:reg.client_secret});ok(!T3.access_token,'tampered code refused');
 const R=await tk({grant_type:'refresh_token',refresh_token:T.refresh_token,client_id:reg.client_id,client_secret:reg.client_secret});ok(R.access_token,'refresh works');
 const rpc=async(tok,method,params,id=1)=>{const r=await fetch(B+'/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream',Authorization:'Bearer '+tok},body:JSON.stringify({jsonrpc:'2.0',id,method,params})});return {st:r.status,j:await r.json().catch(()=>null)};};
 ok((await rpc('bad.token','tools/list',{})).st===401,'fake token refused');
 const init=await rpc(T.access_token,'initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'test',version:'1'}});ok(init.j&&init.j.result&&init.j.result.serverInfo.name==='shopflo','initialize');
 const L=await rpc(T.access_token,'tools/list',{});const names=L.j.result.tools.map(t=>t.name);ok(names.length===9&&L.j.result.tools.every(t=>t.annotations&&t.annotations.readOnlyHint),'9 tools, all read-only: '+names.join(', '));
 require('fs').writeFileSync('/tmp/mcp_tok',T.access_token);
})().catch(e=>{console.error(e);process.exit(1);});
