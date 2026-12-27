/* Profit per card — end to end against the fake Firestore, made-up data (no real customers).
   node test/profit_test.js   (starts its own fake Firestore + server, then stops them) */
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const FSP = 9131, SP = 8791, B = 'http://localhost:' + SP, PW1 = 'owner-pass-123', PW2 = 'reader-pass-123';
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const T0 = Date.UTC(2026, 11, 13, 6, 0) - 0;   /* 10:00 Oman on 13 Dec */
const job = (no, inv, items, x = {}) => ({ id: 'j' + no, no, stage: 'done', t: T0 - 3600e3, veh: 'v1', cust: 'c1', items, inv: inv && { no: inv, t: T0 + no * 60e3 }, pays: [], ...x });
const data = {
  ws: { name: 'Test', currency: 'OMR', nextInv: 2000, nextJob: 3000 },
  customers: [{ id: 'c1', name: 'Test customer', phone: '90000000' }], vehicles: [{ id: 'v1', cust: 'c1', make: 'Toyota', model: 'Camry', plate: '1 A' }],
  /* today's cost of the filter is 9 — the invoices were made when it was 4: profit must use 4 */
  parts: [{ id: 'p1', name: 'Oil filter', price: 5, cost: 9, stock: 10 }], reminders: [], expenses: [], services: [],
  jobs: [
    job(1, 1001, [{ k: 'part', ref: 'p1', d: 'Oil filter', q: 2, p: 5, cost: 4 }, { k: 'svc', d: 'Labour', q: 1, p: 10 }]),                       /* 10+10 −8 = 12 */
    job(2, 1002, [{ k: 'part', d: 'Oil 5W-30', q: 4.5, p: 2.6, cost: 1.75 }, { k: 'svc', d: 'Oil change', q: 1, p: 2 }], { disc: 0.7 }),         /* 11.7+2−7.875−0.7 = 5.125 */
    job(3, 1003, [{ k: 'part', d: 'Brake pads', q: 1, p: 18, cost: 0 }, { k: 'svc', d: 'Brakes', q: 1, p: 6 }]),                                  /* missing cost */
    job(4, 1004, [{ k: 'part', d: 'Own battery', q: 1, p: 0, custPart: 1 }, { k: 'svc', d: 'Fit', q: 1, p: 3 }, { k: 'svc', d: 'Lathe (outside)', q: 1, p: 8, outside: 1, cost: 5 }]),   /* 3+8−5 = 6 */
    job(5, 1005, [{ k: 'part', d: 'Gear oil', q: 4, p: 3.2, cost: 2.1 }, { k: 'svc', d: 'Gear service', q: 1, p: 10 }], { discPct: 10, discOn: 'labour' }),   /* 12.8+10−8.4−1 = 13.4 */
    job(6, 1006, [{ k: 'svc', d: 'AC by partner', q: 1, p: 20, out: { who: 'AC shop', mode: 'pass' } }, { k: 'svc', d: 'Check', q: 1, p: 2 }]),   /* 2 */
    job(7, 1007, [{ k: 'svc', d: 'Tyres by partner', q: 1, p: 12, out: { who: 'Tyre shop', mode: 'fixed', amt: 9 } }]),                          /* 3 */
    job(8, null, [{ k: 'part', ref: 'p1', d: 'Oil filter', q: 1, p: 5, cost: 9 }], { stage: 'work' }),                                            /* not invoiced */
    job(9, 999, [{ k: 'svc', d: 'Yesterday', q: 1, p: 50 }], { inv: { no: 999, t: T0 - 864e5 } })                                                  /* another day */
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
const near = (a, b) => typeof a === 'number' && Math.abs(a - b) < 0.0005;
(async () => {
  await run([path.join(__dirname, 'fakefs.js'), file, FSP], {});
  await run([path.join(__dirname, '..', 'server.js')], { FIRESTORE_ROOT: 'http://localhost:' + FSP + '/v1', OWNER_PASSWORD: PW1, READONLY_PASSWORD: PW2, TOKEN_SECRET: 'x'.repeat(40), PORT: SP, PUBLIC_URL: B, CACHE_SECONDS: '0' });
  const OW = await login(PW1), RD = await login(PW2); ok(OW && RD, 'owner and read-only signed in');
  const day = { from: '2026-12-13' };

  /* get_job — owner */
  const g1 = await call(OW, 'get_job', { invoice_no: 1001 });
  ok(g1.lines[0].unit_cost === 4 && near(g1.lines[0].line_profit, 2), 'filter line: unit cost 4 (saved on the invoice, not today\'s 9), line profit 2');
  ok(g1.lines[1].unit_cost === undefined && g1.lines[1].line_profit === undefined, 'own labour line: no cost fields');
  ok(near(g1.profit.parts_cost, 8) && near(g1.profit.parts_profit, 2) && near(g1.profit.labour, 10) && g1.profit.discount === 0 && near(g1.profit.net_profit, 12), '#1001 summary: parts cost 8, parts profit 2, labour 10, discount 0, net 12');
  const g2 = await call(OW, 'get_job', { invoice_no: 1002 });
  ok(near(g2.profit.net_profit, 5.125) && near(g2.profit.discount, 0.7), '#1002 net = 2 + (11.7 − 7.875) − 0.7 = 5.125');
  const g3 = await call(OW, 'get_job', { invoice_no: 1003 });
  ok(g3.lines[0].unit_cost === 'تكلفة ناقصة' && g3.lines[0].line_profit === 'تكلفة ناقصة', 'part with no cost → «تكلفة ناقصة», not 0');
  ok(/تكلفة ناقصة/.test(g3.profit.cost_missing) && g3.profit.note, '#1003 card warns cost is missing: ' + g3.profit.cost_missing);
  const g4 = await call(OW, 'get_job', { invoice_no: 1004 });
  ok(g4.lines[0].unit_cost === undefined && g4.lines[2].unit_cost === 5 && near(g4.profit.outside_work_cost, 5) && near(g4.profit.net_profit, 6), '#1004 customer part has no cost; outside work cost 5 shown; net 6');
  const g5 = await call(OW, 'get_job', { invoice_no: 1005 });
  ok(near(g5.profit.discount, 1) && near(g5.profit.net_profit, 13.4), '#1005 10% off labour only: discount 1, net 13.4');
  const g6 = await call(OW, 'get_job', { invoice_no: 1006 });
  ok(near(g6.profit.passed_to_others, 20) && near(g6.profit.net_profit, 2) && near(g6.lines[0].line_profit, 0), '#1006 money collected for a partner is not profit: net 2');
  const g7 = await call(OW, 'get_job', { invoice_no: 1007 });
  ok(near(g7.lines[0].line_cost, 9) && near(g7.profit.net_profit, 3), '#1007 partner paid 9 of 12: net 3');
  const g8 = await call(OW, 'get_job', { job_no: 8 });
  ok(g8.profit && g8.profit.counted && g8.lines[0].unit_cost === 9, 'open card: profit shown with «not invoiced yet»');
  for (const g of [g1, g2, g4, g5]) { const P = g.profit; ok(near(P.labour + P.parts_sold - P.parts_cost - P.discount - (P.outside_work_cost || 0), P.net_profit), '#' + g.invoice_no + ' net = labour + (parts sold − parts cost) − discount' + (P.outside_work_cost ? ' − outside work' : '')); }

  /* list_invoices + sales_summary — owner */
  const L = await call(OW, 'list_invoices', day), S = await call(OW, 'sales_summary', day);
  ok(L.count === 7 && L.invoices.every(i => typeof i.net_profit === 'number' && typeof i.parts_cost === 'number'), 'list_invoices: 7 invoices, each with parts cost and net profit');
  const sumP = Math.round(L.invoices.reduce((s, i) => s + i.net_profit, 0) * 1000) / 1000;
  ok(near(sumP, S.profit) && near(L.net_profit, S.profit), 'sum of invoice profits ' + sumP + ' = sales_summary profit ' + S.profit);
  ok(L.invoices.find(i => i.invoice_no === 1003).cost_missing && JSON.stringify(S.invoices_missing_cost) === '[1003]', 'missing cost flagged on #1003 in list and summary');

  /* read-only: no cost, no profit anywhere */
  const rg = await call(RD, 'get_job', { invoice_no: 1001 }), rl = await call(RD, 'list_invoices', day), rs = await call(RD, 'sales_summary', day);
  const txt = JSON.stringify([rg, rl, rs]);
  ok(!/cost|profit|تكلفة/.test(txt), 'read-only sees no cost/profit in get_job, list_invoices, sales_summary');
  ok(rs.sales === S.sales && rl.count === 7, 'read-only still gets sales and the invoice list');
  const TL = async tok => { const r = await fetch(B + '/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) }); return JSON.stringify((await r.json()).result.tools); };
  ok(!/profit|cost/i.test(await TL(RD)), 'read-only tool descriptions don\'t mention cost/profit');
})().catch(e => { console.error(e); fail++; }).finally(() => { kids.forEach(k => k.kill()); fs.rmSync(dir, { recursive: true, force: true }); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); });
