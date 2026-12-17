/* Write tools: open a job, change a job, close it / take payment.
   Every change runs the app's own code (engine.js) and has TWO steps, enforced here, not left to Claude:
     1. without confirm_token → nothing is written; the tool returns a preview and a confirm_token (15 minutes).
     2. with that token and the SAME arguments → written in one Firestore transaction.
   If the job changed in the meantime (someone on the tablet), the new result is compared with the preview; if it
   differs, nothing is written and a new preview is returned. Nothing is ever deleted (except old service reminders
   the app replaces itself), and stock is never edited by hand: it only moves the way the app moves it when a job is
   closed or a closed job is changed. Every change is written in the job history as «… · Claude». */
const { z } = require('zod');
const crypto = require('crypto');
const D = require('./data');
const eng = require('./engine');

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
const LISTS = ['jobs', 'customers', 'vehicles', 'parts', 'services', 'reminders'];
async function snapshotData(fresh) { if (fresh) D.forget(); const d = await D.db(); const o = Object.assign({}, d.kv); for (const k of LISTS) o[k] = d[k]; o.ws = d.ws; return o; }

/* ---------- helpers inside the app ---------- */
const nPlate = s => String(s || '').toUpperCase().replace(/[^A-Z0-9؀-ۿ]/g, '');
const nDig = s => String(s || '').replace(/\D/g, '');
function jobByNo(E, no) { const j = E.DB.jobs.find(x => +x.no === +no && !x.deleted); if (!j) throw new Say('No job card #' + no); return j; }
function carTxt(E, j) { const v = E.vehOf(j) || {}; return [E.carName(v), v.plate].filter(Boolean).join(' · '); }
function custTxt(E, j) { const c = E.custOf(j) || {}; return c.name || 'Walk-in'; }
function linesOf(E, j) { return (j.items || []).map((i, k) => ({ line: k + 1, type: i.k === 'part' ? 'part' : 'service', name: i.d, qty: +i.q || 0, price: f3(i.p), amount: f3((+i.q || 0) * (+i.p || 0)), pending: !!i.pend || undefined })); }
const STG = { estimate: 'Estimate', new: 'New', work: 'Working', ready: 'Ready', done: 'Done' };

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
  type: z.enum(['service', 'part']).optional(), custom: z.boolean().optional().describe('true = a line not in the lists (then type and price are required)')
})).optional();
const editSchema = {
  add: addSchema,
  remove: z.array(z.number().int().positive()).optional().describe('Line numbers (from get_job) to take off'),
  change: z.array(z.object({ line: z.number().int().positive(), qty: z.number().positive().optional(), price: z.number().min(0).optional() })).optional(),
  discount: z.object({ amount: z.number().min(0).optional(), percent: z.number().min(0).max(100).optional(), on: z.enum(['all', 'labour']).optional(), remove: z.boolean().optional() }).optional(),
  km: z.number().int().min(0).optional(), notes: z.string().max(2000).optional(),
};
function applyEdits(E, j, a) {
  const v = E.vehOf(j) || {}; const who = E.S.user.name;
  if (a.remove && a.remove.length) {
    [...new Set(a.remove)].sort((x, y) => y - x).forEach(n => { const it = j.items[n - 1]; if (!it) throw new Say('No line ' + n + ' on #' + j.no); j.items.splice(n - 1, 1); E.logJ(j, 'Removed ' + it.d); });
  }
  (a.change || []).forEach(c => { const it = j.items[c.line - 1]; if (!it) throw new Say('No line ' + c.line + ' on #' + j.no);
    const was = (+it.q || 0) + ' × ' + E.f3(it.p); if (c.qty != null) it.q = c.qty; if (c.price != null) { it.p = c.price; it.lockP = true; }
    E.logJ(j, 'Changed ' + it.d + ' ' + was + ' → ' + (+it.q || 0) + ' × ' + E.f3(it.p)); });
  (a.add || []).forEach(x => {
    let it;
    if (x.custom) { if (!x.type || x.price == null) throw new Say('A custom line needs type (service/part) and price'); it = { k: x.type === 'part' ? 'part' : 'labour', d: x.item.trim(), q: x.qty || 1, u: '', p: x.price, by: who }; }
    else {
      const r = findItem(E, v, x.item, x.type);
      if (r.svc) { it = E.svcItem(r.svc, v); }
      else { const p = r.part; it = { k: 'part', ref: p.id, d: p.name, num: p.num, q: 1, u: p.unit === 'L' ? 'L' : '', p: +p.price || 0, cost: +p.cost || 0, by: who }; }
      if (x.qty) it.q = x.qty; if (x.price != null) { it.p = x.price; it.lockP = true; }
    }
    j.items.push(it); E.logJ(j, 'Added ' + it.d + ' ' + (+it.q || 0) + ' × ' + E.f3(it.p));
  });
  if (a.discount) { const d = a.discount;
    if (d.remove) { j.disc = 0; delete j.discPct; delete j.discOn; E.logJ(j, 'Discount removed'); }
    else { if (d.percent != null) { j.discPct = d.percent; j.disc = 0; } else if (d.amount != null) { j.disc = d.amount; delete j.discPct; } else throw new Say('Discount needs amount or percent');
      if (d.on === 'labour') j.discOn = 'labour'; else delete j.discOn;
      E.logJ(j, 'Discount ' + (d.percent != null ? d.percent + '%' : E.f3(d.amount)) + (d.on === 'labour' ? ' on labour' : '')); } }
  if (a.km != null) { j.km = a.km; E.logJ(j, 'Km → ' + a.km); }
  if (a.notes != null) { j.notes = a.notes; E.logJ(j, 'Notes changed'); }
}
function jobView(E, j) { const T = E.jobTotals(j); return { job_no: j.no, car: carTxt(E, j), customer: custTxt(E, j), stage: STG[j.stage] || j.stage, invoice_no: E.isInvoiced(j) ? j.inv.no : null,
  lines: linesOf(E, j), discount: T.disc, total: T.total, paid: T.paid, due: E.jobDue(j) || (E.isInvoiced(j) ? 0 : undefined) }; }
/* what must stay the same between preview and saving: everything except numbers the app hands out at saving time */
const core = v => { const c = JSON.parse(JSON.stringify(v)); const isNew = c.action === 'open job'; const strip = o => { if (o && typeof o === 'object') { delete o.invoice_no; delete o.job_no_new; if (isNew) delete o.job_no; Object.values(o).forEach(strip); } }; strip(c); return c; };
function stockLines(E, ops) {   /* which parts the app takes out / puts back, from the records it changed */
  return ops.filter(o => o.k.startsWith('parts\u0001') && o.v && o.was).map(o => { const a = JSON.parse(o.was), b = JSON.parse(o.v); return { part: b.name, change: f3((+b.stock || 0) - (+a.stock || 0)), stock_after: f3(b.stock) }; }).filter(x => x.change);
}

/* ---------- preview → confirm → one transaction ---------- */
async function act(tool, args, plan) {
  const { confirm_token, ...a } = args; const ah = hash([tool, a]);
  if (!confirm_token) {
    const data = await snapshotData(false);
    const r = await eng.run(data, E => plan(E, a)).catch(e => { throw e; }); r.close();
    const sum = { ...r.result, stock: stockLines(null, r.ops) };
    const token = signPv({ tool, ah, sh: hash(core(sum)), exp: Date.now() + 15 * 60e3 });
    return out({ preview: true, NOTHING_CHANGED_YET: 'Show this to the owner. Only if he says yes, call the same tool again with the same arguments plus confirm_token.', ...sum, confirm_token: token });
  }
  const pv = unsignPv(confirm_token);
  if (!pv || pv.tool !== tool || pv.ah !== ah) throw new Say('This approval does not match (expired, or the request changed). Make a new preview.');
  for (let tries = 0; tries < 4; tries++) {
    const data = await snapshotData(true);
    const r = await eng.run(data, E => plan(E, a));
    try {
      const sum = { ...r.result, stock: stockLines(null, r.ops) };
      if (hash(core(sum)) !== pv.sh) { const token = signPv({ tool, ah, sh: hash(core(sum)), exp: Date.now() + 15 * 60e3 });
        return out({ preview: true, CHANGED: 'The job changed since the preview (someone edited it on the tablet). Nothing was written. Show the new preview and ask again.', ...sum, confirm_token: token }); }
      const tx = await D.beginTx();
      const names = r.ops.map(o => D.docName(o.coll, o.k));
      const online = await D.txGet(names, tx);
      let moved = false; const writes = [];
      for (const o of r.ops) {
        const x = online[D.docName(o.coll, o.k)], sv = x && !x.del ? x.v : null;
        if (o.coll === 'kv') {   /* job/invoice counters must not have moved since we read them */
          const W = JSON.parse(o.was), S2 = sv ? JSON.parse(sv) : {}; if (+S2.nextInv !== +W.nextInv || +S2.nextJob !== +W.nextJob) { moved = true; break; }
        } else if (o.k.startsWith('jobs\u0001') && (sv || null) !== (o.was || null)) { moved = true; break; }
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
  catch (e) { if (e instanceof Say) return out({ done: false, problem: e.message, ...(e.extra || {}) }); console.error(e); return { isError: true, content: [{ type: 'text', text: 'Error: ' + e.message }] }; }
};
const W = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const TOKEN = z.string().optional().describe('Leave out the first time (you get a preview). After the owner approves the preview, call again with the same arguments plus this token.');

function register(server) {
  server.registerTool('open_job', {
    title: 'Open a job card',
    description: 'Open a new job card, like «New car in» on the tablet. Find the car by plate; for a car not in ShopFlo give new_car and the customer (phone finds an existing customer, otherwise customer_name makes a new one). Lines can be added at once (same as edit_job add). Two steps: preview, then confirm_token after the owner says yes.',
    inputSchema: { plate: z.string().optional(), phone: z.string().optional(), customer_name: z.string().optional(),
      new_car: z.object({ make: z.string(), model: z.string(), year: z.string().optional() }).optional(),
      km: z.number().int().min(0).optional(), notes: z.string().max(2000).optional(), add: addSchema, even_if_open: z.boolean().optional().describe('Open another job even if the car already has an open one'), confirm_token: TOKEN },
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
    applyEdits(E, j, { add: a.add });
    return { action: 'open job', new_customer: newCust || undefined, new_car: newCar || undefined, ...jobView(E, j), job_no_new: j.no };
  }));

  server.registerTool('edit_job', {
    title: 'Change a job card',
    description: 'Change one job card: add services/parts (e.g. an oil and its litres), take lines off, change qty or price, set or remove a discount (amount or %, on everything or labour only), km, notes, and stage to working/ready. A closed (invoiced) job can be changed too: it keeps its invoice number, stock moves by the difference only, and if the customer has now paid too much the app records the give-back. Two steps: preview, then confirm_token after the owner says yes.',
    inputSchema: { job_no: z.number().int(), ...editSchema, stage: z.enum(['working', 'ready']).optional(), confirm_token: TOKEN },
    annotations: { title: 'Change a job card', ...W }
  }, wrap('edit_job', (E, a) => {
    const j = jobByNo(E, a.job_no); const before = jobView(E, j);
    const re = E.isInvoiced(j), wasDone = j.stage === 'done'; if (re) E.reopenInvoice(j);
    applyEdits(E, j, a);
    if (a.stage) { if (re) throw new Say('A closed job has no working/ready stage.'); const s = a.stage === 'working' ? 'work' : 'ready'; if (j.stage !== s) { j.stage = s; E.logJ(j, STG[s]); } }
    /* a closed job whose car has already left stays done (more to pay = a debt), so its service reminder is made again */
    if (re) { E.issueInvoice(j); if (wasDone || E.jobDue(j) <= 0.0005) E.closeJob(j); }
    return { action: 'edit job', closed_job_edited: re || undefined, before: { lines: before.lines.length, total: before.total, due: before.due }, after: jobView(E, j) };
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
}
module.exports = { register };
