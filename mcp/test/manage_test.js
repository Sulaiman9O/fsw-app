/* reading everything + changing parts, stock, purchases, expenses, suppliers, customers, cars, services — made-up data, the app's released code:
   node test/manage_test.js   (starts its own fake Firestore on port 9197) */
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const PORT = 9197, FS = 'http://localhost:' + PORT, T0 = Date.now() - 30 * 864e5, day = t => new Date(t + 4 * 3600e3).toISOString().slice(0, 10);
const P = (id, x) => ({ id, name: 'Part ' + id, num: 'N-' + id, unit: 'pc', cat: 'Oil filters', price: 3, cost: 2, stock: 10, reorder: 0, t: T0, ...x });
const seed = {
  ws: { name: 'Test', nextInv: 1500, nextJob: 1900, nextPo: 8, pay: ['Cash', 'Card'], currency: 'OMR', ownerPin: 'SECRETVALUE' }, sizes: ['Sedan', 'SUV'], units: ['pc', 'L', 'set'], pcats: ['Oil filters', 'Engine oil', 'Gaskets'], ecats: ['Rent', 'Tools', 'Other'], syncToken: 'SECRETVALUE',
  customers: [{ id: 'c1', name: 'Test Customer', phone: '+96890000001', t: T0 }, { id: 'c2', name: 'Other', phone: '+96890000002', t: T0 }],
  vehicles: [{ id: 'v1', cust: 'c1', make: 'Toyota', model: 'Camry', year: '2020', plate: '1 AA', km: 5000, vin: '', engine: '', t: T0 }],
  services: [{ id: 's1', name: 'Oil change', ar: 'تغيير زيت', cat: 'Oil', p: [2.5, 3], tag: 'oil' }, { id: 's2', name: 'Wash', cat: 'Other', p: [2] }], scats: [{ id: 'g1', name: 'Oil', ic: 'o' }, { id: 'g2', name: 'Other', ic: 'x' }], mlists: [],
  vendors: [{ id: 'd1', name: 'General Auto', phone: '1', t: T0 }, { id: 'd2', name: 'Sinaw', t: T0 }],
  parts: [P('OLD', { stock: 1, reorder: 5 }), P('NEW'), P('BRAND'), P('CNT', { stock: 7, cost: 0 }), P('AVG', { stock: 5, cost: 8, price: 9, reorder: 2 }), P('TWO'), P('DRUM', { cat: 'Engine oil', unit: 'L', bulk: 1, drumL: 200, store: 1, stock: 60, cost: 1 })],
  pos: [{ id: 'o1', no: 7, vendor: 'd1', status: 'open', t: Date.now() - 864e5, by: 'x', items: [{ part: 'AVG', q: 10, cost: 8.5 }, { part: 'TWO', q: 4, cost: 2 }] }],
  expenses: [{ id: 'e1', cat: 'Rent', amt: 100, t: Date.now() - 3600e3, pays: [], vend: 'd2', vname: 'Sinaw', note: 'x' }, { id: 'e2', cat: 'Tools', amt: 5, t: T0, cash: true }],
  users: [{ id: 'u1', name: 'Boss', role: 'owner', pin: 'SECRETVALUE' }], moves: [{ _k: 'm1', t: T0, part: 'CNT', q: 7, why: 'Received', bal: 7 }], counts: [], audit: [{ _k: 'a1', t: T0, u: 'Boss', a: 'price', d: 'Part X: 1 → 2' }],
  closes: [{ _k: 'l1', date: day(T0), t: T0, by: 'Boss', expected: 10, counted: 9, diff: -1 }], brandImg: [], photos: [{ id: 'ph1', img: 'data:image/png;base64,AAAA' }],
  jobs: [{ id: 'j1', no: 1, cust: 'c1', veh: 'v1', km: 5000, stage: 'work', items: [], disc: 0, t: T0, log: [], pays: [] }], reminders: [], pkgs: [], canned: [], insp: [],
};
const file = path.join(os.tmpdir(), 'manage_test_seed.json'); fs.writeFileSync(file, JSON.stringify(seed));
process.env.FIRESTORE_ROOT = FS + '/v1'; process.env.CACHE_SECONDS = '0';
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c && x) console.log(JSON.stringify(x, null, 1).slice(0, 2500)); };
const near = (a, b) => Math.abs(a - b) < 0.0006;
const fake = spawn(process.execPath, [path.join(__dirname, 'fakefs.js'), file, String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
const dump = async () => (await fetch(FS + '/__dump')).json();
const poke = (k, v) => fetch(FS + '/__poke', { method: 'POST', body: JSON.stringify({ k, v }) });
(async () => {
  await new Promise(r => fake.stdout.once('data', r));
  const { z } = require('zod'), H = {}, S = {}, reg = o => ({ registerTool: (n, d, h) => { o[n] = h; S[n] = z.object(d.inputSchema); } });
  const T = require('../tools'); T.register(reg(H), { owner: true }); require('../write').register(reg(H));
  const R = {}; T.register(reg(R), { owner: false });
  const call = async (n, a) => { const t = (await H[n](S[n].parse(a))).content[0].text; try { return JSON.parse(t); } catch (e) { return { TEXT: t }; } };
  const yes = async (n, a) => { const p = await call(n, a); if (!p.confirm_token) return { p, d: p }; return { p, d: await call(n, { ...a, confirm_token: p.confirm_token }) }; };
  const part = async id => (await dump()).parts.find(p => p.id === id);
  try {
    ok(!['supplier_orders', 'suppliers', 'list_expenses', 'part_history', 'activity_log', 'shopflo_records'].some(n => R[n]), 'read-only sign-in gets none of the new tools');
    /* ---- stock count ---- */
    let r = await call('edit_part', { part: 'n cnt', counted: 4 });
    ok(r.preview && r.count.system_said === 7 && r.stock[0].change === -3 && r.stock_after === 4 && (await part('CNT')).stock === 7 && !(await dump()).commits, 'count: the preview shows 7 → 4 and writes nothing', r);
    await poke('parts\u0001CNT', { ...seed.parts[3], stock: 6 });   /* a tablet sold one meanwhile */
    let d = await call('edit_part', { part: 'n cnt', counted: 4, confirm_token: r.confirm_token });
    ok(d.preview && d.CHANGED && d.count.system_said === 6 && (await part('CNT')).stock === 6, 'stock moved on a tablet after the preview → nothing written, new preview', d);
    d = await call('edit_part', { part: 'n cnt', counted: 4, confirm_token: d.confirm_token }); let db = await dump();
    ok(d.done && (await part('CNT')).stock === 4 && db.counts.length === 1 && db.counts[0].sys === 6 && db.counts[0].counted === 4 && db.counts[0].adj && db.moves.some(m => m.part === 'CNT' && m.q === -2 && m.bal === 4), 'count saved: stock 4, count kept, history line', db.counts);
    r = await yes('edit_part', { part: 'N-CNT', counted: 4 }); ok(r.d.done && (await part('CNT')).stock === 4 && (await dump()).counts.length === 2, 'count that matches: kept, stock not moved', r.d);
    r = await call('part_history', { part: 'N-CNT' }); ok(r.history[0].change === -2 && r.history.length === 2 && r.counts.length === 2, 'part_history: moves and counts', r);
    /* ---- links, prices ---- */
    r = await yes('edit_part', { part: 'N-OLD', replaced_by: 'N-NEW', other_brands: ['N-BRAND'] }); let o = await part('OLD'), n = await part('NEW'), b = await part('BRAND');
    ok(r.d.done && o.replacedBy === 'NEW' && n.alts.includes('OLD') && n.reorder === 5 && b.alts.includes('OLD') && !b.replacedBy, 'new number linked, reorder level moved, other brand linked both ways', r.p);
    ok(JSON.stringify(r.p.changed).includes('Part NEW · N-NEW') && !/"(OLD|NEW|BRAND)"/.test(JSON.stringify(r.p.changed)), 'preview says names, not ids', r.p.changed);
    ok((await call('find_part', { query: 'N-OLD' })).parts[0].replaced_by.number === 'N-NEW', 'find_part shows it');
    r = await yes('edit_part', { part: 'N-NEW', replaces: ['N-CNT'] }); ok(r.d.done && (await part('CNT')).replacedBy === 'NEW' && (await part('OLD')).replacedBy === 'NEW', 'linked from the new part\'s side, the first link stays', r.d);
    r = await yes('edit_part', { part: 'N-OLD', unlink: ['N-NEW'] }); o = await part('OLD'); ok(r.d.done && !o.replacedBy && !(await part('NEW')).alts.includes('OLD') && o.alts.includes('BRAND'), 'unlinked, the other link stays', r.d);
    r = await yes('edit_part', { part: 'N-TWO', sell_price: 4.5, cost: 2.2, reorder_at: 3, place: 'B2', supplier_price: { supplier: 'Sinaw', cost: 2.1 } }); o = await part('TWO');
    ok(r.d.done && o.price === 4.5 && o.cost === 2.2 && o.reorder === 3 && o.loc === 'B2' && o.vprices.d2.cost === 2.1 && o.cat === 'Oil filters' && o.stock === 10 && !r.p.stock.length, 'prices, level, place, supplier price; category and stock stay', r.p);
    ok(r.p.changed.some(c => c.price && c.price.before === 3 && c.price.after === 4.5) && r.p.activity_log.length >= 2, 'preview: before and after + log lines', r.p);
    ok((await dump()).pos[0].items[1].cost === 2.2, 'like the app: the same old cost in an open order follows');
    r = await call('edit_part', { part: 'part', counted: 1 }); ok(r.problem && r.choices.length === 7, 'unclear part → choices', r);
    r = await call('edit_part', { part: 'N-TWO', category: 'Nope' }); ok(r.done === false && /Gaskets/.test(r.problem), 'wrong category → the list', r);
    r = await call('edit_part', { part: 'N-TWO', number: 'N-NEW' }); ok(r.done === false, 'a number another part has → refused by the app', r);
    r = await yes('edit_part', { part: 'N-DRUM', new_drum_fitted: true }); o = await part('DRUM'); ok(r.d.done && o.stock === 200 && o.store === 0, 'new drum: 200 L, store 0', r.d);
    r = await yes('add_part', { name: 'Gasket Z', number: 'Z-1', category: 'Gaskets', sell_price: 6, cost: 4 }); o = (await dump()).parts.find(p => p.num === 'Z-1'); ok(r.d.done && o && o.stock === 0 && o.price === 6 && r.p.added[0].new === 'part', 'new part with stock 0', r);
    r = await call('add_part', { name: 'Gasket Z2', number: 'z1', category: 'Gaskets' }); ok(/already/.test(r.problem), 'same number again → refused', r);
    /* ---- purchases ---- */
    r = await call('record_purchase', { supplier: 'general', items: [{ part: 'N-AVG', qty: 10, cost_each: 8.5 }], received: true }); ok(r.warnings.some(w => /#7/.test(w)) && !r.order_no, 'warns: an order with this part is still waiting', r);
    r = await yes('edit_order', { order_no: 7, receive: [{ part: 'N-AVG' }] }); o = await part('AVG'); let po = (await dump()).pos.find(x => x.no === 7);
    ok(r.d.done && o.stock === 15 && near(o.cost, 8.333) && po.status === 'partial' && po.items[0].rec === 10 && !po.items[1].rec && (await part('TWO')).stock === 10, 'part of the order received: 15 in stock, average cost 8.333, the rest waits', r.d);
    r = await yes('edit_order', { order_no: 7, change: [{ part: 'N-TWO', qty: 6, cost_each: 2.5 }], receive_all: true }); ok(r.d.done && (await part('TWO')).stock === 16 && (await dump()).pos.find(x => x.no === 7).status === 'received', 'quantity changed and the rest received', r.d);
    r = await call('edit_order', { order_no: 7, receive_all: true }); ok(/already received/.test(r.problem), 'cannot receive twice', r);
    const buy = { supplier: 'Sinaw', items: [{ part: 'Z-1', qty: 3, cost_each: 5 }, { part: 'N-DRUM', qty: 2, cost_each: 300 }], received: true };
    r = await yes('record_purchase', buy); db = await dump(); po = db.pos.find(x => x.no === 8); o = db.parts.find(p => p.num === 'Z-1'); const dr = db.parts.find(p => p.id === 'DRUM');
    ok(r.d.done && r.p.order_no_new === 8 && r.p.total_cost === 615 && po.status === 'received' && db.ws.nextPo === 9 && o.stock === 3 && o.cost === 5 && dr.store === 2 && dr.stock === 200, 'purchase: order #8 received, stock 3, drums to the store', r.p);
    r = await call('record_purchase', buy); ok(r.warnings.some(w => /same purchase/.test(w)), 'the same purchase again → warned', r);
    r = await yes('record_purchase', { supplier: 'Sinaw', items: [{ part: 'Z-1', qty: 1 }], received: false }); ok(r.d.done && r.d.stock.length === 0 && (await dump()).parts.find(p => p.num === 'Z-1').stock === 3, 'only an order → stock stays', r.d);
    r = await call('record_purchase', { supplier: 'Nobody', items: [{ part: 'Z-1', qty: 1 }], received: true }); ok(/save_supplier/.test(r.problem), 'unknown supplier → refused', r);
    r = await call('supplier_orders', { status: 'not_received' }); ok(r.count === 1 && r.orders[0].supplier === 'Sinaw', 'supplier_orders: what is waiting', r);
    /* ---- expenses, suppliers ---- */
    r = await yes('save_expense', { category: 'Tools', amount: 12.5, supplier: 'Sinaw', note: 'Jack', paid_by: 'transfer' }); let e = (await dump()).expenses.find(x => x.amt === 12.5); ok(r.d.done && e.vend === 'd2' && e.pays[0].m === 'Transfer' && e.pays[0].amt === 12.5 && !e.cash, 'expense paid by transfer', r);
    r = await call('list_expenses', { unpaid_only: true }); ok(r.count === 1 && r.still_owed === 100, 'what is owed', r);
    r = await yes('save_expense', { expense_id: 'e1', pay: { amount: 40, method: 'cash' } }); e = (await dump()).expenses.find(x => x.id === 'e1'); ok(r.d.done && r.p.still_owed === 60 && e.pays.length === 1 && e.pays[0].amt === 40 && e.amt === 100, 'part of a debt paid', r);
    r = await call('save_expense', { expense_id: 'e1', pay: { amount: 70, method: 'cash' } }); ok(/owed/.test(r.problem), 'more than owed → refused', r);
    r = await call('save_expense', { category: 'Nope', amount: 1, paid_by: 'cash' }); ok(/Rent/.test(r.problem), 'wrong category → the list', r);
    r = await call('save_expense', { category: 'Tools', amount: 12.5, paid_by: 'cash' }); ok(r.warnings && r.warnings.length === 1, 'same expense again → warned', r);
    r = await yes('save_supplier', { supplier: 'New Shop', new: true, phone: '99', sells: 'oil' }); ok(r.d.done && (await dump()).vendors.some(v => v.name === 'New Shop' && v.what === 'oil'), 'supplier added', r.d);
    r = await yes('save_supplier', { supplier: 'New Shop', phone: '98' }); ok(r.d.done && (await dump()).vendors.find(v => v.name === 'New Shop').what === 'oil', 'supplier changed, the rest stays', r.d);
    ok((await call('suppliers', { query: 'sinaw' })).suppliers[0].owed === 60, 'supplier with what we owe');
    /* ---- customer, car, service ---- */
    r = await yes('edit_customer', { phone: '90000001', new_name: 'New Name', new_phone: '90000002' }); ok(r.d.done && r.p.warnings && (await dump()).customers.find(c => c.id === 'c1').name === 'New Name', 'customer renamed, same phone warned', r);
    r = await yes('edit_car', { plate: '1aa', engine: '2.5L 4 cyl', km: 6000 }); db = await dump(); ok(r.d.done && db.vehicles[0].engine === '2.5L 4 cyl' && db.vehicles[0].make === 'Toyota' && db.jobs[0].km === 6000, 'engine and km, open job follows', r.p);
    r = await yes('edit_service', { service: 'oil change', prices: { SUV: 4 } }); ok(r.d.done && (await dump()).services.find(s => s.id === 's1').p.join() === '2.5,4' && (await dump()).services.find(s => s.id === 's1').cat === 'Oil', 'price of one size', r);
    r = await yes('edit_service', { service: 'wash', price: 2.5 }); ok(r.d.done && (await dump()).services.find(s => s.id === 's2').p.every(x => x === 2.5), 'one price for all', r);
    /* ---- reading the rest ---- */
    const all = {}; for (const l of S.shopflo_records.shape.list.options) all[l] = await call('shopflo_records', { list: l });
    ok(Object.values(all).every(x => x.records || x.settings) && all.users.records[0].name === 'Boss' && all.daily_closes.records[0].diff === -1 && all.parts.stock_value.at_cost > 0, 'every list opens', all.users);
    ok(!/SECRETVALUE|data:image/.test(JSON.stringify(all)), 'no PIN, token or picture in any of them');
    r = await call('activity_log', { type: 'price' }); ok(r.count >= 3 && r.log.some(x => x.who === 'Claude') && r.log.some(x => x.who === 'Boss'), 'activity log', r);
    ok((await dump()).users[0].pin === 'SECRETVALUE' && (await dump()).photos.length === 1, 'users and pictures untouched');
  } catch (e) { console.error(e); fail++; }
  fake.kill(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
