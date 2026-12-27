/* ShopFlo data, read-only, straight from Firestore.
   How the app keeps its data (fresh/src/sync.js, checked against the code, not guessed):
   - ws/{WS}/rec/{id}: one document per record, fields  k = "<list>\u0001<record id>",  v = the record as a JSON string,
     del = true when deleted,  t = server time of the last change.
   - ws/{WS}/kv/{key}: single values, e.g. kv "ws" = the workshop settings (name, currency …).
   Money rules below are copied from the app (fresh/src/core.js jobTotals / isInvoiced / isCreditM / dueInvoices,
   screens_admin.js sumRange) and checked against the app's own numbers on the real data (test/verify.js). */
const PROJECT = process.env.FIREBASE_PROJECT || 'fsw-workshop-7e4ab';
const WS = process.env.SHOPFLO_WS || '1PZCbieWzOMy7J6CPNKNBmOfAHb2';
const ROOT = process.env.FIRESTORE_ROOT || 'https://firestore.googleapis.com/v1';   /* tests point this at a fake Firestore */
const DBNAME = `projects/${PROJECT}/databases/(default)`;
const BASE = `${ROOT}/${DBNAME}/documents`;
const LISTS = ['jobs', 'customers', 'vehicles', 'parts', 'reminders', 'expenses', 'services', 'vendors', 'pkgs', 'canned', 'insp', 'pos', 'scats', 'mlists'];

/* ---------- who reads: Cloud Run's own service account (read-only role) — no key file anywhere ---------- */
let tokenFn;
async function token() {
  if (!tokenFn) {
    if (process.env.FIRESTORE_ROOT) { tokenFn = async () => 'test'; }
    else if (process.env.DEV_ID_TOKEN_CMD) {            /* local testing only: a command that prints a Firebase ID token */
      const { execSync } = require('child_process');
      let cached = null, at = 0;
      tokenFn = async () => { if (!cached || Date.now() - at > 30 * 60e3) { cached = execSync(process.env.DEV_ID_TOKEN_CMD).toString().trim(); at = Date.now(); } return cached; };
    } else {
      const { GoogleAuth } = require('google-auth-library');
      const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/datastore'] });
      tokenFn = async () => (await auth.getAccessToken());
    }
  }
  return tokenFn();
}

async function post(url, body) {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await token() }, body: JSON.stringify(body) });
    if (r.status === 429 || r.status === 503) { await new Promise(s => setTimeout(s, 1000 * (i + 1))); continue; }
    if (!r.ok) throw new Error('Firestore ' + r.status + ' ' + (await r.text()).slice(0, 300));
    return r.json();
  }
  throw new Error('Firestore busy, try again');
}
async function getDoc(path) {
  const r = await fetch(`${BASE}/${path}`, { headers: { Authorization: 'Bearer ' + await token() } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('Firestore ' + r.status);
  return r.json();
}

async function readList(name) {
  const where = { compositeFilter: { op: 'AND', filters: [
    { fieldFilter: { field: { fieldPath: 'k' }, op: 'GREATER_THAN_OR_EQUAL', value: { stringValue: name + '\u0001' } } },
    { fieldFilter: { field: { fieldPath: 'k' }, op: 'LESS_THAN', value: { stringValue: name + '\u0002' } } }] } };
  const rows = await post(`${BASE}/ws/${WS}:runQuery`, { structuredQuery: { from: [{ collectionId: 'rec' }], where } });
  const out = [];
  for (const x of rows) {
    const f = x.document && x.document.fields; if (!f) continue;
    if (f.del && f.del.booleanValue) continue;
    try { out.push(JSON.parse(f.v.stringValue)); } catch (e) { }
  }
  return out;
}

/* ---------- writing: one Firestore transaction, the same way the app's sync v3 writes (sync3.js s3Tx) ---------- */
const recDocId = key => encodeURIComponent(key).replace(/\./g, '%2E').slice(0, 1400);   /* = app sync.js recDocId */
const docName = (coll, key) => `${DBNAME}/documents/ws/${WS}/${coll}/${recDocId(key)}`;
async function beginTx() { return (await post(`${BASE}:beginTransaction`, { options: { readWrite: {} } })).transaction; }
async function txGet(names, transaction) {
  const rows = await post(`${BASE}:batchGet`, { documents: names, transaction });
  const out = {}; for (const r of rows) { if (r.found) { const f = r.found.fields || {}; out[r.found.name] = { v: f.v ? f.v.stringValue : null, del: !!(f.del && f.del.booleanValue) }; } else if (r.missing) out[r.missing] = null; }
  return out;
}
async function txCommit(writes, transaction) { return post(`${BASE}:commit`, { writes, transaction }); }
function writeOf(coll, key, v, dev) {
  const fields = { k: { stringValue: key }, d: { stringValue: dev } };
  if (v == null) fields.del = { booleanValue: true }; else fields.v = { stringValue: v };
  return { update: { name: docName(coll, key), fields }, updateTransforms: [{ fieldPath: 't', setToServerValue: 'REQUEST_TIME' }] };
}
const forget = () => { DB = null; loadedAt = 0; extra.clear(); };

let DB = null, loadedAt = 0, loading = null;
const TTL = (+process.env.CACHE_SECONDS || 60) * 1000;
async function db() {
  if (DB && Date.now() - loadedAt < TTL) return DB;
  if (!loading) loading = (async () => {
    const lists = await Promise.all(LISTS.map(readList));
    const d = {}; LISTS.forEach((n, i) => d[n] = lists[i]);
    /* the single values (settings "ws", car sizes, payment methods …) — not the long "#order:" lists */
    const kv = await post(`${BASE}/ws/${WS}:runQuery`, { structuredQuery: { from: [{ collectionId: 'kv' }] } });
    d.kv = {};
    for (const x of kv) { const f = x.document && x.document.fields; if (!f || !f.k || (f.del && f.del.booleanValue)) continue; const k = f.k.stringValue; if (k.startsWith('#')) continue; try { d.kv[k] = JSON.parse(f.v.stringValue); } catch (e) { } }
    d.ws = d.kv.ws || {};
    d.idx = {}; for (const n of ['jobs', 'customers', 'vehicles', 'parts', 'vendors']) { d.idx[n] = new Map(d[n].map(x => [x.id, x])); }
    DB = d; loadedAt = Date.now();
  })().finally(() => { loading = null; });
  await loading;
  return DB;
}

/* long lists nobody needs on every call (stock moves, activity log, messages, old archive …): read only when asked, kept as long as the rest */
const extra = new Map();
async function list(name) {
  if (LISTS.includes(name)) return (await db())[name];
  const e = extra.get(name); if (e && Date.now() - e.at < TTL) return e.p;
  const p = readList(name); extra.set(name, { at: Date.now(), p }); p.catch(() => extra.delete(name));
  return p;
}

/* ---------- money: the app's own rules ---------- */
const R3 = x => Math.round(x * 1000) / 1000;
const isCreditM = m => /^(credit|on credit|آجل|اجل|دين)$/i.test(String(m || '').trim());
const isInvoiced = j => !!(j.inv && !j.inv.void && j.stage !== 'estimate');
function jobTotals(j) {
  let parts = 0, labour = 0, cost = 0, passOut = 0, owe = 0;
  (j.items || []).forEach(it => {
    if (it.pend) return; const q = +it.q || 0, a = q * (+it.p || 0);
    if (it.k === 'part') { parts += a; if (!it.custPart) cost += q * (+it.cost || 0); }
    else { labour += a; if (it.outside) cost += q * (+it.cost || 0); }
    const o = it.out; if (o && o.who) { let x = 0; if (o.mode === 'pass') { passOut += a; x = a; } else if (o.mode === 'share') { x = Math.max(0, a - q * (+o.amt || 0)); cost += x; } else { x = q * (+o.amt || 0); cost += x; } owe += x; }
  });
  parts = R3(parts); labour = R3(labour); cost = R3(cost); const sub = R3(parts + labour);
  const dBase = j.discOn === 'labour' ? labour : sub; let disc = +j.disc || 0; if (j.discPct) disc = dBase * (+j.discPct) / 100; disc = R3(Math.min(disc, dBase));
  const total = R3(Math.max(0, sub - disc));
  const paid = (j.pays || []).reduce((a, p) => a + (isCreditM(p.m) ? 0 : (+p.amt || 0)), 0);
  const sales = Math.max(0, total - passOut);
  let due = R3(Math.max(0, R3(total) - R3(paid))); if (due < 0.001) due = 0;
  const wo = j.wo ? Math.min(due, R3(+j.wo.amt || 0)) : 0; if (wo) due = R3(due - wo);
  return { parts, labour, sub, disc, total, paid: R3(paid), due, wo, cost, passOut, sales, profit: R3(sales - cost) };
}
const jobDue = j => isInvoiced(j) && !j.returned ? jobTotals(j).due : 0;

/* ---------- profit of one card (owner only) ----------
   The cost is the one saved ON THE LINE (it.cost): the app copies the part's cost onto the line when it makes the
   invoice (screens_job.js issueInvoice, 2.43.4) and never changes it after, so a later price change does not move
   an old invoice's profit. A line "has no cost" by the app's own rule (same place): a stock part or outside service,
   not the customer's own part, sold for more than 0, with cost not above 0.
   net_profit is exactly jobTotals().profit, so the invoices of a day add up to sales_summary's profit. */
const NO_COST = 'تكلفة ناقصة';
const lacksCost = it => (it.k === 'part' || it.outside) && !it.custPart && !(+it.cost > 0) && (+it.p || 0) > 0;
function jobProfit(j) {
  const T = jobTotals(j); let partsCost = 0, otherCost = 0; const missing = [];
  const lines = (j.items || []).map(it => {
    if (it.pend) return null;
    const q = +it.q || 0, a = q * (+it.p || 0), o = it.out;
    let unit = null, cost = 0;
    if (it.k === 'part') { if (!it.custPart) { unit = +it.cost || 0; cost = q * unit; partsCost += cost; } }
    else if (it.outside) { unit = +it.cost || 0; cost = q * unit; otherCost += cost; }
    if (o && o.who) { const x = o.mode === 'pass' ? a : o.mode === 'share' ? Math.max(0, a - q * (+o.amt || 0)) : q * (+o.amt || 0); if (o.mode !== 'pass') otherCost += x; cost += x; }
    if (lacksCost(it)) { missing.push(it.d); return { unit_cost: NO_COST, line_profit: NO_COST }; }
    if (unit == null && !(o && o.who)) return {};   /* our own labour: no cost line */
    return { unit_cost: unit == null ? undefined : R3(unit), line_cost: R3(cost), line_profit: R3(a - cost) };
  });
  partsCost = R3(partsCost); otherCost = R3(otherCost);
  const sum = { parts_sold: T.parts, parts_cost: partsCost, parts_profit: R3(T.parts - partsCost), labour: T.labour, discount: T.disc };
  if (otherCost) sum.outside_work_cost = otherCost;   /* work done outside the workshop, already inside "cost" */
  if (T.passOut) sum.passed_to_others = R3(T.passOut);   /* collected for someone else, not our sale */
  sum.net_profit = R3(T.profit);
  if (missing.length) { sum.cost_missing = NO_COST + ': ' + missing.join('، '); sum.note = 'الربح الظاهر أعلى من الحقيقي — ' + missing.length + ' سطر بدون تكلفة محسوبة صفر مثل شاشة الفلوس'; }
  return { lines, sum, missing: missing.length };
}

/* ---------- parts: what to order, and links between parts — the app's own rules ----------
   lowParts (core.js), drums (drums.js 2.45.0), new part numbers (partrepl.js 2.45.1). A part replaced by a new number keeps
   selling what is left but is not ordered any more; «another brand» alternatives change nothing in ordering. */
const isDrum = p => !!(p && p.bulk && +p.drumL > 0);   /* its stock = litres in the drum fitted now; p.store = full drums waiting */
function drumDays(d, p) {   /* how many days the fitted drum lasts, by our own use */
  let l30 = 0, l90 = 0; const t = Date.now(), c30 = t - 30 * 864e5, c90 = t - 90 * 864e5;
  d.jobs.forEach(j => { if (!isInvoiced(j) || j.returned) return; const it = +j.inv.t || 0; if (it < c90) return;
    (j.items || []).forEach(i => { if (i.k !== 'part' || i.ref !== p.id) return; const q = +i.q || 0; l90 += q; if (it >= c30) l30 += q; }); });
  const rate = Math.max(l30 / 30, l90 / 90); return rate > 0 ? (+p.stock || 0) / rate : Infinity;
}
const set = (x, dflt) => x != null && x !== '' ? +x : dflt;
const drumLow = (d, p) => (+p.stock || 0) <= set(p.minL, 50) || drumDays(d, p) < set(p.minDays, 7);
const atReorder = p => (+p.reorder || 0) > 0 && (+p.stock || 0) <= (+p.reorder || 0);
const isLow = (d, p) => isDrum(p) ? drumLow(d, p) : !p.replacedBy && atReorder(p);
function partLinks(d, p) {
  const of = id => d.idx.parts.get(id), show = x => ({ name: x.name || '', number: x.num || '', stock: +x.stock || 0 });
  const newer = p.replacedBy ? of(p.replacedBy) : null, older = d.parts.filter(x => x.replacedBy === p.id);
  const brands = [...new Set(p.alts || [])].map(of).filter(x => x && x !== newer && !older.includes(x));
  return { replaced_by: newer ? show(newer) : undefined, replaces: older.length ? older.map(show) : undefined, other_brands: brands.length ? brands.map(show) : undefined };
}

/* ---------- Oman time (UTC+4, no daylight saving) ---------- */
const OM = 4 * 3600e3;
const dayStart = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) - OM; };   /* 'YYYY-MM-DD' → ms at 00:00 Oman */
const omanDate = t => t ? new Date(+t + OM).toISOString().slice(0, 10) : null;
const omanTime = t => t ? new Date(+t + OM).toISOString().slice(0, 16).replace('T', ' ') : null;
const today = () => omanDate(Date.now());
function range(from, to) {   /* inclusive dates in Oman time; default today */
  const f = from || today(), tt = to || f;
  return [dayStart(f), dayStart(tt) + 864e5];
}
const normPlate = s => String(s || '').toUpperCase().replace(/[^A-Z0-9؀-ۿ]/g, '');
const digits = s => String(s || '').replace(/\D/g, '');
const STAGE = { estimate: 'Estimate', new: 'New', work: 'Working', ready: 'Ready', done: 'Done' };

module.exports = { isDrum, drumDays, atReorder, isLow, partLinks, beginTx, txGet, txCommit, writeOf, docName, forget, db, list, jobTotals, jobProfit, NO_COST, isInvoiced, isCreditM, jobDue, R3, range, omanDate, omanTime, today, normPlate, digits, STAGE, OM };
