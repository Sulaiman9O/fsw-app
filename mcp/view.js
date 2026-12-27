/* Records made readable: ids become names, times become Oman dates, and nothing secret or heavy comes out
   (PINs, passwords, keys, pictures). Used by records.js to read and by write.js to show exactly what a change will write. */
const D = require('./data');
const SECRET = /^(pin|pins|pw|hash|salt)$|pin$|passw|passcode|token|secret|api_?key|private/i, HEAVY = /^(img|logo|stamp|sig|brandImg)$/i;
const TIME = /^(t|rt|adj|due|sent|at|drumAt|made|resetAt|mainAt)$/, REF = { cust: 'customers', veh: 'vehicles', part: 'parts', vendor: 'vendors', vend: 'vendors', replacedBy: 'parts' };
const NOISE = new Set(['_k', 'sd', 'altK']);
const nameOf = (list, x) => !x ? null : list === 'vehicles' ? [x.make, x.model, x.year, x.plate].filter(Boolean).join(' ') : list === 'parts' ? x.name + (x.num ? ' · ' + x.num : '') : x.name || null;
function refs(d, more) {   /* id → name, also for records that are only being added now */
  const maps = {}; for (const l of new Set(Object.values(REF))) maps[l] = new Map((d[l] || []).map(x => [x.id, x]));
  (more || []).forEach(([l, x]) => { if (maps[l]) maps[l].set(x.id, x); });
  return (list, id) => nameOf(list, maps[list].get(id)) || (id ? '(deleted)' : '');
}
/* ids: keep the record's own id (reading) or not (a preview: ids of new records are random) */
function clean(v, ref, { ids = true, key = '', depth = 0 } = {}) {
  if (typeof v === 'string') return /^data:/.test(v) ? undefined : v.length > 600 ? v.slice(0, 600) + '…' : v;
  if (typeof v === 'number') return TIME.test(key) && v > 1e12 ? D.omanTime(v) : v;
  if (!v || typeof v !== 'object') return v;
  if (depth > 6) return '…';
  if (Array.isArray(v)) { if (key === 'alts') return v.map(i => ref('parts', i)); return v.map(x => clean(x, ref, { ids, depth: depth + 1 })).filter(x => x !== undefined); }
  const o = {};
  for (const [k, x] of Object.entries(v)) {
    if (SECRET.test(k) || HEAVY.test(k) || NOISE.has(k) || (k === 'id' && !ids) || x === undefined || x === null || x === '') continue;
    if (k === 'vprices' && x && typeof x === 'object') { o.supplier_prices = Object.entries(x).map(([i, p]) => ({ supplier: ref('vendors', i), cost: p.cost, at: D.omanDate(p.t) })); continue; }
    if (REF[k] && typeof x === 'string') { o[k] = ref(REF[k], x); continue; }
    const c = clean(x, ref, { ids, key: k, depth: depth + 1 }); if (c !== undefined) o[k] = c;
  }
  return o;
}

/* a preview of any change: field by field, before → after. Times are shown as dates only, so a preview stays valid while he reads it. */
const LABEL = { parts: 'part', vendors: 'supplier', pos: 'supplier order', expenses: 'expense', customers: 'customer', vehicles: 'car', services: 'service', counts: 'stock count', jobs: 'job card' };
const day = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(v) ? v.slice(0, 10) : v && typeof v === 'object' ? (Array.isArray(v) ? v.map(day) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, day(x)]))) : v;
function diff(data, ops) {
  const recs = ops.filter(o => o.coll === 'rec').map(o => { const [list] = o.k.split('\u0001'); return { list, was: o.was == null ? null : JSON.parse(o.was), v: o.v == null ? null : JSON.parse(o.v) }; });
  const ref = refs(data, recs.filter(r => r.v).map(r => [r.list, r.v]));
  const changed = [], added = [], history = [];
  for (const r of recs) {
    if (r.list === 'audit') { if (r.v) history.push(r.v.d); continue; }
    if (r.list === 'moves' || !r.v) continue;   /* stock moves are shown under «stock» */
    const b = day(clean(r.v, ref, { ids: false })), what = LABEL[r.list] || r.list;
    if (!r.was) { if (r.list === 'pos') { b.order_no_new = b.no; delete b.no; } added.push({ new: what, ...b }); continue; }
    const a = day(clean(r.was, ref, { ids: false })), f = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (k !== 'log' && JSON.stringify(a[k]) !== JSON.stringify(b[k])) f[k] = { before: a[k] === undefined ? null : a[k], after: b[k] === undefined ? null : b[k] };
    if (Object.keys(f).length) changed.push({ [what]: r.list === 'pos' ? '#' + r.v.no : r.list === 'jobs' ? '#' + r.v.no : r.list === 'expenses' ? r.v.cat : nameOf(r.list, r.v) || '', ...f });
  }
  return { changed: changed.length ? changed : undefined, added: added.length ? added : undefined, activity_log: history.length ? history : undefined };
}
module.exports = { clean, refs, diff, nameOf };
