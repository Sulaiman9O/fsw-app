/* Reading the rest of ShopFlo: supplier orders, suppliers, expenses, a part's history, the activity log and any other list.
   Owner sign-in only (costs and money). Nothing here writes, and PINs, passwords, keys and pictures never come out (view.js). */
const { z } = require('zod');
const D = require('./data');
const V = require('./view');
const { R3 } = D;
const out = o => ({ content: [{ type: 'text', text: JSON.stringify(o, null, 1) }] });
const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();
const nq = x => String(x == null ? '' : x).toLowerCase().replace(/[\s\-_.\/]+/g, '');
const limit = (dflt, max) => z.number().int().min(1).max(max).default(dflt);
const span = (from, to) => { if (!from && !to) return () => true; const a = from ? D.range(from)[0] : 0, b = to ? D.range(to)[1] : Infinity; return t => +t >= a && +t < b; };

/* expenses: the app's own rules (screens_admin.js expPays / expOwed) */
const expPays = e => Array.isArray(e.pays) ? e.pays : [{ amt: +e.amt || 0, m: e.cash === false ? 'Other' : 'Cash', t: e.t }];
const expPaid = e => R3(expPays(e).reduce((a, p) => a + (+p.amt || 0), 0));
const expOwed = e => Array.isArray(e.pays) ? Math.max(0, R3((+e.amt || 0) - expPaid(e))) : 0;

const LISTS = {   /* name → [ShopFlo list, what it is] */
  parts: ['parts', 'all stock parts'], services: ['services', 'services and prices'], packages: ['pkgs', 'packages'], canned_jobs: ['canned', 'saved sets of lines'], inspections: ['insp', 'inspection lists'],
  customers: ['customers', 'customers'], cars: ['vehicles', 'cars'], reminders: ['reminders', 'all service reminders'], suppliers: ['vendors', 'suppliers'], supplier_orders: ['pos', 'supplier orders'], expenses: ['expenses', 'expenses'],
  stock_counts: ['counts', 'shelf counts'], stock_moves: ['moves', 'every stock in and out'], daily_closes: ['closes', 'daily cash closes'], other_workshops_paid: ['outPaid', 'payments to other workshops'],
  messages: ['msglog', 'WhatsApp messages opened from the app'], my_lists: ['mlists', 'the lists he made'], service_groups: ['scats', 'service groups'], problems: ['bugs', 'problems reported from the app'],
  users: ['users', 'names, roles and permissions (never PINs)'], old_system: ['arc', 'archive of the previous system'], settings: [null, 'workshop settings'] };

function register(server) {
  const tool = (name, title, description, inputSchema, fn) => server.registerTool(name, { title, description, inputSchema, annotations: { title, ...RO } }, async a => out(await fn(a, await D.db())));

  tool('supplier_orders', 'Supplier orders (purchases)', 'Orders to suppliers, newest first: parts with ordered and received quantity and cost, and whether the order is open, partly received or received. Stock goes up only when an order is received. For a drum part the quantity is drums and the cost is one drum.',
    { status: z.enum(['all', 'not_received', 'received']).default('all'), order_no: z.number().int().optional(), supplier: z.string().optional(), part: z.string().optional().describe('Only orders with this part (name or number)'), from: date, to: date, limit: limit(20, 100) },
    async (a, d) => {
      const inR = span(a.from, a.to), pt = i => d.idx.parts.get(i.part) || i.np || {}, vn = o => (d.idx.vendors.get(o.vendor) || {}).name || '';
      const L = d.pos.filter(o => (a.order_no == null || +o.no === a.order_no) && (a.status === 'all' || (a.status === 'received') === (o.status === 'received')) && inR(o.t) && (!a.supplier || nq(vn(o)).includes(nq(a.supplier)))
        && (!a.part || (o.items || []).some(i => nq([pt(i).name, pt(i).num, ...(pt(i).codes || [])].join(' ')).includes(nq(a.part))))).sort((x, y) => y.t - x.t);
      return { count: L.length, shown: Math.min(a.limit, L.length), orders: L.slice(0, a.limit).map(o => ({ order_no: o.no, supplier: vn(o), status: { open: 'open', partial: 'partly received', received: 'received' }[o.status] || o.status, made: D.omanTime(o.t), by: o.by || undefined, received_at: o.rt ? D.omanTime(o.rt) : undefined,
        total_cost: R3((o.items || []).reduce((s, i) => s + (+i.q || 0) * (+i.cost || 0), 0)),
        items: (o.items || []).map(i => { const p = pt(i); return { part: p.name || '(deleted part)', number: p.num || '', ordered: +i.q || 0, received: +i.rec || 0, cost_each: R3(+i.cost || 0), drums: D.isDrum(p) || undefined, stock_now: d.idx.parts.has(i.part) ? +p.stock || 0 : undefined }; }) })) };
    });

  tool('suppliers', 'Suppliers', 'Suppliers with phone, sales rep, what they sell, delivery and payment terms, number of orders, last order, and what is still owed to them from expenses not paid yet.',
    { query: z.string().optional() },
    async (a, d) => {
      const L = d.vendors.filter(v => !a.query || nq([v.name, v.what, v.rep, v.phone].join(' ')).includes(nq(a.query)));
      return { count: L.length, suppliers: L.map(v => { const O = d.pos.filter(o => o.vendor === v.id), last = Math.max(0, ...O.map(o => +o.t || 0));
        return { name: v.name, phone: v.phone || undefined, sales_rep: v.rep || undefined, sells: v.what || undefined, delivery: v.del || undefined, payment_terms: v.pay || undefined, orders: O.length, last_order: last ? D.omanDate(last) : undefined,
          owed: R3(d.expenses.filter(e => e.vend === v.id).reduce((s, e) => s + expOwed(e), 0)) }; }) };
    });

  tool('list_expenses', 'Expenses', 'Expenses between from and to (Oman dates, inclusive; default this month), newest first, with totals by category and what is not paid yet. unpaid_only: everything still owed at any date. Parts bought for stock are supplier orders, not expenses. expense_id is for save_expense.',
    { from: date, to: date, category: z.string().optional(), supplier: z.string().optional(), unpaid_only: z.boolean().default(false), limit: limit(60, 300) },
    async (a, d) => {
      const from = a.from || (a.to || a.unpaid_only ? undefined : D.today().slice(0, 8) + '01'), inR = span(from, a.to), sup = e => (d.idx.vendors.get(e.vend) || {}).name || e.vname || '';
      const L = d.expenses.filter(e => inR(e.t) && (!a.unpaid_only || expOwed(e) > 0) && (!a.category || nq(e.cat).includes(nq(a.category))) && (!a.supplier || nq(sup(e)).includes(nq(a.supplier)))).sort((x, y) => y.t - x.t);
      const by = {}; L.forEach(e => by[e.cat] = R3((by[e.cat] || 0) + (+e.amt || 0)));
      return { from, to: a.to, count: L.length, shown: Math.min(a.limit, L.length), total: R3(L.reduce((s, e) => s + (+e.amt || 0), 0)), still_owed: R3(L.reduce((s, e) => s + expOwed(e), 0)), by_category: by, categories: d.kv.ecats,
        expenses: L.slice(0, a.limit).map(e => ({ expense_id: e.id, date: D.omanDate(e.t), category: e.cat, amount: R3(+e.amt || 0), supplier: sup(e) || undefined, note: e.note || undefined, every_month: !!e.monthly || undefined, by: e.by || undefined,
          paid: expPays(e).map(p => ({ method: p.m === 'Own' ? 'Own pocket' : p.m, amount: R3(+p.amt || 0), date: D.omanDate(p.t) })), owed: expOwed(e) || undefined, receipt_photos: (e.ph || []).length || undefined })) };
    });

  tool('part_history', 'History of a part', 'Why a part\'s stock is what it is: every in and out (invoice, supplier order, count, change by hand) with the balance after it, the shelf counts, and the supplier orders it is in. Give a part number or name that matches one part.',
    { part: z.string().min(2), limit: limit(40, 300) },
    async (a, d) => {
      const q = nq(a.part), all = d.parts.filter(p => !/DUPLICATE/i.test(p.name || '')), ex = all.filter(p => [p.num, p.name, ...(p.codes || [])].some(c => nq(c) === q));
      const L = ex.length ? ex : all.filter(p => nq([p.name, p.num, ...(p.codes || [])].join(' ')).includes(q));
      if (L.length !== 1) return { found: L.length, problem: L.length ? 'More than one part matches — say which one' : 'No stock part matches', choices: L.slice(0, 15).map(p => ({ name: p.name, number: p.num || '', stock: +p.stock || 0 })) };
      const p = L[0], [mv, ct] = await Promise.all([D.list('moves'), D.list('counts')]); const M = mv.filter(x => x.part === p.id).sort((x, y) => y.t - x.t);
      return { part: p.name, number: p.num || '', stock: +p.stock || 0, ...D.partLinks(d, p), moves: M.length,
        history: M.slice(0, a.limit).map(x => ({ at: D.omanTime(x.t), change: x.q, why: x.why, left: x.bal, by: x.by || undefined })),
        counts: ct.filter(x => x.part === p.id).sort((x, y) => y.t - x.t).slice(0, 20).map(x => ({ at: D.omanTime(x.t), counted: x.counted, system_said: x.sys, by: x.by, stock_corrected: !!x.adj || Math.abs(x.counted - x.sys) < 0.0005 })),
        supplier_orders: d.pos.flatMap(o => (o.items || []).filter(i => i.part === p.id).map(i => ({ order_no: o.no, supplier: (d.idx.vendors.get(o.vendor) || {}).name || '', date: D.omanDate(o.t), status: o.status, ordered: +i.q || 0, received: +i.rec || 0, cost_each: R3(+i.cost || 0) }))) };
    });

  tool('activity_log', 'Activity log', 'Who did what and when (the app keeps the last 5,000 lines): prices, discounts, stock, payments, returns, deletes, logins, orders. Newest first. Changes inside one job card are in get_job.',
    { from: date, to: date, type: z.string().optional().describe('e.g. price, stock, delete, discount, pay, return, invoice, order, user, login'), user: z.string().optional(), text: z.string().optional(), limit: limit(60, 500) },
    async a => {
      const inR = span(a.from, a.to), A = await D.list('audit');
      const L = A.filter(x => inR(x.t) && (!a.type || x.a === a.type) && (!a.user || nq(x.u).includes(nq(a.user))) && (!a.text || nq(x.d).includes(nq(a.text)))).sort((x, y) => y.t - x.t);
      return { count: L.length, shown: Math.min(a.limit, L.length), types: [...new Set(A.map(x => x.a))], log: L.slice(0, a.limit).map(x => ({ at: D.omanTime(x.t), who: x.u, type: x.a, what: x.d })) };
    });

  tool('shopflo_records', 'Any list in ShopFlo', 'Reads any other list as ShopFlo keeps it, newest first, with search and pages: ' + Object.entries(LISTS).map(([k, [, t]]) => k + ' (' + t + ')').join(', ') + '. Use the special tools first (jobs, invoices, find_part, supplier_orders, list_expenses, part_history …). PINs, passwords and pictures are never shown.',
    { list: z.enum(Object.keys(LISTS)), query: z.string().optional().describe('Text to look for anywhere in the record'), from: date, to: date, offset: z.number().int().min(0).default(0), limit: limit(30, 200) },
    async (a, d) => {
      const ref = V.refs(d);
      if (a.list === 'settings') return { settings: V.clean(d.kv, ref) };
      let R = await D.list(LISTS[a.list][0]); const inR = span(a.from, a.to); if (a.from || a.to) R = R.filter(x => inR(x.t));
      let S = R.map(x => a.list === 'users' ? { name: x.name, role: x.role, language: x.lang, permissions_changed: x.perm } : x);
      if (a.list !== 'users') S = S.slice().sort((x, y) => (+y.t || 0) - (+x.t || 0));
      if (a.query) { const w = a.query.trim().split(/\s+/).map(nq); S = S.filter(x => { const t = nq(JSON.stringify(V.clean(x, ref))); return w.every(y => t.includes(y)); }); }
      return { list: a.list, count: S.length, from_number: a.offset + 1, shown: Math.max(0, Math.min(a.limit, S.length - a.offset)),
        stock_value: a.list === 'parts' ? { at_cost: R3(S.reduce((s, p) => s + Math.max(0, +p.stock || 0) * (+p.cost || 0), 0)), at_sell_price: R3(S.reduce((s, p) => s + Math.max(0, +p.stock || 0) * (+p.price || 0), 0)) } : undefined,
        records: S.slice(a.offset, a.offset + a.limit).map(x => V.clean(x, ref)) };
    });
}
module.exports = { register, expPays, expOwed };
