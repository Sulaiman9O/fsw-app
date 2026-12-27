/* Write tools: open a job, change a job, close it / take payment.
   Every change runs the app's own code (engine.js) and has TWO steps, enforced here, not left to Claude:
     1. without confirm_token → nothing is written; the tool returns a preview and a confirm_token (15 minutes).
     2. with that token and the SAME arguments → written in one Firestore transaction.
   If the job changed in the meantime (someone on the tablet), the new result is compared with the preview; if it
   differs, nothing is written and a new preview is returned. Nothing is ever deleted (except old service reminders
   the app replaces itself). Here stock only moves the way the app moves it when a job is closed or a closed job is
   changed; a shelf count or a purchase is in manage.js. Every change is written in the job history as «… · Claude».
   move_car / merge_cars fix records: a car under the wrong customer, or the same car entered twice. */
const { z } = require('zod');
const crypto = require('crypto');
const D = require('./data');
const eng = require('./engine');
const V = require('./view');

const SECRET = process.env.TOKEN_SECRET || 'dev-secret-dev-secret-dev-secret-dev';
const hash = o => crypto.createHash('sha256').update(JSON.stringify(o)).digest('base64url').slice(0, 22);
const mac = s => crypto.createHmac('sha256', SECRET).update('pv:' + s).digest('base64url');
const signPv = o => { const p = Buffer.from(JSON.stringify(o)).toString('base64url'); return p + '.' + mac(p); };
function unsignPv(t) {
  const [p, m] = String(t || '').split('.'); if (!p || !m || mac(p) !== m) return null;
  try { const o = JSON.parse(Buffer.from(p, 'base64url').toString()); return o.exp > Date.now() ? o : null; } catch (e) { return null; }
}
class Say extends Error { constructor(msg, extra) { super(msg); this.extra = extra; } }
const out = o => ({ content: [{ type: 'text', text: JSON.stringify(o, null, 1) }] });
const f3 = x => Math.round((+x || 0) * 1000) / 1000;
const LISTS = ['jobs', 'customers', 'vehicles', 'parts', 'services', 'reminders', 'pkgs', 'canned', 'insp', 'vendors', 'expenses', 'pos', 'scats', 'mlists'];
async function snapshotData(fresh) { if (fresh) D.forget(); const d = await D.db(); const o = Object.assign({}, d.kv); for (const k of LISTS) o[k] = d[k]; o.ws = d.ws; return o; }

/* ---------- helpers inside the app ---------- */
const nPlate = s => String(s || '').toUpperCase().replace(/[^A-Z0-9؀-ۿ]/g, '');
const nDig = s => String(s || '').replace(/\D/g, '');
function jobByNo(E, no) { const j = E.DB.jobs.find(x => +x.no === +no && !x.deleted); if (!j) throw new Say('No job card #' + no); return j; }
function carTxt(E, j) { const v = E.vehOf(j) || {}; return [E.carName(v), v.plate].filter(Boolean).join(' · '); }
function custTxt(E, j) { const c = E.custOf(j) || {}; return c.name || 'Walk-in'; }
/* work done outside, as the app keeps it: the line's own «From outside» tick (it.outside + it.cost = what we pay each), or a
   service the owner set up as done by another workshop (it.out: pass = not our sale, share = we keep amt, pay = we pay amt) */
const isOut = i => !!(i.outside || (i.out && i.out.who));
function wePay(i) { const p = +i.p || 0, o = i.out; if (!(o && o.who)) return +i.cost || 0; return o.mode === 'pass' ? p : o.mode === 'share' ? Math.max(0, p - (+o.amt || 0)) : (+o.amt || 0); }
function outsideView(i) { return isOut(i) ? { outside: true, done_by: (i.out && i.out.who) || undefined, we_pay_each: f3(wePay(i)), line_profit: f3((+i.q || 0) * ((+i.p || 0) - wePay(i))) } : {}; }
function setOutside(it, on, cost) {
  if (it.k === 'pkg' || it.inPkg || it.pkgx) throw new Say('«' + it.d + '» is part of a package: it cannot be marked as outside work.');
  if (it.k === 'part' && it.ref) throw new Say('«' + it.d + '» is a stock part. For a part bought outside add a custom line with outside.');
  if (!on) { delete it.outside; delete it.cost; delete it.costSet; it.out = null; return; }
  const c = cost != null ? cost : +it.p || 0;   /* the app's own rule: we paid the same as the price = no profit */
  if (it.out && it.out.who) { if (cost != null || it.out.mode !== 'pass') it.out = { ...it.out, mode: 'pay', amt: c }; }   /* keeps what we owe that workshop */
  else { it.outside = true; it.cost = c; it.costSet = 1; }
}
function linesOf(E, j) { return (j.items || []).map((i, k) => ({ line: k + 1, type: i.k === 'pkg' ? 'package' : i.k === 'part' ? 'part' : 'service', in_package: !!(i.inPkg || i.pkgx) || undefined, name: i.d, qty: +i.q || 0, price: f3(i.p), amount: f3((+i.q || 0) * (+i.p || 0)), ...outsideView(i), pending: !!i.pend || undefined })); }
const STG = { estimate: 'Estimate', new: 'New', work: 'Working', ready: 'Ready', done: 'Done' };

/* all-in-one services, from the three places the app has them: Packages (fixed price by car), Canned jobs (a saved set of
   lines) and the app's «Usual oil change» (labour + the car's own filter + its usual oil and litres) */
const USUAL_OIL = 'Usual oil change';
function packagesFor(E, v) {
  const L = [];
  (E.DB.pkgs || []).filter(p => p.on !== false && (p.tiers || []).length).forEach(p => { const F = E.pkgFor(p, v); if (F.none) return;
    L.push({ pkg: p, name: p.name, ar: p.ar || '', show: { type: 'package', name: p.name, name_ar: p.ar || undefined, price: F.tier ? f3(E.pkgPrice(p, F.tier).price) : undefined, problem: F.need ? 'the engine of this car is not known in ShopFlo' : undefined, addons: (p.addons || []).length ? p.addons.map(a => ({ name: a.name, price: f3(a.price) })) : undefined } }); });
  (E.DB.canned || []).forEach(c => L.push({ canned: c, name: c.name, ar: '', show: { type: 'package', name: c.name, price: f3((c.items || []).reduce((s, i) => s + (+i.q || 0) * (+i.p || 0), 0)), contains: (c.items || []).map(i => i.d) } }));
  if (!E.isEV(v)) L.push({ usual: true, name: USUAL_OIL, ar: 'تغيير الزيت المعتاد', show: { type: 'package', name: USUAL_OIL, contains: ['oil change labour', 'the oil filter of this car', 'its usual oil and litres'] } });
  return L;
}
function findPackage(E, v, q) {
  const all = packagesFor(E, v), nq = E.normQ(q), choices = all.map(x => x.show);
  const hit = all.filter(x => E.normQ(x.name).includes(nq) || E.normQ(x.ar).includes(nq)), exact = hit.filter(x => E.normQ(x.name) === nq || E.normQ(x.ar) === nq);
  if (exact.length === 1) return exact[0]; if (nq && hit.length === 1) return hit[0];
  const other = (E.DB.pkgs || []).find(p => nq && (E.normQ(p.name).includes(nq) || E.normQ(p.ar).includes(nq)));
  throw new Say(hit.length > 1 ? '«' + q + '» matches more than one package — say which one' : other ? 'Package «' + other.name + '» does not fit this car (or is switched off). These do' : 'No package matches «' + q + '». These fit this car', { choices: nq && hit.length ? hit.map(x => x.show) : choices });
}
function addPackage(E, j, v, x, warn) {
  if (x.qty != null || x.price != null || x.outside != null || x.cost != null) throw new Say('A package has its own price and quantities. Add it alone, then change a line or give a discount.');
  const r = findPackage(E, v, x.item);
  if (x.addons && x.addons.length && !r.pkg) throw new Say('«' + r.name + '» has no add-ons.');
  if (r.pkg) {
    const ids = (x.addons || []).map(n => { const L = (r.pkg.addons || []).filter(a => E.normQ(a.name).includes(E.normQ(n)) || E.normQ(a.ar).includes(E.normQ(n))); if (L.length !== 1) throw new Say('Add-on «' + n + '» is not clear for package «' + r.name + '»', { choices: (r.pkg.addons || []).map(a => ({ name: a.name, price: f3(a.price) })) }); return L[0].id; });
    const B = E.pkgBuild(r.pkg, v, { addons: ids });
    if (B.need) throw new Say('The engine of this car is not known in ShopFlo, and the price of «' + r.name + '» depends on it. Set the engine on the car first.');
    if (B.missing) throw new Say('Package «' + r.name + '» cannot be built for this car — ShopFlo does not know: ' + B.missing.join(', '));
    if (!E.pkgApply(j, v, { id: r.pkg.id, addons: ids })) throw new Say('Package «' + r.name + '» does not fit this car.');
    B.short.forEach(n => warn.push('Not enough in stock: ' + n));
  } else if (r.canned) {
    r.canned.items.forEach(i => j.items.push({ ...i, by: E.S.user.name })); E.logJ(j, 'Added ' + r.canned.name);
  } else {
    if (j.items.some(i => i.grp === 'rxoil')) throw new Say('This job already has the usual oil change. Change its lines instead.');   /* the app would replace them, and lose an oil the worker chose */
    const n = j.items.length, R = E.applyOilRecipe(j, E.DB.ws.rxMode || 'usual');
    if (!R || j.items.length === n) throw new Say(R ? 'This job already has the oil change, filter and oil.' : 'ShopFlo does not know the usual oil change of this car.');
    if (!R.filter) warn.push('ShopFlo does not know the oil filter of this car — not added'); if (!R.oil) warn.push('ShopFlo does not know the usual oil of this car — not added');
    j.items.slice(n).filter(i => i.k === 'part').forEach(i => { const p = E.byId('parts', i.ref); if (p && (+p.stock || 0) < (+i.q || 0) - 0.0001) warn.push('Not enough in stock: ' + p.name); });
  }
}

function findItem(E, v, q, kind) {
  const nq = E.normQ(q); if (!nq) throw new Say('Empty item name');
  const svc = kind === 'part' ? [] : E.DB.services.filter(s => !s.deleted && (E.normQ(s.name).includes(nq) || E.normQ(s.ar).includes(nq)));
  const prt = kind === 'service' ? [] : E.DB.parts.filter(p => !p.deleted && !/DUPLICATE/i.test(p.name) && (E.normQ(p.name).includes(nq) || (p.num && E.normQ(p.num) === nq)));
  const exact = [...svc.filter(s => E.normQ(s.name) === nq), ...prt.filter(p => E.normQ(p.name) === nq)];
  const all = exact.length === 1 ? exact : [...svc, ...prt];
  if (all.length === 1) return E.DB.services.includes(all[0]) ? { svc: all[0] } : { part: all[0] };
  if (!all.length) throw new Say('Nothing in the service or parts lists matches «' + q + '». Use a closer name, or add it as a custom line with type and price.');
  throw new Say('«' + q + '» matches more than one item — say which one', { choices: all.slice(0, 12).map(x => E.DB.services.includes(x) ? { type: 'service', name: x.name, price: f3(E.svcPrice(x, v)) } : { type: 'part', name: x.name, number: x.num || '', price: f3(x.price), in_stock: +x.stock || 0 }) });
}

const addSchema = z.array(z.object({
  item: z.string().describe('Service or part name as in ShopFlo (or part number). Partial names work if only one matches.'),
  qty: z.number().positive().optional(), price: z.number().min(0).optional().describe('Leave out to use the list price'),
  type: z.enum(['service', 'part', 'package']).optional().describe('package = an all-in-one service kept in ShopFlo (a package, a canned job, or «Usual oil change» = labour + this car\'s filter + its usual oil and litres). If the name does not match, the answer lists the packages that fit this car with their prices'),
  addons: z.array(z.string()).optional().describe('Only for a package: names of its add-ons to include'),
  outside: z.boolean().optional().describe('true = done (or bought) outside the workshop, e.g. Car Wash: use the existing service. Without cost there is no profit (we pay the same as the price)'),
  cost: z.number().min(0).optional().describe('Only with outside: what we pay for each one, if it is not the same as the price'),
  custom: z.boolean().optional().describe('true = a line not in the lists (then type and price are required)')
})).optional();
const editSchema = {
  add: addSchema,
  remove: z.array(z.number().int().positive()).optional().describe('Line numbers (from get_job) to take off'),
  change: z.array(z.object({ line: z.number().int().positive(), qty: z.number().positive().optional(), price: z.number().min(0).optional(),
    outside: z.boolean().optional().describe('true = this line was done outside (no profit unless cost is given); false = done by us'), cost: z.number().min(0).optional().describe('Only with outside: what we pay for each one') })).optional().describe('Line numbers as in get_job, before anything is taken off'),
  discount: z.object({ amount: z.number().min(0).optional(), percent: z.number().min(0).max(100).optional(), on: z.enum(['all', 'labour']).optional(), remove: z.boolean().optional() }).optional(),
  km: z.number().int().min(0).optional(), notes: z.string().max(2000).optional(),
};
/* returns warnings to show with the preview */
function applyEdits(E, j, a) {
  const warn = []; j.items = j.items || [];
  const at = n => { const it = j.items[n - 1]; if (!it) throw new Say('No line ' + n + ' on #' + j.no); return it; };
  /* line numbers are the ones he saw: find every line before anything moves */
  const gone = [...new Set(a.remove || [])].map(at), chg = (a.change || []).map(c => [c, at(c.line)]);
  const v = E.vehOf(j) || {}; const who = E.S.user.name;
  const heads = new Set(gone.filter(it => it.k === 'pkg').map(it => it.inst));
  gone.forEach(it => { const inst = it.inPkg || it.pkgx; if (inst && !heads.has(inst)) throw new Say('«' + it.d + '» is inside a package. Take the whole package off, or change its quantity.'); });
  if (gone.length) {
    const g = new Set(gone); j.items = j.items.filter(it => !g.has(it) && ![it.inPkg, it.pkgx, it.ofPkg].some(i => i && heads.has(i)));   /* a package goes with all its lines, like in the app */
    gone.forEach(it => E.logJ(j, (it.k === 'pkg' ? 'Package removed · ' : 'Removed ') + it.d));
  }
  chg.forEach(([c, it]) => {
    if (!j.items.includes(it)) throw new Say('Line ' + c.line + ' is being taken off, so it cannot be changed too.');
    if (c.cost != null && c.outside !== true) throw new Say('cost is only for outside work: give outside true with it.');
    if (it.k === 'pkg' || it.pkgx || (it.inPkg && c.price != null)) throw new Say('The price inside a package is fixed. Change the quantity of a line in it, or give a discount.');
    const was = (+it.q || 0) + ' × ' + E.f3(it.p), noProfit = isOut(it) && Math.abs(wePay(it) - (+it.p || 0)) < 0.0005;
    if (c.qty != null) it.q = c.qty; if (c.price != null) { it.p = c.price; it.lockP = true; }
    if (it.inPkg) E.pkgExtras(j.items, it.inPkg);
    if (c.outside != null) setOutside(it, c.outside, c.cost);
    else if (noProfit && c.price != null) setOutside(it, true);   /* outside work with no profit stays with no profit */
    if (c.qty != null || c.price != null) E.logJ(j, 'Changed ' + it.d + ' ' + was + ' → ' + (+it.q || 0) + ' × ' + E.f3(it.p));
    if (c.outside != null) E.logJ(j, it.d + (c.outside ? ' · done outside' : ' · done by us'));
  });
  (a.add || []).forEach(x => {
    let it;
    if (x.cost != null && !x.outside) throw new Say('cost is only for outside work: give outside true with it.');
    if (x.type === 'package') { addPackage(E, j, v, x, warn); return; }
    if (x.addons && x.addons.length) throw new Say('Add-ons are only for a package.');
    if (x.custom) { if (!x.type || x.price == null) throw new Say('A custom line needs type (service/part) and price'); it = { k: x.type === 'part' ? 'part' : 'labour', d: x.item.trim(), q: x.qty || 1, u: '', p: x.price, by: who }; }
    else {
      const r = findItem(E, v, x.item, x.type);
      if (r.svc) { it = E.svcItem(r.svc, v); }
      else { const p = r.part; it = { k: 'part', ref: p.id, d: p.name, num: p.num, q: 1, u: p.unit === 'L' ? 'L' : '', p: +p.price || 0, cost: +p.cost || 0, by: who }; }
      if (x.qty) it.q = x.qty; if (x.price != null) { it.p = x.price; it.lockP = true; }
    }
    if (x.outside) setOutside(it, true, x.cost);
    j.items.push(it); E.logJ(j, 'Added ' + it.d + ' ' + (+it.q || 0) + ' × ' + E.f3(it.p) + (x.outside ? ' · done outside' : ''));
  });
  if (a.discount) { const d = a.discount;
    if (d.remove) { j.disc = 0; delete j.discPct; delete j.discOn; E.logJ(j, 'Discount removed'); }
    else { if (d.percent != null && d.amount != null) throw new Say('Discount: give an amount or a percent, not both.');
      if (d.amount != null) { const T = E.jobTotals({ ...j, disc: 0, discPct: 0 }), max = d.on === 'labour' ? T.labour : T.total; if (d.amount > max + 0.0005) throw new Say('The discount ' + E.f3(d.amount) + ' is more than ' + (d.on === 'labour' ? 'the labour' : 'the job') + ' (' + E.f3(max) + ').'); }
      if (d.percent != null) { j.discPct = d.percent; j.disc = 0; } else if (d.amount != null) { j.disc = d.amount; delete j.discPct; } else throw new Say('Discount needs amount or percent');
      if (d.on === 'labour') j.discOn = 'labour'; else delete j.discOn;
      E.logJ(j, 'Discount ' + (d.percent != null ? d.percent + '%' : E.f3(d.amount)) + (d.on === 'labour' ? ' on labour' : '')); } }
  if (a.km != null) { j.km = a.km; E.logJ(j, 'Km → ' + a.km); }
  if (a.notes != null) { j.notes = a.notes; E.logJ(j, 'Notes changed'); }
  return warn.length ? warn : undefined;
}
function jobView(E, j) { const T = E.jobTotals(j); return { job_no: j.no, car: carTxt(E, j), customer: custTxt(E, j), stage: STG[j.stage] || j.stage, invoice_no: E.isInvoiced(j) ? j.inv.no : null,
  lines: linesOf(E, j), discount: T.disc, total: T.total, paid: T.paid, due: E.jobDue(j) || (E.isInvoiced(j) ? 0 : undefined) }; }
/* what must stay the same between preview and saving: everything except numbers the app hands out at saving time */
const core = v => { const c = JSON.parse(JSON.stringify(v)); const isNew = c.action === 'open job'; const strip = o => { if (o && typeof o === 'object') { delete o.invoice_no; delete o.job_no_new; delete o.order_no_new; if (isNew) delete o.job_no; Object.values(o).forEach(strip); } }; strip(c); return c; };
function stockLines(E, ops) {   /* which parts the app takes out / puts back, from the records it changed */
  return ops.filter(o => o.k.startsWith('parts\u0001') && o.v && o.was).map(o => { const a = JSON.parse(o.was), b = JSON.parse(o.v); return { part: b.name, change: f3((+b.stock || 0) - (+a.stock || 0)), stock_after: f3(b.stock) }; }).filter(x => x.change);
}

/* ---------- cars and customers (move_car, merge_cars) ---------- */
const carLabel = (E, v) => [E.carName(v), v.plate].filter(Boolean).join(' · ');
function carRow(E, v) {
  const js = E.DB.jobs.filter(j => j.veh === v.id && !j.deleted); const c = E.DB.customers.find(x => x.id === v.cust) || {};
  return { car_id: v.id, car: E.carName(v), plate: v.plate || '', vin: v.vin || '', km: +v.km || 0, customer: c.name || '', job_cards: js.length,
    invoices: js.filter(j => E.isInvoiced(j)).length, last_visit: js.length ? new Date(Math.max(...js.map(j => +j.t || 0)) + 4 * 3600e3).toISOString().slice(0, 10) : null };
}
function custRow(E, c) { return { customer_id: c.id, customer: c.name || '', phone: c.phone || '', cars: E.DB.vehicles.filter(v => v.cust === c.id).map(v => carLabel(E, v)) }; }
/* one customer by id, phone (last 8 digits) or name; more than one → the owner picks */
function findCust(E, { id, phone, name }, what) {
  let L;
  if (id) L = E.DB.customers.filter(c => c.id === id);
  else if (nDig(phone).length >= 7) { const k = nDig(phone).slice(-8); L = E.DB.customers.filter(c => nDig(c.phone).length >= 7 && nDig(c.phone).endsWith(k)); }
  else if (name && E.normQ(name)) { const q = E.normQ(name); const ex = E.DB.customers.filter(c => E.normQ(c.name) === q); L = ex.length ? ex : E.DB.customers.filter(c => E.normQ(c.name).includes(q)); }
  else throw new Say('Say who the ' + what + ' is: phone, name or customer_id.');
  if (L.length === 1) return L[0];
  if (!L.length) throw new Say('No customer in ShopFlo matches the ' + what + '. This tool only uses customers that already exist.');
  throw new Say('More than one customer matches the ' + what + ' — say which one (use customer_id)', { choices: L.slice(0, 12).map(c => custRow(E, c)) });
}
/* one car by id or plate, or the only car of a customer (several → the owner picks) */
function findCar(E, { id, plate, cust, what }) {
  let L;
  if (id) L = E.DB.vehicles.filter(v => v.id === id);
  else if (nPlate(plate)) L = E.DB.vehicles.filter(v => nPlate(v.plate) === nPlate(plate));
  else if (cust) L = E.DB.vehicles.filter(v => v.cust === cust.id);
  else throw new Say('Say which car' + (what ? ' (' + what + ')' : '') + ': plate, car_id, or the customer it is under.');
  if (L.length === 1) return L[0];
  if (!L.length) throw new Say('No car in ShopFlo matches' + (what ? ' (' + what + ')' : '') + '.');
  throw new Say('More than one car matches' + (what ? ' (' + what + ')' : '') + ' — say which one (use car_id)', { choices: L.slice(0, 20).map(v => carRow(E, v)) });
}
const jobRowW = (E, j) => { const T = E.jobTotals(j); return { job_no: j.no, date: new Date((+j.t || 0) + 4 * 3600e3).toISOString().slice(0, 10), stage: STG[j.stage] || j.stage, invoice_no: E.isInvoiced(j) ? j.inv.no : null, total: T.total, due: E.jobDue(j) || undefined }; };
const normMake = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/* everything that will be written, read from the change itself and not from what the tool meant to do (used by manage.js) */
function summary(r, data) {
  const { _diff, ...res } = r.result; const sum = { ...res, stock: stockLines(null, r.ops) };
  if (_diff) Object.assign(sum, V.diff(data, r.ops));
  return sum;
}

/* ---------- preview → confirm → one transaction ---------- */
const canon = v => { if (v == null) return null; try { return JSON.stringify(JSON.parse(v)); } catch (e) { return v; } };
async function act(tool, args, plan) {
  const { confirm_token, ...a } = args; const ah = hash([tool, a]);
  if (!confirm_token) {
    const data = await snapshotData(false);
    const r = await eng.run(data, (E, w, ctx) => plan(E, a, ctx)).catch(e => { throw e; }); r.close();
    const sum = summary(r, data);
    const token = signPv({ tool, ah, sh: hash(core(sum)), exp: Date.now() + 15 * 60e3 });
    return out({ preview: true, NOTHING_CHANGED_YET: 'Show this to the owner. Only if he says yes, call the same tool again with the same arguments plus confirm_token.', ...sum, confirm_token: token });
  }
  const pv = unsignPv(confirm_token);
  if (!pv || pv.tool !== tool || pv.ah !== ah) throw new Say('This approval does not match (expired, or the request changed). Make a new preview.');
  for (let tries = 0; tries < 4; tries++) {
    const data = await snapshotData(true);
    const r = await eng.run(data, (E, w, ctx) => plan(E, a, ctx));
    try {
      const sum = summary(r, data);
      if (hash(core(sum)) !== pv.sh) { const token = signPv({ tool, ah, sh: hash(core(sum)), exp: Date.now() + 15 * 60e3 });
        return out({ preview: true, CHANGED: 'The data changed since the preview (someone edited it on the tablet). Nothing was written. Show the new preview and ask again.', ...sum, confirm_token: token }); }
      const tx = await D.beginTx();
      const names = r.ops.map(o => D.docName(o.coll, o.k));
      const online = await D.txGet(names, tx);
      let moved = false; const writes = [];
      for (const o of r.ops) {
        const x = online[D.docName(o.coll, o.k)], sv = x && !x.del ? x.v : null;
        if (o.coll === 'kv') {   /* job/invoice counters must not have moved since we read them */
          const W = JSON.parse(o.was), S2 = sv ? JSON.parse(sv) : {}; if (['nextInv', 'nextJob', 'nextPo'].some(k => (+S2[k] || 0) !== (+W[k] || 0))) { moved = true; break; }
        } else if (canon(sv) !== canon(o.was)) { moved = true; break; }   /* any record changed on a tablet since we read it: read again, compute again */
        let v;
        if (o.v == null) v = null;
        else if (sv == null) { if (x && x.del && o.was != null) continue; v = o.v; }
        else v = JSON.stringify(r.merge(o.was == null ? undefined : JSON.parse(o.was), JSON.parse(o.v), JSON.parse(sv)));
        writes.push(D.writeOf(o.coll, o.k, v, 'claude'));
      }
      if (moved) continue;   /* something changed between reading and writing: read again and redo */
      await D.txCommit(writes, tx);
      D.forget();
      return out({ done: true, written: writes.length, ...sum });
    } catch (e) { if (/ABORTED|409|contention|transaction/i.test(String(e.message)) && tries < 3) continue; throw e; }
    finally { r.close(); }
  }
  throw new Say('The workshop data kept changing while saving. Nothing was written. Try again in a minute.');
}
const wrap = (tool, plan) => async args => {
  try { return await act(tool, args, plan); }
  catch (e) { if (e instanceof Say || e instanceof eng.AppSays) return out({ done: false, problem: e.message, ...(e.extra || {}) }); console.error(e); return { isError: true, content: [{ type: 'text', text: 'Error: ' + e.message }] }; }
};
const W = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const TOKEN = z.string().optional().describe('Leave out the first time (you get a preview). After the owner approves the preview, call again with the same arguments plus this token.');

function register(server) {
  server.registerTool('open_job', {
    title: 'Open a job card',
    description: 'Open a new job card, like «New car in» on the tablet. Find the car by plate; for a car not in ShopFlo give new_car and the customer (phone finds an existing customer, otherwise customer_name makes a new one). Lines can be added at once (same as edit_job add: services, parts, a package, outside work), and a discount. Two steps: preview, then confirm_token after the owner says yes.',
    inputSchema: { plate: z.string().optional(), phone: z.string().optional(), customer_name: z.string().optional(),
      new_car: z.object({ make: z.string(), model: z.string(), year: z.string().optional() }).optional(),
      km: z.number().int().min(0).optional(), notes: z.string().max(2000).optional(), add: addSchema, discount: editSchema.discount, even_if_open: z.boolean().optional().describe('Open another job even if the car already has an open one'), confirm_token: TOKEN },
    annotations: { title: 'Open a job card', ...W }
  }, wrap('open_job', (E, a) => {
    let v = null, newCust = false, newCar = false;
    const p = nPlate(a.plate);
    if (p) { const vs = E.DB.vehicles.filter(x => nPlate(x.plate) === p); if (vs.length > 1) throw new Say('More than one car has plate ' + a.plate); v = vs[0] || null; }
    if (!v) {
      if (!a.new_car) throw new Say(p ? 'No car with plate ' + a.plate + ' in ShopFlo. Give new_car (make, model, year) and the customer to add it.' : 'Give the plate of the car.');
      let c = null; const ph = nDig(a.phone);
      if (ph.length >= 7) c = E.DB.customers.find(x => nDig(x.phone).endsWith(ph.slice(-8)) && !E.isWalk(x)) || null;
      if (!c) { if (!a.customer_name) throw new Say('New customer: give customer_name (and phone if known).'); c = { id: E.uid('c'), t: E.now(), name: a.customer_name.trim(), phone: String(a.phone || '').replace(/[^\d+]/g, ''), notes: '' }; E.DB.customers.push(c); newCust = true; }
      v = { id: E.uid('v'), cust: c.id, t: E.now(), make: a.new_car.make.trim(), model: a.new_car.model.trim(), year: String(a.new_car.year || '').trim(), engine: '', plate: String(a.plate || '').trim().toUpperCase(), km: a.km || 0, vin: '', size: null };
      E.DB.vehicles.push(v); newCar = true;
    }
    const open = E.DB.jobs.find(j => j.veh === v.id && !E.isInvoiced(j) && j.stage !== 'done' && j.stage !== 'estimate' && !j.deleted);
    if (open && !a.even_if_open) throw new Say('This car already has an open job card #' + open.no + '. Edit that one, or ask again with even_if_open.');
    const j = E.newJobFor(v, a.km || 0);
    if (a.notes) j.notes = a.notes;
    const warnings = applyEdits(E, j, { add: a.add, discount: a.discount });
    return { action: 'open job', warnings, new_customer: newCust || undefined, new_car: newCar || undefined, ...jobView(E, j), job_no_new: j.no };
  }));

  server.registerTool('edit_job', {
    title: 'Change a job card',
    description: 'Change one job card: add services/parts (e.g. an oil and its litres), add an all-in-one package (type package), mark work done outside such as Car Wash (outside: no profit unless cost is given; never make a new service for it), take lines off, change qty or price, set or remove a discount (amount or %, on everything or labour only), km, notes, and stage to working/ready. A closed (invoiced) job can be changed too: it keeps its invoice number, stock moves by the difference only, and if the customer has now paid too much the app records the give-back. Two steps: preview, then confirm_token after the owner says yes.',
    inputSchema: { job_no: z.number().int(), ...editSchema, stage: z.enum(['working', 'ready']).optional(), confirm_token: TOKEN },
    annotations: { title: 'Change a job card', ...W }
  }, wrap('edit_job', (E, a) => {
    const j = jobByNo(E, a.job_no); const before = jobView(E, j);
    const re = E.isInvoiced(j), wasDone = j.stage === 'done'; if (re) E.reopenInvoice(j);
    const warnings = applyEdits(E, j, a);
    if (a.stage) { if (re) throw new Say('A closed job has no working/ready stage.'); const s = a.stage === 'working' ? 'work' : 'ready'; if (j.stage !== s) { j.stage = s; E.logJ(j, STG[s]); } }
    /* a closed job whose car has already left stays done (more to pay = a debt), so its service reminder is made again */
    if (re) { E.issueInvoice(j); if (wasDone || E.jobDue(j) <= 0.0005) E.closeJob(j); }
    return { action: 'edit job', warnings, closed_job_edited: re || undefined, before: { lines: before.lines.length, total: before.total, due: before.due }, after: jobView(E, j) };
  }));

  server.registerTool('close_and_pay', {
    title: 'Close jobs / take payments',
    description: 'For one or more job cards: close the job (the app makes the invoice and takes the parts out of stock, like «Close & take payment» on the tablet) and record how the customer paid — method Cash/Card/Transfer…, full amount by default, or pay_later for a debt. Also takes a payment on an older invoice that still has money due. Two steps: preview, then confirm_token after the owner says yes.',
    inputSchema: { jobs: z.array(z.object({ job_no: z.number().int(), method: z.string().optional().describe('Cash, Card, Transfer … (the workshop\'s payment methods)'), amount: z.number().positive().optional().describe('Leave out = all that is due'), pay_later: z.boolean().optional() })).min(1).max(30), confirm_token: TOKEN },
    annotations: { title: 'Close jobs / take payments', ...W }
  }, wrap('close_and_pay', (E, a) => {
    const methods = (E.DB.ws.pay || ['Cash', 'Card', 'Transfer']);
    const res = a.jobs.map(x => {
      const j = jobByNo(E, x.job_no);
      if (j.stage === 'estimate') throw new Say('#' + j.no + ' is an estimate, not a job.');
      if (!(j.items || []).filter(i => !i.pend).length) throw new Say('#' + j.no + ' has no lines — nothing to close.');
      const c = E.custOf(j); if ((!c || E.isWalk(c)) && (j.items || []).some(i => i.k !== 'part')) throw new Say('#' + j.no + ' has a service but no customer name (Walk-in). Put the customer\'s name on it in the app first.');
      const wasInv = E.isInvoiced(j); if (!wasInv) E.issueInvoice(j);
      const due = E.jobDue(j); let paid = 0, how;
      const later = x.pay_later || (x.method && E.isCreditM(x.method));
      if (later) { if (!j.credit) { j.credit = E.now(); E.logJ(j, 'On credit (to pay later) · due ' + E.f3(due)); E.audit('pay', 'On credit · invoice #' + j.inv.no + ' · ' + E.f3(due)); } how = 'pay later'; }
      else if (due > 0.0005) {
        const m = methods.find(mm => String(mm).toLowerCase() === String(x.method || '').toLowerCase() && !E.isCreditM(mm));
        if (!m) throw new Say('#' + j.no + ': say how it was paid — one of ' + methods.filter(mm => !E.isCreditM(mm)).join(', ') + ', or pay_later.');
        paid = x.amount != null ? Math.round(x.amount * 1000) / 1000 : due;
        if (paid > due + 0.0005) throw new Say('#' + j.no + ': ' + E.f3(paid) + ' is more than what is due (' + E.f3(due) + ').');
        j.pays = j.pays || []; j.pays.push({ m, amt: paid, t: E.now(), by: E.S.user.name });
        E.audit('pay', 'Payment ' + E.f3(paid) + ' ' + m + ' · invoice #' + j.inv.no); E.logJ(j, 'Paid ' + E.f3(paid) + ' · ' + m); how = m;
      } else how = 'already paid';
      E.closeJob(j);
      const T = E.jobTotals(j);
      return { job_no: j.no, car: carTxt(E, j), customer: custTxt(E, j), invoice_no: j.inv.no, new_invoice: !wasInv || undefined, total: T.total, paid_now: paid, how, still_due: E.jobDue(j), stage: STG[j.stage] };
    });
    return { action: 'close / pay', jobs: res, total_taken_now: f3(res.reduce((s, r) => s + r.paid_now, 0)) };
  }));

  server.registerTool('move_car', {
    title: 'Move a car to another customer',
    description: 'Fix a car that is under the wrong customer (or was sold): the car, its job cards and its service reminders go to another customer that ALREADY exists in ShopFlo (no new customer is made). ' +
      'By default ALL its job cards move, old invoices too (the car was under the wrong name). keep_old_visits=true does what the tablet\'s «Move car» does: closed/invoiced visits stay with the old customer, only open jobs and reminders move. ' +
      'Nothing is deleted and no money changes; a debt on a moved invoice moves with it. Find the car by plate, or by car_id (if a plate or customer matches more than one car, you get a list with car_id). ' +
      'Find the new customer by to_phone, to_customer (name) or to_customer_id. Two steps: preview, then confirm_token after the owner says yes.',
    inputSchema: { plate: z.string().optional(), car_id: z.string().optional(), from_customer: z.string().optional().describe('Name or phone of the customer the car is under now (to find a car with no plate)'),
      to_phone: z.string().optional(), to_customer: z.string().optional().describe('Name of the customer to move the car to'), to_customer_id: z.string().optional(),
      keep_old_visits: z.boolean().optional(), confirm_token: TOKEN },
    annotations: { title: 'Move a car to another customer', ...W }
  }, wrap('move_car', (E, a) => {
    const fromC = !a.car_id && !nPlate(a.plate) && a.from_customer ? findCust(E, nDig(a.from_customer).length >= 7 ? { phone: a.from_customer } : { name: a.from_customer }, 'customer the car is under now') : null;
    const v = findCar(E, { id: a.car_id, plate: a.plate, cust: fromC });
    const from = E.DB.customers.find(c => c.id === v.cust) || {};
    const to = findCust(E, { id: a.to_customer_id, phone: a.to_phone, name: a.to_customer }, 'new customer');
    if (to.id === v.cust) throw new Say('The car is already under ' + (to.name || 'this customer') + '.');
    if (E.isWalk(to)) throw new Say('Will not move a car to Walk-in. Pick the real customer.');
    const moved = [], stay = [];
    E.DB.jobs.filter(j => j.veh === v.id && !j.deleted).sort((x, y) => (+x.no || 0) - (+y.no || 0)).forEach(j => {
      if (a.keep_old_visits && E.isInvoiced(j)) { stay.push(jobRowW(E, j)); return; }
      if (j.cust !== to.id) { const was = (E.DB.customers.find(c => c.id === j.cust) || {}).name || ''; j.cust = to.id; E.logJ(j, 'Customer ' + was + ' → ' + (to.name || '')); }
      moved.push(jobRowW(E, j));
    });
    let rem = 0; (E.DB.reminders || []).filter(r => r.veh === v.id && r.cust !== to.id && (!r.sent || !a.keep_old_visits)).forEach(r => { r.cust = to.id; rem++; });
    v.cust = to.id;
    E.audit('customer', 'Car ' + E.carName(v) + ' ' + (v.plate || '') + ' moved from ' + (from.name || '') + ' to ' + (to.name || '') + ' · ' + moved.length + ' job cards');
    const debt = f3(moved.reduce((s, x) => s + (x.due || 0), 0));
    return { action: 'move car', car: carRow(E, v), from: from.name || '', to: { customer: to.name || '', phone: to.phone || '' },
      job_cards_moved: moved, job_cards_staying_with_old_customer: stay.length ? stay : undefined, reminders_moved: rem, debt_moving_with_it: debt || undefined };
  }));

  server.registerTool('merge_cars', {
    title: 'Merge a car entered twice',
    description: 'The same car was entered twice: every job card (open and invoiced — invoice numbers, money and stock do not change) and every reminder of the duplicate car_id moves to the car kept (into_car_id), ' +
      'empty details of the kept car (plate, VIN, engine, km, photos) are filled from the duplicate, and then the duplicate car record is removed. The kept car stays with its own customer; moved jobs go to that customer. ' +
      'Refused if the two cars have different makes, different plates or different VINs. Get car_id values from move_car / this tool\'s list (give customer to list that customer\'s cars). Two steps: preview, then confirm_token after the owner says yes.',
    inputSchema: { car_id: z.string().optional().describe('The duplicate car — it is removed after its jobs move'), into_car_id: z.string().optional().describe('The car to keep'),
      customer: z.string().optional().describe('Name or phone: lists this customer\'s cars with car_id'), confirm_token: TOKEN },
    annotations: { title: 'Merge a car entered twice', ...W }
  }, wrap('merge_cars', (E, a, ctx) => {
    if (!a.car_id || !a.into_car_id) {
      const c = a.customer ? findCust(E, nDig(a.customer).length >= 7 ? { phone: a.customer } : { name: a.customer }, 'customer') : null;
      if (!c) throw new Say('Give car_id (the duplicate) and into_car_id (the car to keep), or customer to list the cars.');
      throw new Say('Pick the duplicate (car_id) and the car to keep (into_car_id)', { choices: E.DB.vehicles.filter(v => v.cust === c.id).map(v => carRow(E, v)) });
    }
    if (a.car_id === a.into_car_id) throw new Say('car_id and into_car_id are the same car.');
    const dup = findCar(E, { id: a.car_id, what: 'duplicate' }), keep = findCar(E, { id: a.into_car_id, what: 'car to keep' });
    if (normMake(dup.make) && normMake(keep.make) && normMake(dup.make) !== normMake(keep.make)) throw new Say('Different makes (' + dup.make + ' / ' + keep.make + ') — these are not the same car.');
    if (nPlate(dup.plate) && nPlate(keep.plate) && nPlate(dup.plate) !== nPlate(keep.plate)) throw new Say('Different plates (' + dup.plate + ' / ' + keep.plate + ') — these are not the same car.');
    const vin = x => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (vin(dup.vin) && vin(keep.vin) && vin(dup.vin) !== vin(keep.vin)) throw new Say('Different VINs — these are not the same car.');
    const before = carRow(E, dup), kept0 = carRow(E, keep);
    const to = E.DB.customers.find(c => c.id === keep.cust) || {};
    const moved = [];
    E.DB.jobs.filter(j => j.veh === dup.id).sort((x, y) => (+x.no || 0) - (+y.no || 0)).forEach(j => {
      j.veh = keep.id; if (j.cust !== keep.cust) j.cust = keep.cust;
      E.logJ(j, 'Car ' + carLabel(E, dup) + ' (entered twice) → ' + carLabel(E, keep)); if (!j.deleted) moved.push(jobRowW(E, j));
    });
    let rem = 0; (E.DB.reminders || []).filter(r => r.veh === dup.id).forEach(r => { r.veh = keep.id; r.cust = keep.cust; rem++; });
    /* one open reminder of each kind per car, like the app keeps it: the newest due date wins */
    const open = (E.DB.reminders || []).filter(r => r.veh === keep.id && !r.sent), drop = new Set();
    open.forEach(r => { const best = open.filter(x => x.kind === r.kind).sort((x, y) => (+y.due || 0) - (+x.due || 0))[0]; if (best !== r) drop.add(r); });
    if (drop.size) E.DB.reminders = E.DB.reminders.filter(r => !drop.has(r));
    const filled = [];
    for (const k of ['plate', 'vin', 'engine', 'size']) if (!keep[k] && dup[k]) { keep[k] = dup[k]; filled.push(k); }
    if ((+dup.km || 0) > (+keep.km || 0)) { keep.km = +dup.km; filled.push('km'); }
    if ((dup.ph || []).length) { keep.ph = [...new Set([...(keep.ph || []), ...dup.ph])]; filled.push('photos'); }
    const ix = E.DB.vehicles.indexOf(dup); if (ix < 0) throw new Say('Duplicate car not found.');
    E.DB.vehicles.splice(ix, 1); ctx.mayDelete.add('vehicles\u0001' + dup.id);
    E.audit('customer', 'Car ' + carLabel(E, dup) + ' (entered twice) merged into ' + carLabel(E, keep) + ' · ' + moved.length + ' job cards moved');
    return { action: 'merge cars', removed_duplicate: before, kept_car: { ...carRow(E, keep), before: kept0 }, customer_after: to.name || '',
      job_cards_moved: moved, reminders_moved: rem, duplicate_reminders_removed: drop.size || undefined, details_filled_from_duplicate: filled.length ? filled : undefined };
  }));
  require('./manage').register(server);
}
module.exports = { register, wrap, Say, W, TOKEN, findCust, findCar, carRow, custRow, f3, nPlate, nDig };
