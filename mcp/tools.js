/* The connector's reading tools (the rest of ShopFlo is in records.js). Each returns short JSON text that Claude can read and summarise. */
const { z } = require('zod');
const D = require('./data');

const money = x => Math.round((+x || 0) * 1000) / 1000;
function carOf(d, j) { const v = d.idx.vehicles.get(j.veh) || {}; return { car: [v.make, v.model, v.year].filter(Boolean).join(' '), plate: v.plate || '' }; }
function custOf(d, j) { const c = d.idx.customers.get(j.cust) || {}; return { customer: c.name || '', phone: c.phone || '' }; }
function jobRow(d, j) {
  const T = D.jobTotals(j);
  return { job_no: j.no, stage: D.STAGE[j.stage] || j.stage, opened: D.omanTime(j.t), ...carOf(d, j), ...custOf(d, j), km: j.km || null,
    total: T.total, invoice_no: D.isInvoiced(j) ? j.inv.no : null, invoiced_at: D.isInvoiced(j) ? D.omanTime(j.inv.t) : null,
    paid: T.paid, due: D.jobDue(j), returned: !!j.returned || undefined };
}
const out = o => ({ content: [{ type: 'text', text: JSON.stringify(o, null, 1) }] });
const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();

const drum = (d, p) => { if (!D.isDrum(p)) return {}; const n = D.drumDays(d, p); return { drum_litres: +p.drumL, full_drums_in_store: +p.store || 0, days_left: isFinite(n) ? Math.max(0, Math.floor(n)) : undefined }; };

function register(server, opts = {}) {
  const owner = !!opts.owner;   /* cost and profit: owner sign-in only, never the read-only one */
  server.registerTool('list_jobs', {
    title: 'Job cards',
    description: 'Job cards of the workshop. stage: open (New+Working+Ready), new, working, ready, done, estimate, not_closed (Working/Ready with lines but no invoice — not counted in sales yet), all. ' +
      'from/to are dates in Oman time (YYYY-MM-DD) on the day the job was opened; without dates: open jobs any day, other stages the last 7 days.',
    inputSchema: { stage: z.enum(['open', 'new', 'working', 'ready', 'done', 'estimate', 'not_closed', 'all']).default('open'), from: date, to: date, limit: z.number().int().min(1).max(200).default(50) },
    annotations: { title: 'Job cards', ...RO }
  }, async ({ stage, from, to, limit }) => {
    const d = await D.db();
    const map = { new: ['new'], working: ['work'], ready: ['ready'], done: ['done'], estimate: ['estimate'], open: ['new', 'work', 'ready'], not_closed: ['work', 'ready'] };
    let js = d.jobs.filter(j => stage === 'all' || (map[stage] || []).includes(j.stage));
    if (stage === 'not_closed') js = js.filter(j => !D.isInvoiced(j) && (j.items || []).length);
    if (from || to) { const [a, b] = D.range(from, to); js = js.filter(j => j.t >= a && j.t < b); }
    else if (!['open', 'not_closed', 'new', 'working', 'ready'].includes(stage)) { const a = Date.now() - 7 * 864e5; js = js.filter(j => j.t >= a); }
    js.sort((a, b) => b.t - a.t);
    return out({ count: js.length, shown: Math.min(limit, js.length), currency: d.ws.currency || 'OMR', jobs: js.slice(0, limit).map(j => jobRow(d, j)) });
  });

  server.registerTool('get_job', {
    title: 'One job card in full',
    description: 'Everything on one job card: lines (services/parts with qty and price), discount, payments, notes and the latest history. Give job_no or invoice_no.' +
      (owner ? ' Owner: each line also has unit_cost (the cost saved on the invoice, not today\'s price) and line_profit; «profit» at the end has parts cost, parts profit, labour, discount and net_profit (= labour + parts sold − parts cost − discount − outside work). «تكلفة ناقصة» = a line with no cost recorded.' : ''),
    inputSchema: { job_no: z.number().int().optional(), invoice_no: z.number().int().optional() },
    annotations: { title: 'One job card', ...RO }
  }, async ({ job_no, invoice_no }) => {
    const d = await D.db();
    const j = d.jobs.find(x => (job_no != null && +x.no === job_no) || (invoice_no != null && x.inv && +x.inv.no === invoice_no));
    if (!j) return out({ found: false });
    const T = D.jobTotals(j), P = owner ? D.jobProfit(j) : null;
    return out({ ...jobRow(d, j), notes: j.notes || '',
      lines: (j.items || []).map((i, k) => ({ line: k + 1, pending_approval: !!i.pend || undefined, type: i.k === 'pkg' ? 'package' : i.k === 'part' ? 'part' : 'service', in_package: !!(i.inPkg || i.pkgx) || undefined, name: i.d, qty: +i.q || 0, unit: i.u || '', price: money(i.p), amount: money((+i.q || 0) * (+i.p || 0)), customer_part: !!i.custPart || undefined, outside: !!(i.outside || (i.out && i.out.who)) || undefined, ...(P && P.lines[k] || {}) })),
      parts: T.parts, labour: T.labour, discount: T.disc, total: T.total,
      profit: P ? { ...P.sum, counted: D.isInvoiced(j) ? undefined : 'not invoiced yet — not in sales' } : undefined,
      payments: (j.pays || []).map(p => ({ method: p.m, amount: money(p.amt), at: D.omanTime(p.t), refund: !!p.refund || undefined })),
      history: (j.log || []).slice(-12).map(l => D.omanTime(l[0]) + ' ' + l[1]) });
  });

  server.registerTool('sales_summary', {
    title: 'Sales for a day or period',
    description: 'Totals for invoices made between from and to (Oman dates, inclusive; default today), the same numbers as the app\'s Money/Reports screens: invoices, sales, ' + (owner ? 'cost, profit, ' : '') + 'labour, parts, money collected by method, expenses.',
    inputSchema: { from: date, to: date },
    annotations: { title: 'Sales summary', ...RO }
  }, async ({ from, to }) => {
    const d = await D.db(); const [a, b] = D.range(from, to);
    const inv = d.jobs.filter(j => D.isInvoiced(j) && j.inv.t >= a && j.inv.t < b); const T = inv.map(D.jobTotals);
    const pays = d.jobs.flatMap(j => (j.pays || []).filter(p => p.t >= a && p.t < b && !D.isCreditM(p.m)));
    const sum = k => money(T.reduce((s, t) => s + t[k], 0));
    const byM = {}; pays.forEach(p => byM[p.m] = money((byM[p.m] || 0) + (+p.amt || 0)));
    return out({ from: from || D.today(), to: to || from || D.today(), currency: d.ws.currency || 'OMR', invoices: inv.length,
      sales: sum('sales'), ...(owner ? { cost: sum('cost'), profit: sum('profit'), invoices_missing_cost: inv.filter(j => D.jobProfit(j).missing).map(j => j.inv.no) } : {}), labour: sum('labour'), parts: sum('parts'),
      collected: money(pays.reduce((s, p) => s + (+p.amt || 0), 0)), collected_by_method: byM,
      expenses: money(d.expenses.filter(e => e.t >= a && e.t < b).reduce((s, e) => s + (+e.amt || 0), 0)),
      unpaid_from_these: money(inv.reduce((s, j) => s + D.jobDue(j), 0)) });
  });

  server.registerTool('list_invoices', {
    title: 'Invoices',
    description: 'Invoices made between from and to (Oman dates, inclusive; default today). unpaid_only: only the ones with money still due. For all customer debts at any date use list_debts.' +
      (owner ? ' Owner: each invoice has parts_cost and net_profit; their sum = sales_summary profit for the same days.' : ''),
    inputSchema: { from: date, to: date, unpaid_only: z.boolean().default(false), limit: z.number().int().min(1).max(300).default(100) },
    annotations: { title: 'Invoices', ...RO }
  }, async ({ from, to, unpaid_only, limit }) => {
    const d = await D.db(); const [a, b] = D.range(from, to);
    let js = d.jobs.filter(j => D.isInvoiced(j) && j.inv.t >= a && j.inv.t < b); if (unpaid_only) js = js.filter(j => D.jobDue(j) > 0);
    js.sort((x, y) => x.inv.t - y.inv.t);
    const row = j => { const r = jobRow(d, j); if (!owner) return r; const P = D.jobProfit(j).sum; return { ...r, parts_cost: P.parts_cost, net_profit: P.net_profit, cost_missing: P.cost_missing }; };
    const o = { count: js.length, total: money(js.reduce((s, j) => s + D.jobTotals(j).total, 0)) };
    if (owner) o.net_profit = money(js.reduce((s, j) => s + D.jobTotals(j).profit, 0));
    return out({ ...o, currency: d.ws.currency || 'OMR', invoices: js.slice(0, limit).map(row) });
  });

  server.registerTool('list_debts', {
    title: 'Customer debts',
    description: 'Every invoice with money still owed (any date), oldest first, with the total — the app\'s «Due from customers».',
    inputSchema: {},
    annotations: { title: 'Customer debts', ...RO }
  }, async () => {
    const d = await D.db();
    const js = d.jobs.filter(j => D.jobDue(j) > 0).sort((a, b) => a.inv.t - b.inv.t);
    return out({ count: js.length, total_due: money(js.reduce((s, j) => s + D.jobDue(j), 0)), currency: d.ws.currency || 'OMR',
      debts: js.map(j => ({ ...jobRow(d, j), days: Math.floor((Date.now() - j.inv.t) / 864e5) })) });
  });

  server.registerTool('open_estimates', {
    title: 'Open estimates',
    description: 'Estimates (quotes) not yet turned into a job, newest first. days: only those from the last N days (default all).',
    inputSchema: { days: z.number().int().min(1).max(3650).optional() },
    annotations: { title: 'Open estimates', ...RO }
  }, async ({ days }) => {
    const d = await D.db(); let js = d.jobs.filter(j => j.stage === 'estimate');
    if (days) { const a = Date.now() - days * 864e5; js = js.filter(j => j.t >= a); }
    js.sort((a, b) => b.t - a.t);
    return out({ count: js.length, total: money(js.reduce((s, j) => s + D.jobTotals(j).total, 0)), estimates: js.map(j => ({ ...jobRow(d, j), lines: (j.items || []).length })) });
  });

  server.registerTool('find_customer_or_car', {
    title: 'Find a customer or car',
    description: 'Search by plate number (spaces and letters case don\'t matter), phone (any 4+ digits), customer name or VIN. Returns matching customers with their cars and their last 5 jobs.',
    inputSchema: { query: z.string().min(2) },
    annotations: { title: 'Find customer or car', ...RO }
  }, async ({ query }) => {
    const d = await D.db(); const q = query.trim(), qp = D.normPlate(q), qd = D.digits(q), ql = q.toLowerCase();
    const cars = d.vehicles.filter(v => (qp.length >= 2 && D.normPlate(v.plate).includes(qp)) || (q.length >= 6 && String(v.vin || '').toUpperCase().includes(q.toUpperCase())));
    const custIds = new Set(cars.map(v => v.cust));
    d.customers.forEach(c => { if ((qd.length >= 4 && D.digits(c.phone).includes(qd)) || (ql.length >= 2 && String(c.name || '').toLowerCase().includes(ql))) custIds.add(c.id); });
    const res = [...custIds].slice(0, 15).map(id => {
      const c = d.idx.customers.get(id) || {}; const myCars = d.vehicles.filter(v => v.cust === id);
      const jobs = d.jobs.filter(j => j.cust === id).sort((a, b) => b.t - a.t).slice(0, 5).map(j => jobRow(d, j));
      return { customer: c.name || '', phone: c.phone || '', since: D.omanDate(c.t), notes: c.notes || undefined,
        cars: myCars.map(v => ({ car: [v.make, v.model, v.year].filter(Boolean).join(' '), plate: v.plate || '', vin: v.vin || '', km: v.km || null })),
        owes: Math.round(d.jobs.filter(j => j.cust === id).reduce((s, j) => s + D.jobDue(j), 0) * 1000) / 1000, last_jobs: jobs };
    });
    return out({ count: res.length, results: res });
  });

  server.registerTool('low_stock', {
    title: 'Stock running low',
    description: 'What to order, by the same rule as the app\'s «To order»: parts at or below their reorder level, oil drums that will not last. A part replaced by a new factory number is not ordered: it is listed apart in replaced_not_ordered. Also any part with stock below zero (sold before it was received in the app). For the stock of any other part use find_part.',
    inputSchema: {},
    annotations: { title: 'Low stock', ...RO }
  }, async () => {
    const d = await D.db();
    const row = p => ({ name: p.name, number: p.num || '', stock: +p.stock || 0, reorder_at: +p.reorder || 0, unit: p.unit || '', category: p.cat || '', ...drum(d, p), ...D.partLinks(d, p) });
    const low = d.parts.filter(p => D.isLow(d, p) && !/DUPLICATE/i.test(p.name));
    const old = d.parts.filter(p => p.replacedBy && !D.isDrum(p) && D.atReorder(p) && !/DUPLICATE/i.test(p.name));
    const neg = d.parts.filter(p => (+p.stock || 0) < 0 && !/DUPLICATE/i.test(p.name));
    return out({ low_count: low.length, low: low.sort((a, b) => (a.stock - a.reorder) - (b.stock - b.reorder)).map(row), replaced_not_ordered: old.map(row), below_zero: neg.map(row),
      note: 'ShopFlo has no separate appointments; parts with no reorder level set are never «low».' });
  });

  server.registerTool('find_part', {
    title: 'Find a part (price and stock)',
    description: 'Look up stock parts by name, part number, other codes or shelf place (spaces, dashes and letter case don\'t matter; several words must all match). ' +
      'Each part: sell price, stock on the shelf, unit, reorder level, the last time it was sold on an invoice, and its links to other parts, each with its stock: replaced_by = the new factory number of this part (the old one is not ordered any more), replaces = its old numbers, other_brands = alternatives of another brand (both still ordered). No such field = no such link is recorded in ShopFlo.' +
      (owner ? ' Owner: also cost (the app\'s cost for the part today — the average after receiving orders), margin per unit, and the cost from each supplier with its date.' : ''),
    inputSchema: { query: z.string().min(2), limit: z.number().int().min(1).max(50).default(15) },
    annotations: { title: 'Find a part', ...RO }
  }, async ({ query, limit }) => {
    const d = await D.db(); const nq = x => String(x || '').toLowerCase().replace(/[\s\-_.\/]+/g, '');
    const words = query.trim().split(/\s+/).map(nq).filter(Boolean), whole = nq(query);
    const text = p => nq([p.name, p.num, ...(p.codes || []), p.loc, p.cat].join(' '));
    const L = d.parts.filter(p => !/DUPLICATE/i.test(p.name || '')).filter(p => { const t = text(p); return t.includes(whole) || words.every(w => t.includes(w)); });
    const exact = p => [p.num, ...(p.codes || [])].some(c => nq(c) === whole) ? 0 : 1;
    L.sort((a, b) => exact(a) - exact(b) || String(a.name).localeCompare(String(b.name)));
    /* last sale: the newest invoiced line pointing at this part */
    const last = new Map();
    for (const j of d.jobs) { if (!D.isInvoiced(j)) continue; for (const it of j.items || []) { if (it.k !== 'part' || !it.ref) continue; const o = last.get(it.ref); if (!o || j.inv.t > o.j.inv.t) last.set(it.ref, { j, it }); } }
    const row = p => {
      const r = { name: p.name || '', number: p.num || '', other_codes: (p.codes || []).length ? p.codes : undefined, category: p.cat || '', stock: +p.stock || 0, unit: p.unit || '',
        place: p.loc || undefined, sell_price: money(p.price), reorder_at: +p.reorder || undefined, fits: p.fits || undefined, ...drum(d, p), ...D.partLinks(d, p) };
      if (owner) {
        const c = +p.cost || 0; r.cost = c > 0 ? money(c) : D.NO_COST; if (c > 0 && +p.price > 0) r.margin = money(p.price - c);
        const vp = Object.entries(p.vprices || {}).map(([id, x]) => ({ supplier: (d.idx.vendors && d.idx.vendors.get(id) || {}).name || id, cost: money(x.cost), at: D.omanDate(x.t) })).sort((a, b) => String(b.at).localeCompare(String(a.at)));
        if (vp.length) r.supplier_costs = vp;
      }
      const ls = last.get(p.id); if (ls) r.last_sold = { invoice_no: ls.j.inv.no, job_no: ls.j.no, at: D.omanDate(ls.j.inv.t), qty: +ls.it.q || 0, price: money(ls.it.p), ...(owner && +ls.it.cost > 0 ? { cost_on_that_invoice: money(ls.it.cost) } : {}) };
      return r;
    };
    return out({ count: L.length, shown: Math.min(limit, L.length), currency: d.ws.currency || 'OMR', parts: L.slice(0, limit).map(row),
      note: L.length ? undefined : 'No stock part matches. A part bought only for one job (not in stock) is only on that job card: use get_job.' });
  });

  server.registerTool('service_reminders', {
    title: 'Service reminders due',
    description: 'Service reminders (oil change etc.) that are due — ShopFlo has no appointment book; these are the cars expected back. days_ahead: how far ahead (default 7, the app\'s list); also overdue up to 31 days, not yet sent.',
    inputSchema: { days_ahead: z.number().int().min(0).max(90).default(7) },
    annotations: { title: 'Service reminders', ...RO }
  }, async ({ days_ahead }) => {
    const d = await D.db(); const t = Date.now(), Dd = 864e5;
    const rs = d.reminders.filter(r => !r.sent && r.due <= t + days_ahead * Dd && r.due >= t - 31 * Dd).sort((a, b) => a.due - b.due);
    const name = r => r.kind === 'oil' ? 'Engine oil change' : r.kind === 'gear' ? 'Gearbox oil' : (r.name || r.kind);
    return out({ count: rs.length, reminders: rs.map(r => { const v = d.idx.vehicles.get(r.veh) || {}, c = d.idx.customers.get(r.cust) || {};
      return { what: name(r), due: D.omanDate(r.due), due_km: r.dueKm || null, overdue: r.due < t || undefined, car: [v.make, v.model, v.year].filter(Boolean).join(' '), plate: v.plate || '', customer: c.name || '', phone: c.phone || '' }; }) });
  });
  if (owner) require('./records').register(server);   /* costs, expenses, activity log: owner only */
}
module.exports = { register };
