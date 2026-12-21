/* move_car and merge_cars against the fake Firestore with a tiny made-up workshop (no real data):
   node test/car_test.js   — starts its own fake Firestore on port 9199 */
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const PORT = 9199, FS = 'http://localhost:' + PORT;
const T0 = Date.UTC(2026, 10, 1);
const seed = {
  ws: { name: 'Test', nextInv: 500, nextJob: 900, pay: ['Cash', 'Card'] },
  customers: [{ id: 'cR', name: 'random 1', phone: '', t: T0 }, { id: 'cA', name: 'Ahmad Test', phone: '+96890000001', t: T0 }, { id: 'cB', name: 'Ahmad Other', phone: '+96890000002', t: T0 }, { id: 'cW', name: 'Walk-in', phone: '', t: T0 }],
  vehicles: [{ id: 'v1', cust: 'cR', make: 'BYD', model: 'Seal', year: '2025', plate: 'OM 66438Y', km: 1247, vin: '', engine: '', t: T0 },
             { id: 'v2', cust: 'cR', make: 'BYD', model: 'Seal', year: '2024', plate: '', km: 1247, vin: '', engine: 'EV', t: T0, ph: ['ph1'] },
             { id: 'v3', cust: 'cA', make: 'Toyota', model: 'Camry', year: '2020', plate: '1234 AB', km: 50000, vin: '', engine: '', t: T0 }],
  jobs: [{ id: 'j1', no: 801, cust: 'cR', veh: 'v1', km: 1247, stage: 'done', items: [{ k: 'labour', d: 'Check', q: 1, p: 5 }], disc: 0, t: T0, log: [], pays: [{ m: 'Cash', amt: 5, t: T0 }], inv: { no: 401, t: T0 } },
         { id: 'j2', no: 802, cust: 'cR', veh: 'v2', km: 1247, stage: 'done', items: [{ k: 'labour', d: 'Tyre', q: 1, p: 8 }], disc: 0, t: T0 + 864e5, log: [], pays: [], inv: { no: 402, t: T0 + 864e5 }, credit: T0 },
         { id: 'j3', no: 803, cust: 'cR', veh: 'v1', km: 1300, stage: 'new', items: [], disc: 0, t: T0 + 2 * 864e5, log: [], pays: [] }],
  reminders: [{ id: 'r1', veh: 'v1', cust: 'cR', kind: 'oil', due: T0 + 180 * 864e5, job: 'j1', sent: 0 }, { id: 'r2', veh: 'v2', cust: 'cR', kind: 'oil', due: T0 + 181 * 864e5, job: 'j2', sent: 0 }],
  parts: [], services: [], expenses: [], vendors: [],
};
const file = path.join(os.tmpdir(), 'car_test_seed.json'); fs.writeFileSync(file, JSON.stringify(seed));
process.env.FIRESTORE_ROOT = FS + '/v1';
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const fake = spawn(process.execPath, [path.join(__dirname, 'fakefs.js'), file, String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
const dump = async () => (await fetch(FS + '/__dump')).json();
(async () => {
  await new Promise(r => fake.stdout.once('data', r));
  const H = {}; require('../write').register({ registerTool: (n, d, h) => { H[n] = h; } });
  const call = async (n, a) => JSON.parse((await H[n](a)).content[0].text);
  const D = require('../data');
  try {
    let D0 = await dump(); const c0 = D0.commits;
    /* move_car: lookups */
    let r = await call('move_car', { from_customer: 'random 1', to_phone: '90000001' });
    ok(r.done === false && r.choices && r.choices.length === 2 && r.choices.every(x => x.car_id), 'two cars under «random 1» → list with car_id');
    r = await call('move_car', { plate: 'om66438y', to_customer: 'Ahmad' });
    ok(r.done === false && r.choices && r.choices.length === 2, 'name «Ahmad» matches two customers → list');
    r = await call('move_car', { plate: 'OM 66438Y', to_customer: 'Walk-in' });
    ok(r.done === false && /Walk-in/.test(r.problem), 'Walk-in refused');
    r = await call('move_car', { plate: 'OM 66438Y', to_customer: 'Nobody Here' });
    ok(r.done === false && /No customer/.test(r.problem), 'no new customer is made');
    /* move_car: preview, nothing written */
    const args = { plate: 'OM 66438Y', to_phone: '90000001' };
    const pv = await call('move_car', args); D.forget();
    ok(pv.preview && pv.confirm_token && pv.job_cards_moved.length === 2 && pv.reminders_moved === 1 && pv.to.customer === 'Ahmad Test', 'preview: 2 job cards + 1 reminder to Ahmad Test');
    ok((await dump()).commits === c0, 'preview wrote nothing');
    const bad = await call('move_car', { ...args, keep_old_visits: true, confirm_token: pv.confirm_token });
    ok(bad.done === false && /does not match/.test(bad.problem), 'token for other arguments refused');
    const dn = await call('move_car', { ...args, confirm_token: pv.confirm_token }); D.forget();
    const D1 = await dump();
    const v1 = D1.vehicles.find(v => v.id === 'v1'), j1 = D1.jobs.find(j => j.id === 'j1'), j3 = D1.jobs.find(j => j.id === 'j3');
    ok(dn.done && v1.cust === 'cA' && j1.cust === 'cA' && j3.cust === 'cA', 'written: car, invoiced job and open job now under Ahmad Test');
    ok(j1.inv.no === 401 && j1.pays.length === 1 && D1.ws.nextInv === 500 && D1.ws.nextJob === 900, 'invoice number, payment and counters unchanged');
    ok(D1.reminders.find(x => x.id === 'r1').cust === 'cA', 'reminder moved');
    ok(/· Claude$/.test(j1.log.slice(-1)[0][1]) && (D1.audit || []).some(x => /moved from random 1 to Ahmad Test/.test(x.d) && x.u === 'Claude'), 'history and audit signed Claude');
    ok(D1.vehicles.length === 3 && D1.customers.length === 4, 'nothing deleted');
    /* keep_old_visits = like the tablet */
    const k1 = await call('move_car', { car_id: 'v2', to_customer_id: 'cB', keep_old_visits: true });
    ok(k1.preview && k1.job_cards_moved.length === 0 && k1.job_cards_staying_with_old_customer.length === 1, 'keep_old_visits: invoiced visit stays with the old customer');
    /* merge_cars */
    r = await call('merge_cars', { customer: 'random 1' });
    ok(r.done === false && r.choices.length === 1 && r.choices[0].car_id === 'v2', 'merge_cars lists the customer\'s cars with car_id');
    r = await call('merge_cars', { car_id: 'v3', into_car_id: 'v1' });
    ok(r.done === false && /Different makes/.test(r.problem), 'different makes refused');
    const ma = { car_id: 'v2', into_car_id: 'v1' };
    const mp = await call('merge_cars', ma); D.forget();
    ok(mp.preview && mp.job_cards_moved.length === 1 && mp.job_cards_moved[0].invoice_no === 402 && mp.job_cards_moved[0].due === 8 && mp.customer_after === 'Ahmad Test', 'merge preview: invoice #402 (8 due) moves to the kept car / Ahmad Test');
    ok(mp.duplicate_reminders_removed === 1 && mp.details_filled_from_duplicate.includes('engine'), 'merge preview: one extra oil reminder dropped, engine filled');
    const D2a = await dump(); ok(D2a.vehicles.length === 3, 'merge preview wrote nothing');
    const md = await call('merge_cars', { ...ma, confirm_token: mp.confirm_token }); D.forget();
    const D2 = await dump(); const j2 = D2.jobs.find(j => j.id === 'j2');
    ok(md.done && !D2.vehicles.some(v => v.id === 'v2') && j2.veh === 'v1' && j2.cust === 'cA', 'merged: duplicate removed, its job now on the kept car');
    ok(j2.inv.no === 402 && j2.credit && D.jobDue(j2) === 8, 'the invoice and its debt are kept');
    const rs = D2.reminders.filter(x => x.veh === 'v1' && !x.sent); ok(rs.length === 1 && rs[0].id === 'r2', 'one oil reminder left (latest due)');
    const kv = D2.vehicles.find(v => v.id === 'v1'); ok(kv.engine === 'EV' && kv.ph.includes('ph1'), 'kept car got the engine and photo');
    ok(D2.customers.length === 4 && D2.jobs.length === 3, 'no customer or job deleted');
  } catch (e) { console.error(e); fail++; }
  finally { fake.kill(); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); }
})();
