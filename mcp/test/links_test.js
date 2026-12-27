/* part links (new number / another brand), drums and what is «to order», against the app's own code. Made-up data:
   node test/links_test.js */
const D = require('../data'), eng = require('../engine');
const now = Date.now(), P = (id, x) => ({ id, name: 'Filter ' + id, num: id, unit: 'pc', cat: 'Oil filters', price: 3, cost: 2, stock: 10, reorder: 0, ...x });
const data = {
  ws: { name: 'Test', nextInv: 10, nextJob: 10 }, sizes: ['Sedan'], customers: [], vehicles: [], services: [], reminders: [], expenses: [], vendors: [], pkgs: [], canned: [], insp: [],
  parts: [P('OLD-1', { stock: 0, reorder: 5, alts: ['NEW'], replacedBy: 'NEW' }), P('OLD-2', { stock: 1, reorder: 5, alts: ['NEW'], replacedBy: 'NEW' }), P('NEW', { stock: 20, reorder: 5, alts: ['OLD-1', 'OLD-2', 'BRAND'] }),
    P('BRAND', { stock: 2, reorder: 5, alts: ['NEW'] }), P('ALONE', { stock: 7 }),
    P('NEW-LOW', { stock: 3, reorder: 5 }), P('OLD-3', { stock: 0, reorder: 5, replacedBy: 'NEW-LOW' }),
    P('DRUM-LOW', { unit: 'L', cat: 'Engine oil', bulk: 1, drumL: 200, store: 2, stock: 60 }), P('DRUM-OK', { unit: 'L', cat: 'Engine oil', bulk: 1, drumL: 200, stock: 180 }), P('DRUM-MIN', { unit: 'L', cat: 'Engine oil', bulk: 1, drumL: 200, stock: 40, minL: 30 })],
  jobs: [{ id: 'j1', no: 1, stage: 'done', t: now, inv: { no: 1, t: now - 5 * 864e5 }, pays: [], log: [], items: [{ k: 'part', ref: 'DRUM-LOW', d: 'x', q: 300, p: 1 }, { k: 'part', ref: 'DRUM-OK', d: 'y', q: 30, p: 1 }] }],
};
data.idx = { parts: new Map(data.parts.map(p => [p.id, p])), vendors: new Map() };
D.db = async () => data;
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c && x) console.log(JSON.stringify(x, null, 1)); };
(async () => {
  const H = {}, desc = {}; require('../tools').register({ registerTool: (n, d, h) => { H[n] = h; desc[n] = d; } }, { owner: false });
  const call = async (n, a) => JSON.parse((await H[n](a)).content[0].text), find = async q => (await call('find_part', { query: q, limit: 15 })).parts[0];
  let r = await find('old-1');
  ok(r.stock === 0 && r.replaced_by.number === 'NEW' && r.replaced_by.stock === 20 && !r.other_brands && !r.replaces, 'old number → the new one with its stock, not shown as another brand', r);
  r = (await call('find_part', { query: 'NEW', limit: 15 })).parts.find(p => p.number === 'NEW');
  ok(r.replaces.map(x => x.number + ':' + x.stock).join() === 'OLD-1:0,OLD-2:1' && r.other_brands.length === 1 && r.other_brands[0].number === 'BRAND' && !r.replaced_by, 'new number → its 2 old numbers, and the other brand apart', r);
  r = await find('alone'); ok(r.stock === 7 && !r.replaced_by && !r.replaces && !r.other_brands, 'a part with no links and plenty in stock is found, no link fields', r);
  r = await find('drum-low'); ok(r.stock === 60 && r.full_drums_in_store === 2 && r.days_left === 6, 'drum: litres, full drums in the store, days left', r);
  const L = await call('low_stock', {}), names = L.low.map(p => p.number).sort().join();
  ok(L.replaced_not_ordered.map(p => p.number).sort().join() === 'OLD-1,OLD-2,OLD-3' && !/OLD/.test(names), 'replaced numbers are not in «low», they are listed apart', L);
  ok(L.low.find(p => p.number === 'NEW-LOW').replaces[0].number === 'OLD-3', 'the new number is still ordered when it is low');
  const { idx, ...copy } = data;
  const e = await eng.run(copy, E => E.lowParts().map(p => p.num).sort().join()); e.close();
  ok(e.result === names, 'same list as the app\'s own «To order» (' + e.version + '): ' + names, { app: e.result, names });
  ok(!/cost|profit/i.test(JSON.stringify([L, r, desc.find_part.description])), 'read-only sign-in still sees no cost');
})().catch(e => { console.error(e); fail++; }).finally(() => { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); });
