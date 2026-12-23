/* outside work, discount and all-in-one packages against the fake Firestore with a tiny made-up workshop (no real data):
   node test/package_test.js   — starts its own fake Firestore on port 9198; runs the app's released code */
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const PORT = 9198, FS = 'http://localhost:' + PORT, T0 = Date.now() - 30 * 864e5;
const car = (id, make, model, engine) => ({ id, cust: 'c1', make, model, year: '2020', plate: id.toUpperCase() + ' AA', km: 50000, vin: '', engine, t: T0 });
const job = (no, veh, items = [], x = {}) => ({ id: 'j' + no, no, cust: 'c1', veh, km: 50000, stage: 'work', items, disc: 0, t: T0, log: [], pays: [], ...x });
const oilJob = (no, veh) => job(no, veh, [{ k: 'labour', ref: 's1', d: 'Engine Oil Change – Sedan', q: 1, p: 2.5 }, { k: 'part', ref: 'p1', d: 'Toyota Oil Filter', q: 1, p: 1.7, cost: 1.4 }, { k: 'part', ref: 'p2', d: 'Toyota Motor Oil 5W-30', q: 4.5, u: 'L', p: 2.5, cost: 2 }], { stage: 'done', inv: { no: 400 + no, t: T0 } });
const seed = {
  ws: { name: 'Test', nextInv: 1500, nextJob: 1900, pay: ['Cash', 'Card'], currency: 'OMR' },
  sizes: ['Sedan', 'SUV'],
  customers: [{ id: 'c1', name: 'Test Customer', phone: '+96890000001', t: T0 }],
  vehicles: [car('v1', 'Toyota', 'Camry', '2.5L 4 cyl'), car('v2', 'Toyota', 'Avalon', '3.5L V6'), car('v3', 'Toyota', 'Camry', '')],
  services: [{ id: 's1', name: 'Engine Oil Change – Sedan', ar: 'تغيير زيت', cat: 'Oil', p: [2.5], tag: 'oil' }, { id: 's2', name: 'Car Wash', ar: 'غسيل', cat: 'Other', p: [2.5] },
    { id: 's3', name: 'Alignment', cat: 'Other', p: [6], out: { who: 'Tyre shop', mode: 'pay', amt: 4 } }, { id: 's4', name: 'Tinting', cat: 'Other', p: [9], out: { who: 'Tint shop', mode: 'pass', amt: 0 } }],
  parts: [{ id: 'p1', name: 'Toyota Oil Filter', num: '90915-YZZN2', cat: 'Oil filters', price: 1.7, cost: 1.4, stock: 10 }, { id: 'p2', name: 'Toyota Motor Oil 5W-30', cat: 'Engine oil', unit: 'L', price: 2.5, cost: 2, stock: 100 }],
  pkgs: [{ id: 'k1', name: 'Full Service Package', ar: 'باقة الخدمة الكاملة', on: true, addons: [{ id: 'a1', name: 'Wash', price: 2 }], offers: [],
    items: [{ id: 'i1', k: 'svc', ref: 's1', q: 1 }, { id: 'i2', k: 'part', ref: 'p1', q: 1 }, { id: 'i3', k: 'part', ref: 'p2', q: 5, incl: 4.5, extra: 2.5 }],
    tiers: [{ id: 't4', name: '4 cyl', cond: { origin: 'jp', cyl: 4 }, price: 19, q: {} }, { id: 't6', name: '6 cyl', cond: { origin: 'jp', cyl: 6 }, price: 23, q: {} }] },
    { id: 'k2', name: 'Kia Package', on: true, items: [{ id: 'i1', k: 'svc', ref: 's1', q: 1 }], tiers: [{ id: 't', cond: { make: 'Kia' }, price: 15 }] }],
  canned: [{ id: 'n1', name: 'Camry 2.5 oil service', items: [{ k: 'labour', ref: 's1', d: 'Engine Oil Change – Sedan', q: 1, u: '', p: 2.5 }, { k: 'part', ref: 'p2', d: 'Toyota Motor Oil 5W-30', q: 4.4, u: 'L', p: 2.5, cost: 2 }] }],
  jobs: [oilJob(1, 'v1'), oilJob(2, 'v1'), oilJob(3, 'v1'), ...[10, 11, 12, 13, 14, 15, 16].map(n => job(n, 'v1')), job(20, 'v2'), job(21, 'v3')],
  reminders: [], expenses: [], vendors: [], insp: [],
};
const file = path.join(os.tmpdir(), 'package_test_seed.json'); fs.writeFileSync(file, JSON.stringify(seed));
process.env.FIRESTORE_ROOT = FS + '/v1'; process.env.CACHE_SECONDS = '0';
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c && x) console.log(JSON.stringify(x, null, 1).slice(0, 1800)); };
const near = (a, b) => Math.abs(a - b) < 0.0005;
const fake = spawn(process.execPath, [path.join(__dirname, 'fakefs.js'), file, String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
const dump = async () => (await fetch(FS + '/__dump')).json();
(async () => {
  await new Promise(r => fake.stdout.once('data', r));
  const H = {}; require('../write').register({ registerTool: (n, d, h) => { H[n] = h; } });
  const D = require('../data');
  const call = async (n, a) => { const t = (await H[n](a)).content[0].text; try { return JSON.parse(t); } catch (e) { return { TEXT: t }; } };
  const yes = async (n, a) => { const p = await call(n, a); if (!p.confirm_token) return p; return { p, d: await call(n, { ...a, confirm_token: p.confirm_token }) }; };
  const jobNo = async no => (await dump()).jobs.find(j => j.no === no);
  try {
    /* ---- outside work ---- */
    const c0 = (await dump()).commits;
    let a = { job_no: 10, add: [{ item: 'wash', type: 'service', price: 1.5, outside: true }] }, r = await call('edit_job', a);
    let L = r.after && r.after.lines[0];
    ok(L && L.name === 'Car Wash' && L.price === 1.5 && L.outside && L.we_pay_each === 1.5 && L.line_profit === 0, 'existing Car Wash at 1.5, outside → preview: we pay 1.5, profit 0', r);
    ok((await dump()).commits === c0, 'preview wrote nothing');
    r = await yes('edit_job', a); let j = await jobNo(10), T = D.jobTotals(j);
    ok(r.d.done && j.items[0].ref === 's2' && j.items[0].outside === true && T.total === 1.5 && T.profit === 0, 'saved: customer pays 1.5, card profit 0, same service (no new one)', j);
    ok((await dump()).services.length === 4, 'services list unchanged');
    r = await yes('edit_job', { job_no: 10, change: [{ line: 1, price: 2.5 }] }); j = await jobNo(10);
    ok(D.jobTotals(j).total === 2.5 && D.jobTotals(j).profit === 0, 'price of a no-profit outside line changed → still no profit', j);
    r = await yes('edit_job', { job_no: 10, change: [{ line: 1, outside: true, cost: 2 }] }); j = await jobNo(10);
    ok(near(D.jobTotals(j).profit, 0.5), 'cost given: 2.5 − 2 = 0.5 profit', j);
    r = await yes('edit_job', { job_no: 10, change: [{ line: 1, outside: false }] }); j = await jobNo(10);
    ok(!j.items[0].outside && near(D.jobTotals(j).profit, 2.5), 'outside false → our own work again', j);
    r = await call('edit_job', { job_no: 10, add: [{ item: 'Car Wash', cost: 1 }] }); ok(r.done === false && /outside/.test(r.problem), 'cost without outside refused');
    r = await call('edit_job', { job_no: 10, add: [{ item: 'Toyota Oil Filter', outside: true }] }); ok(r.done === false && /stock part/.test(r.problem), 'stock part as outside refused');
    r = await call('edit_job', { job_no: 10, add: [{ item: 'Alignment' }] }); L = r.after.lines[1];
    ok(L.outside && L.done_by === 'Tyre shop' && L.we_pay_each === 4 && L.line_profit === 2, 'service set up as done by another shop: shown with what we pay', r);
    r = await yes('edit_job', { job_no: 11, add: [{ item: 'Alignment', outside: true }, { item: 'Tinting', outside: true }] }); j = await jobNo(11); T = D.jobTotals(j);
    ok(T.profit === 0 && j.items[0].out.who === 'Tyre shop' && !j.items[0].outside && j.items[1].out.mode === 'pass', 'the same with outside: no profit, cost not counted twice, still owed to that shop', j);
    r = await yes('close_and_pay', { jobs: [{ job_no: 10, method: 'Cash' }] }); ok(r.d.done, 'a card with an outside line closes and is paid', r);
    r = await yes('edit_job', { job_no: 10, change: [{ line: 1, outside: true }] }); j = await jobNo(10);
    ok(r.d.done && j.inv && j.stage === 'done' && D.jobTotals(j).profit === 0 && D.jobTotals(j).due === 0, 'closed and paid card: the wash marked outside afterwards → profit 0, still paid, same invoice', j);

    /* ---- discount ---- */
    r = await yes('edit_job', { job_no: 12, add: [{ item: 'Engine Oil Change – Sedan' }, { item: 'Toyota Oil Filter' }], discount: { amount: 0.2 } }); j = await jobNo(12);
    ok(near(D.jobTotals(j).total, 4), 'discount 0.200 → 4.000');
    r = await yes('edit_job', { job_no: 12, discount: { percent: 10, on: 'labour' } }); ok(near(D.jobTotals(await jobNo(12)).total, 3.95), '10% on labour only → 3.950');
    r = await yes('edit_job', { job_no: 12, discount: { remove: true } }); ok(near(D.jobTotals(await jobNo(12)).total, 4.2), 'discount removed → 4.200');
    r = await call('edit_job', { job_no: 12, discount: { amount: 9 } }); ok(r.done === false && /more than/.test(r.problem), 'discount bigger than the job refused');
    r = await call('edit_job', { job_no: 12, discount: { amount: 1, percent: 5 } }); ok(r.done === false && /not both/.test(r.problem), 'amount and percent together refused');

    /* ---- packages ---- */
    r = await call('edit_job', { job_no: 13, add: [{ item: '?', type: 'package' }] });
    ok(r.done === false && r.choices.map(c => c.name).join('|') === 'Full Service Package|Camry 2.5 oil service|Usual oil change' && r.choices[0].price === 19, 'unknown name → the packages that fit this Camry with prices (not the Kia one)', r);
    r = await yes('edit_job', { job_no: 13, add: [{ item: 'باقة الخدمة', type: 'package', addons: ['wash'] }] }); j = await jobNo(13); T = D.jobTotals(j);
    ok(r.d.done && j.items[0].k === 'pkg' && j.items[0].p === 19 && j.items.filter(i => i.inPkg).length === 3, 'package by Arabic name on a 4-cyl Camry → 19 with its 3 lines', r);
    ok(near(T.total, 19 + 0.5 * 2.5 + 2) && r.p.after.lines.some(l => /^Extra 0.5/.test(l.name)), 'extra oil over the included 4.5 L and the wash add-on are charged', r.p);
    r = await yes('edit_job', { job_no: 13, change: [{ line: 4, qty: 4.5 }] }); j = await jobNo(13);
    ok(near(D.jobTotals(j).total, 21) && !j.items.some(i => i.pkgx), 'oil in the package changed to 4.5 L → the extra line goes away', j);
    r = await call('edit_job', { job_no: 13, change: [{ line: 1, price: 10 }] }); ok(r.done === false && /fixed/.test(r.problem), 'package price cannot be changed (use a discount)');
    r = await call('edit_job', { job_no: 13, remove: [2] }); ok(r.done === false && /inside a package/.test(r.problem), 'one line inside a package cannot be taken off');
    r = await yes('edit_job', { job_no: 13, remove: [1], add: [{ item: 'Car Wash' }] }); j = await jobNo(13);
    ok(j.items.length === 1 && j.items[0].d === 'Car Wash', 'package taken off → all its lines go with it', j);
    r = await call('edit_job', { job_no: 20, add: [{ item: 'Full Service', type: 'package' }] }); ok(r.after && r.after.lines[0].price === 23, 'the same package on a V6 → 23', r);
    r = await call('edit_job', { job_no: 13, add: [{ item: 'Kia Package', type: 'package' }] }); ok(r.done === false && /does not fit/.test(r.problem) && r.choices.length === 3, 'package of another make refused, the fitting ones listed');
    r = await yes('edit_job', { job_no: 14, add: [{ item: 'Camry 2.5', type: 'package' }] }); j = await jobNo(14);
    ok(j.items.length === 2 && near(D.jobTotals(j).total, 13.5), 'canned job → its 2 lines, 13.500', j);
    r = await yes('edit_job', { job_no: 15, add: [{ item: 'usual oil change', type: 'package' }] }); j = await jobNo(15);
    ok(j.items.length === 3 && j.items.some(i => i.ref === 'p1') && j.items.some(i => i.ref === 'p2' && i.q === 4.5) && near(D.jobTotals(j).total, 15.45), '«Usual oil change» → labour + this car\'s filter + 4.5 L = 15.450', j);
    r = await call('edit_job', { job_no: 15, add: [{ item: 'usual oil change', type: 'package' }] }); ok(r.done === false && /already has/.test(r.problem), 'usual oil change twice refused');
    r = await call('edit_job', { job_no: 14, add: [{ item: 'Full Service', type: 'package', price: 5 }] }); ok(r.done === false && /own price/.test(r.problem), 'package with a price refused');
    const before = (await dump()).parts.find(p => p.id === 'p2').stock; await yes('edit_job', { job_no: 16, add: [{ item: 'Full Service', type: 'package' }] });
    r = await yes('close_and_pay', { jobs: [{ job_no: 16, method: 'Card' }] }); ok(r.d.done && near((await dump()).parts.find(p => p.id === 'p2').stock, before - 5), 'closing a package card takes its oil out of stock');

    /* ---- open_job with everything, and line numbers ---- */
    r = await yes('open_job', { plate: 'V2 AA', even_if_open: true, add: [{ item: 'Full Service', type: 'package' }, { item: 'Car Wash', price: 1.5, outside: true }], discount: { amount: 1 } });
    j = await jobNo(r.d.job_no_new); ok(r.d.done && near(D.jobTotals(j).total, 23 + 1.25 + 1.5 - 1), 'open_job: package + outside wash + discount in one go', r);
    await yes('edit_job', { job_no: 12, remove: [1], change: [{ line: 2, qty: 2 }] }); j = await jobNo(12);
    ok(j.items.length === 1 && j.items[0].ref === 'p1' && j.items[0].q === 2, 'remove line 1 and change line 2 together: both numbers as shown in get_job', j);
  } catch (e) { fail++; console.error(e); }
  console.log(`\n${pass} passed, ${fail} failed`); fake.kill(); process.exit(fail ? 1 : 0);
})();
