/* find_part — end to end against the fake Firestore, made-up data (no real customers).
   node test/profit_test.js   (starts its own fake Firestore + server, then stops them) */
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const FSP = 9133, SP = 8793, B = 'http://localhost:' + SP, PW1 = 'owner-pass-123', PW2 = 'reader-pass-123';
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const T0 = Date.UTC(2026, 11, 13, 6, 0) - 0;   /* 10:00 Oman on 13 Dec */
const job = (no, inv, items, x = {}) => ({ id: 'j' + no, no, stage: 'done', t: T0 - 3600e3, veh: 'v1', cust: 'c1', items, inv: inv && { no: inv, t: T0 + no * 60e3 }, pays: [], ...x });
const data = {
  ws: { name: 'Test', currency: 'OMR', nextInv: 2000, nextJob: 3000 },
  customers: [{ id: 'c1', name: 'Test customer', phone: '90000000' }], vehicles: [{ id: 'v1', cust: 'c1', make: 'Toyota', model: 'Camry', plate: '1 A' }],
  vendors: [{ id: 'vA', name: 'Supplier A' }, { id: 'vB', name: 'Supplier B' }],
  parts: [
    { id: 'p1', name: 'A/T filter Camry', num: '35330-73010', cat: 'Filters', price: 12, cost: 7.5, stock: 0, unit: 'pc', loc: 'B2', vprices: { vA: { cost: 7, t: T0 - 20 * 864e5 }, vB: { cost: 8, t: T0 - 864e5 } } },
    { id: 'p2', name: 'A/T pan gasket Camry', num: '35168-73010', codes: ['GSK-1'], cat: 'Gaskets', price: 4, stock: 3, unit: 'pc' },
    { id: 'p3', name: 'Oil filter', num: '90915-YZZE1', cat: 'Filters', price: 2, cost: 0.9, stock: 40, reorder: 10 },
    { id: 'p4', name: 'Oil filter DUPLICATE', num: '90915-YZZE1', price: 2, cost: 0.9, stock: 0 }
  ], reminders: [], expenses: [], services: [],
  jobs: [
    job(1, 1001, [{ k: 'part', ref: 'p1', d: 'A/T filter Camry', q: 1, p: 11, cost: 6.5 }]),
    job(2, 1002, [{ k: 'part', ref: 'p1', d: 'A/T filter Camry', q: 1, p: 12, cost: 7 }]),
    job(3, null, [{ k: 'part', ref: 'p1', d: 'A/T filter Camry', q: 1, p: 99, cost: 9 }], { stage: 'work' })
  ]
};
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-')), file = path.join(dir, 'backup.json'); fs.writeFileSync(file, JSON.stringify(data));
const kids = [];
const run = (args, env) => { const p = spawn(process.execPath, args, { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'inherit'] }); kids.push(p); return new Promise(r => p.stdout.once('data', () => r())); };
async function login(pw) {
  const ru = 'https://claude.ai/api/mcp/auth_callback';
  const reg = await (await fetch(B + '/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ redirect_uris: [ru], client_name: 'Claude', token_endpoint_auth_method: 'client_secret_post', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }) })).json();
  const ver = crypto.randomBytes(32).toString('base64url'), ch = crypto.createHash('sha256').update(ver).digest('base64url');
  const au = new URL(B + '/authorize'); Object.entries({ client_id: reg.client_id, redirect_uri: ru, response_type: 'code', code_challenge: ch, code_challenge_method: 'S256', state: 's', resource: B + '/mcp' }).forEach(([k, v]) => au.searchParams.set(k, v));
  const rq = ((await (await fetch(au)).text()).match(/name="req" value="([^"]+)"/) || [])[1];
  const g = await fetch(B + '/login', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ req: rq, password: pw }) });
  const code = new URL(g.headers.get('location')).searchParams.get('code');
  return (await (await fetch(B + '/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: ver, redirect_uri: ru, client_id: reg.client_id, client_secret: reg.client_secret }) })).json()).access_token;
}
const call = async (tok, name, args) => { const r = await fetch(B + '/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }); const j = await r.json(); return JSON.parse(j.result.content[0].text); };
(async () => {
  await run([path.join(__dirname, 'fakefs.js'), file, FSP], {});
  await run([path.join(__dirname, '..', 'server.js')], { FIRESTORE_ROOT: 'http://localhost:' + FSP + '/v1', OWNER_PASSWORD: PW1, READONLY_PASSWORD: PW2, TOKEN_SECRET: 'x'.repeat(40), PORT: SP, PUBLIC_URL: B, CACHE_SECONDS: '0' });
  const OW = await login(PW1), RD = await login(PW2); ok(OW && RD, 'owner and read-only signed in');

  const a = await call(OW, 'find_part', { query: '3533073010' });
  ok(a.count === 1 && a.parts[0].name === 'A/T filter Camry', 'number without the dash finds the A/T filter');
  const p = a.parts[0];
  ok(p.cost === 7.5 && p.margin === 4.5 && p.sell_price === 12 && p.stock === 0 && p.place === 'B2', 'owner: cost 7.5, sell 12, margin 4.5, stock 0, place B2');
  ok(p.supplier_costs.length === 2 && p.supplier_costs[0].supplier === 'Supplier B' && p.supplier_costs[0].cost === 8, 'supplier costs by name, newest first');
  ok(p.last_sold && p.last_sold.invoice_no === 1002 && p.last_sold.price === 12 && p.last_sold.cost_on_that_invoice === 7, 'last sold = newest invoice (open card ignored)');
  const g = await call(OW, 'find_part', { query: 'GSK-1' });
  ok(g.count === 1 && g.parts[0].cost === 'تكلفة ناقصة' && g.parts[0].margin === undefined && g.parts[0].last_sold === undefined, 'other code finds the gasket; no cost → «تكلفة ناقصة»; never sold');
  const c = await call(OW, 'find_part', { query: 'camry A/T' });
  ok(c.count === 2, 'several words: both Camry A/T parts');
  const f = await call(OW, 'find_part', { query: 'oil filter' });
  ok(f.count === 1 && f.parts[0].reorder_at === 10, 'DUPLICATE parts hidden');
  const n = await call(OW, 'find_part', { query: 'zzzz' });
  ok(n.count === 0 && n.note, 'no match → note');

  const r = await call(RD, 'find_part', { query: '35330-73010' });
  ok(r.count === 1 && r.parts[0].sell_price === 12 && r.parts[0].stock === 0, 'read-only gets price and stock');
  ok(!/cost|margin|supplier|تكلفة/.test(JSON.stringify(r)), 'read-only sees no cost, margin or supplier costs');
  const TL = async tok => { const x = await fetch(B + '/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) }); return (await x.json()).result.tools; };
  const tr = await TL(RD), to = await TL(OW);
  ok(tr.some(t => t.name === 'find_part') && !/cost|profit/i.test(JSON.stringify(tr)), 'read-only has find_part, descriptions without cost');
  ok(to.find(t => t.name === 'find_part').annotations.readOnlyHint === true, 'find_part is marked read-only');
})().catch(e => { console.error(e); fail++; }).finally(() => { kids.forEach(k => k.kill()); fs.rmSync(dir, { recursive: true, force: true }); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); });
