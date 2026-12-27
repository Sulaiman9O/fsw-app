/* Changing the rest of ShopFlo: parts and their stock, supplier orders, expenses, suppliers, customers, cars, service prices.
   Same two steps and the same transaction as write.js (preview → confirm_token). The app's own forms do the saving (engine.js form), and the
   preview lists every field that will change, read from the change itself (view.js diff).
   Not here on purpose: deleting, returning an invoice, users and PINs, settings. Those stay in the app. */
const { z } = require('zod');
const { wrap, Say, W, TOKEN, findCust, findCar, carRow, f3 } = require('./write');

const nq = x => String(x == null ? '' : x).toLowerCase().replace(/[\s\-_.\/]+/g, '');
const ACTOR = E => E.S.user.name;
const partShow = p => ({ name: p.name, number: p.num || '', stock: +p.stock || 0 });
/* exactly one part, by number (dashes don't matter), other code, or name */
function findPart(E, q) {
  const k = nq(q); if (!k) throw new Say('Which part? Give its number or name.');
  const all = E.DB.parts.filter(p => !/DUPLICATE/i.test(p.name || ''));
  let L = all.filter(p => [p.num, ...(p.codes || [])].some(c => nq(c) === k)); if (!L.length) L = all.filter(p => nq(p.name) === k);
  if (!L.length) { const w = String(q).trim().split(/\s+/).map(nq).filter(Boolean); L = all.filter(p => { const t = nq([p.name, p.num, ...(p.codes || [])].join(' ')); return w.every(x => t.includes(x)); }); }
  if (L.length === 1) return L[0];
  throw new Say(L.length ? '«' + q + '» matches more than one part — say which one' : 'No stock part matches «' + q + '». If it is new, add it with add_part.', L.length ? { choices: L.slice(0, 15).map(partShow) } : undefined);
}
function findVendor(E, q) {
  const k = nq(q), L0 = E.DB.vendors.filter(v => nq(v.name) === k), L = L0.length ? L0 : k ? E.DB.vendors.filter(v => nq(v.name).includes(k)) : [];
  if (L.length === 1) return L[0];
  throw new Say(L.length ? '«' + q + '» matches more than one supplier' : 'No supplier «' + q + '» in ShopFlo. Add it first with save_supplier.', { choices: (L.length ? L : E.DB.vendors).slice(0, 40).map(v => v.name) });
}
const some = (a, keys) => keys.some(k => a[k] != null);
const PART_FIELDS = { name: '#pn', number: '#pnum', sell_price: '#ppr', cost: '#pco', reorder_at: '#pro', place: '#ploc', fits: '#pfit' };
function link(f, id, kind) { if (!f.has('[data-akind="' + id + '"]')) f.type('#paltadd', id, 'change'); f.type('[data-akind="' + id + '"]', kind, 'change'); }
function partForm(E, ctx, p, a, links) {
  return ctx.form(() => E.partSheet(p), f => {
    const cat = p && p.cat;
    for (const [k, q] of Object.entries(PART_FIELDS)) if (a[k] != null) f.type(q, a[k]);
    if (a.category != null || cat) f.type('#pcat', a.category != null ? a.category : cat, a.category != null ? 'change' : undefined);
    if (a.unit != null) f.click('[data-u="' + a.unit + '"]');
    if (a.full_drums_in_store != null) { if (!f.has('#pbulk') || !f.get('#pbulk').checked) throw new Say('This part is not an oil drum in ShopFlo.'); f.type('#pdst', a.full_drums_in_store); }
    links.drop.forEach(x => { if (f.has('[data-ax="' + x.id + '"]')) f.click('[data-ax="' + x.id + '"]'); });
    links.add.forEach(([x, kind]) => link(f, x.id, kind));
    if (a.supplier_price) { if (!f.has('#pvv')) throw new Say('Prices per supplier are switched off in ShopFlo.'); f.type('#pvv', findVendor(E, a.supplier_price.supplier).id); f.type('#pvc', a.supplier_price.cost); }
  }, '#pok');
}
const PART_IN = {
  sell_price: z.number().min(0).optional(), cost: z.number().min(0).optional().describe('What we pay for one. Receiving an order changes it by itself (average); set it here only to correct it'),
  reorder_at: z.number().min(0).optional().describe('0 = never listed to order'), place: z.string().max(100).optional().describe('Shelf place'), fits: z.string().max(500).optional().describe('Cars it fits, comma between'),
  replaced_by: z.string().optional().describe('The new factory number of this part (it must be in ShopFlo): this old one is not ordered any more, its reorder level moves to the new one'),
  replaces: z.array(z.string()).optional().describe('Old factory numbers that this part replaces'), other_brands: z.array(z.string()).optional().describe('Same part of another brand; both are still ordered'),
  supplier_price: z.object({ supplier: z.string(), cost: z.number().positive() }).optional().describe('What one supplier asks for it, kept with today\'s date'),
};
function linksOf(E, a, self) {
  const add = []; const put = (q, kind) => { const x = findPart(E, q); if (self && x.id === self.id) throw new Say('A part cannot be linked to itself.'); if (add.some(y => y[0].id === x.id)) throw new Say('«' + x.name + '» is given twice in the links.'); add.push([x, kind]); };
  if (a.replaced_by) put(a.replaced_by, 'xnew'); (a.replaces || []).forEach(q => put(q, 'pnew')); (a.other_brands || []).forEach(q => put(q, 'brand'));
  const drop = (a.unlink || []).map(q => findPart(E, q)); if (drop.some(x => add.some(y => y[0].id === x.id))) throw new Say('The same part is in the links and in unlink.');
  return { add, drop };
}
const costNote = p => +p.cost > 0 && +p.price > 0 && +p.price < +p.cost ? ['«' + p.name + '» sells for less than its cost'] : [];

function twice(E, vendor, items, except) {   /* the same purchase entered twice puts the stock in twice */
  const ids = new Set(items.map(i => i.part)), warn = [];
  E.DB.pos.filter(o => o !== except && (o.items || []).some(i => ids.has(i.part))).forEach(o => {
    const same = o.vendor === vendor && items.every(i => (o.items || []).some(x => x.part === i.part && +x.q === +i.q));
    if (same && +o.t > Date.now() - 21 * 864e5) warn.push('Order #' + o.no + ' of ' + new Date(+o.t + 4 * 3600e3).toISOString().slice(0, 10) + ' has the same supplier, parts and quantities (' + (o.status === 'received' ? 'already received' : 'not received yet') + '). Is this the same purchase?');
    else if (o.vendor === vendor && o.status !== 'received') warn.push('Order #' + o.no + ' of this supplier is still waiting and has some of these parts. If this is that order, receive it with edit_order.');
  });
  return warn;
}
/* receive with the app's own «Receive order» form: qty and cost per line */
function receive(E, ctx, o, want) {
  const left = o.items.map((i, n) => ({ i, n, rest: Math.round(((+i.q || 0) - (+i.rec || 0)) * 100) / 100 })).filter(x => x.rest > 0);
  if (!left.length) throw new Say('Everything in order #' + o.no + ' is already received.');
  const all = want === true, by = new Map();
  if (!all) want.forEach(r => { const p = findPart(E, r.part), x = left.find(y => y.i.part === p.id); if (!x) throw new Say('«' + p.name + '» is not waiting in order #' + o.no + '.'); if (by.has(x)) throw new Say('«' + p.name + '» is given twice.'); if (r.qty != null && r.qty > x.rest + 0.0001) throw new Say('Only ' + x.rest + ' of «' + p.name + '» are still waiting in order #' + o.no + '.'); by.set(x, r); });
  const drums = new Set(left.filter(x => E.isDrum(E.poPart(x.i))));
  left.forEach(x => { const r = by.get(x); if (drums.has(x) && r && r.qty != null && !Number.isInteger(r.qty)) throw new Say('Drums are counted whole.'); });
  return ctx.form(() => E.receivePo(o), f => {
    if (!f.has('[data-rq="0"]')) throw new Say('The receive form of the app changed.');
    left.forEach((x, k) => { const r = by.get(x); f.type('[data-rq="' + k + '"]', all ? x.rest : r ? (r.qty != null ? r.qty : x.rest) : 0); if (r && r.cost_each != null) f.type('[data-rc="' + k + '"]', r.cost_each); });
  }, '#rcok');
}
const orderView = (E, o) => ({ supplier: (E.byId('vendors', o.vendor) || {}).name || '', status: { open: 'open (stock not changed)', partial: 'partly received', received: 'received' }[o.status] || o.status,
  items: o.items.map(i => { const p = E.poPart(i) || {}; return { part: p.name || '(deleted part)', number: p.num || '', qty: +i.q || 0, received: +i.rec || 0, cost_each: f3(i.cost), amount: f3((+i.q || 0) * (+i.cost || 0)), drums: E.isDrum(p) || undefined, average_cost_now: +i.rec ? f3(p.cost) : undefined, sell_price: f3(p.price), suggested_sell_price: E.suggestPrice(p) && Math.abs(E.suggestPrice(p) - (+p.price || 0)) > 0.0005 ? E.suggestPrice(p) : undefined }; }),
  total_cost: f3(o.items.reduce((s, i) => s + (+i.q || 0) * (+i.cost || 0), 0)) });
const itemIn = z.object({ part: z.string().describe('Part number or name'), qty: z.number().positive().describe('For an oil drum part: number of drums'), cost_each: z.number().min(0).optional().describe('What the supplier charges for one (one drum for a drum part). Left out = the cost ShopFlo has') });
function lines(E, L) {
  const got = []; L.forEach(x => { const p = findPart(E, x.part); if (got.some(g => g.part === p.id)) throw new Say('«' + p.name + '» is in the list twice. Add the quantities together.'); const dr = E.isDrum(p);
    if (dr && !Number.isInteger(x.qty)) throw new Say('Drums are counted whole.');
    got.push({ part: p.id, q: x.qty, cost: x.cost_each != null ? x.cost_each : dr ? f3((+p.cost || 0) * +p.drumL) : +p.cost || 0 }); }); return got;
}
const METHODS = { cash: 'Cash', card: 'Card', transfer: 'Transfer', own_pocket: 'Own' };
const noMoney = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();

function register(server) {
  const tool = (name, title, description, inputSchema, plan) => server.registerTool(name, { title, description: description + ' Two steps: preview, then confirm_token after the owner says yes.', inputSchema: { ...inputSchema, confirm_token: TOKEN }, annotations: { title, ...W } },
    wrap(name, (E, a, ctx) => ({ ...plan(E, a, ctx), _diff: true })));

  tool('edit_part', 'Change a part or its stock', 'Change one stock part: its stock after counting the shelf (counted), sell price, cost, reorder level, shelf place, cars it fits, name, number, category, a new factory number, other brands, a supplier\'s price, or an oil drum. ' +
    'The count is kept in the part\'s history with the old number. Do not use counted for goods that arrived: use record_purchase or edit_order.',
    { part: z.string().describe('Part number or name'), counted: z.number().min(0).optional().describe('How many are on the shelf now (litres in the fitted drum for a drum part). The stock becomes this number'),
      ...PART_IN, name: z.string().min(2).optional(), number: z.string().optional(), category: z.string().optional(), unlink: z.array(z.string()).optional().describe('Linked parts to unlink'),
      full_drums_in_store: z.number().int().min(0).optional(), new_drum_fitted: z.boolean().optional().describe('A new drum was fitted: stock = a full drum, one less in the store') },
    (E, a, ctx) => {
      const p = findPart(E, a.part), L = linksOf(E, a, p), was = +p.cost || 0; let said = [];
      if (a.counted != null && a.new_drum_fitted) throw new Say('Give the count or the new drum, not both.');
      const linked = new Set([...(p.alts || []), p.replacedBy].filter(Boolean)); L.drop.forEach(x => { if (!linked.has(x.id) && x.replacedBy !== p.id) throw new Say('«' + x.name + '» is not linked to this part.'); });
      const form = some(a, [...Object.keys(PART_FIELDS), 'category', 'supplier_price', 'full_drums_in_store']) || L.add.length || L.drop.length;
      if (!form && a.counted == null && !a.new_drum_fitted) throw new Say('Nothing to change. Say what to change on «' + p.name + '».');
      if (form) said = partForm(E, ctx, p, a, L);
      if (Math.abs((+p.cost || 0) - was) > 0.0005) E.audit('price', 'Cost of ' + p.name + ': ' + E.f3(was) + ' → ' + E.f3(p.cost));
      let count;
      if (a.counted != null) {   /* like Daily count → «Set stock to …» in the app */
        const sys = +p.stock || 0, d = f3(a.counted - sys); count = { system_said: sys, counted: a.counted, difference: d };
        E.DB.counts.push({ id: E.uid('k'), date: E.today(), t: E.now(), part: p.id, sys, counted: a.counted, by: ACTOR(E), ...(d ? { adj: E.now() } : {}) });
        if (d) E.mv(p, d, 'Count by ' + ACTOR(E));
      }
      if (a.new_drum_fitted && !E.drumNew(p)) throw new Say('«' + p.name + '» is not an oil drum in ShopFlo.');
      return { action: 'change part', part: p.name, number: p.num || '', count, stock_after: +p.stock || 0, warnings: [...said, ...costNote(p)].length ? [...said, ...costNote(p)] : undefined };
    });

  tool('add_part', 'Add a new part', 'Add a part that is not in ShopFlo yet. Its stock starts at 0 and goes up when it is received (record_purchase). Refused if the name or number already exists.',
    { name: z.string().min(2).describe('Brand, type, size, e.g. Toyota Oil Filter 90915-YZZN2'), number: z.string().optional(), category: z.string().describe('One of ShopFlo\'s part categories; a wrong one returns the list'), unit: z.string().optional().describe('pc, L …'), ...PART_IN },
    (E, a, ctx) => {
      const same = E.DB.parts.filter(p => nq(p.name) === nq(a.name) || (nq(a.number) && [p.num, ...(p.codes || [])].some(c => nq(c) === nq(a.number)))); if (same.length) throw new Say('This part is already in ShopFlo.', { choices: same.map(partShow) });
      const said = partForm(E, ctx, null, a, linksOf(E, a)); const p = E.DB.parts[E.DB.parts.length - 1]; E.audit('add', 'Part ' + p.name);
      return { action: 'add part', part: p.name, number: p.num || '', warnings: [...said, ...costNote(p)].length ? [...said, ...costNote(p)] : undefined };
    });

  tool('record_purchase', 'Record a purchase', 'A purchase of parts from a supplier (e.g. from an invoice photo). received true = the goods arrived: stock goes up and the cost becomes the average, like «Received» in the app; false = only an order, stock does not change. ' +
    'Every part must be in ShopFlo (add_part first if new). ShopFlo does not keep whether a parts purchase is paid, and it is not an expense: its cost counts in profit when the part is sold.',
    { supplier: z.string(), items: z.array(itemIn).min(1).max(100), received: z.boolean() },
    (E, a, ctx) => {
      const v = findVendor(E, a.supplier), items = lines(E, a.items), warnings = twice(E, v.id, items);
      items.filter(i => !(i.cost > 0)).forEach(i => warnings.push('No cost for «' + E.byId('parts', i.part).name + '»'));
      const o = E.newPo(v.id, items); if (a.received) receive(E, ctx, o, true);
      E.audit('order', 'Order #' + o.no + ' · ' + v.name + ' · ' + items.length + ' parts');
      return { action: a.received ? 'record purchase, received' : 'new supplier order, not received', warnings: warnings.length ? warnings : undefined, order_no_new: o.no, ...orderView(E, o) };
    });

  tool('edit_order', 'Change or receive a supplier order', 'An order that is not fully received: receive all of it (receive_all) or some lines (receive), or change the supplier, add parts, change quantity or cost, or take a part off. Receiving puts the quantity in stock.',
    { order_no: z.number().int(), supplier: z.string().optional(), add: z.array(itemIn).optional(), change: z.array(z.object({ part: z.string(), qty: z.number().positive().optional(), cost_each: z.number().min(0).optional() })).optional(), remove: z.array(z.string()).optional(),
      receive_all: z.boolean().optional(), receive: z.array(z.object({ part: z.string(), qty: z.number().positive().optional().describe('Left out = all that is waiting'), cost_each: z.number().min(0).optional() })).min(1).optional() },
    (E, a, ctx) => {
      const o = E.DB.pos.find(x => +x.no === a.order_no); if (!o) throw new Say('No supplier order #' + a.order_no); if (o.status === 'received') throw new Say('Order #' + o.no + ' is already received. Its stock is in; correct a part with edit_part.');
      if (a.receive_all && a.receive) throw new Say('Give receive_all or receive, not both.');
      if (!some(a, ['supplier', 'add', 'change', 'remove', 'receive']) && !a.receive_all) throw new Say('Nothing to change on order #' + o.no + '.');
      const got = o.items.some(i => +i.rec > 0), at = q => { const p = findPart(E, q), i = o.items.find(x => x.part === p.id); if (!i) throw new Say('«' + p.name + '» is not in order #' + o.no + '.'); return i; };
      if (a.supplier) { if (got) throw new Say('Part of this order is already received, so its supplier cannot change.'); const v = findVendor(E, a.supplier); if (v.id !== o.vendor) { o.vendor = v.id; E.audit('order', 'Order #' + o.no + ' · supplier → ' + v.name); } }
      (a.remove || []).map(at).forEach(i => { const n = (E.poPart(i) || {}).name; if (+i.rec > 0) throw new Say('«' + n + '» is already partly received; it cannot be taken off.'); o.items.splice(o.items.indexOf(i), 1); E.audit('order', 'Order #' + o.no + ' · removed ' + n); });
      (a.change || []).forEach(c => { const i = at(c.part), n = (E.poPart(i) || {}).name; if (c.qty != null) { if (c.qty < (+i.rec || 0)) throw new Say(i.rec + ' of «' + n + '» are already received.'); if (E.isDrum(E.poPart(i)) && !Number.isInteger(c.qty)) throw new Say('Drums are counted whole.'); i.q = c.qty; } if (c.cost_each != null) i.cost = c.cost_each; E.audit('order', 'Order #' + o.no + ' · ' + n + ' ' + i.q + ' × ' + E.f3(i.cost)); });
      lines(E, a.add || []).forEach(x => { const n = E.byId('parts', x.part).name; if (o.items.some(i => i.part === x.part)) throw new Say('«' + n + '» is already in order #' + o.no + '. Change its quantity.'); o.items.push(x); E.audit('order', 'Order #' + o.no + ' · added ' + n); });
      if (!o.items.length) throw new Say('The order would be empty. Delete it in the app instead.');
      const warnings = [];
      if (a.receive_all || a.receive) { warnings.push(...twice(E, o.vendor, o.items, o)); receive(E, ctx, o, a.receive_all ? true : a.receive); } else if (o.items.every(i => (+i.rec || 0) >= (+i.q || 0) - 0.0001)) o.status = 'received';
      return { action: 'change supplier order', order_no: o.no, warnings: warnings.length ? warnings : undefined, ...orderView(E, o) };
    });

  tool('save_expense', 'Add, change or pay an expense', 'Workshop expenses such as rent, electricity, salaries, tools, supplies (not parts bought for stock: those are record_purchase). New: category, amount, paid_by. With expense_id (from list_expenses): change it, or pay what is owed with pay. Cash comes out of today\'s drawer count for its date.',
    { expense_id: z.string().optional(), category: z.string().optional().describe('One of ShopFlo\'s expense categories (list_expenses shows them)'), amount: z.number().positive().optional(), date: noMoney.describe('Receipt date, default today; not after today'),
      supplier: z.string().optional().describe('Shop or supplier, must be in ShopFlo'), note: z.string().max(500).optional(), every_month: z.boolean().optional(), paid_by: z.enum(['cash', 'card', 'transfer', 'own_pocket', 'not_paid']).optional().describe('Only for a new expense. cash = from the drawer'),
      pay: z.object({ amount: z.number().positive().optional().describe('Left out = all that is owed'), method: z.enum(['cash', 'card', 'transfer', 'own_pocket']) }).optional().describe('Only with expense_id: a payment made now') },
    (E, a, ctx) => {
      const e = a.expense_id ? E.DB.expenses.find(x => x.id === a.expense_id) : null, warnings = [];
      if (a.expense_id && !e) throw new Say('No expense with this id. Get it from list_expenses.');
      if (!e && (!a.category || a.amount == null || !a.paid_by)) throw new Say('A new expense needs category, amount and paid_by.', { categories: E.DB.ecats });
      if (!e && a.pay) throw new Say('pay is for an expense that is already in ShopFlo. For a new one use paid_by.'); if (e && a.paid_by) throw new Say('paid_by is for a new expense. To pay this one use pay.');
      if (e && !some(a, ['category', 'amount', 'date', 'supplier', 'note', 'every_month', 'pay'])) throw new Say('Nothing to change on this expense.');
      const v = a.supplier ? findVendor(E, a.supplier) : null, day = t => new Date(+t + 4 * 3600e3).toISOString().slice(0, 10);
      if (!e) E.DB.expenses.filter(x => Math.abs((+x.amt || 0) - a.amount) < 0.0005 && x.cat === a.category && Math.abs(Date.parse(day(x.t)) - Date.parse(a.date || E.today())) <= 7 * 864e5).forEach(x => warnings.push('There is already an expense of the same category and amount on ' + day(x.t) + '. Is this the same one?'));
      ctx.form(() => E.expSheet(e || undefined), f => {
        if (a.category) f.type('#ec', a.category); if (a.amount != null) f.type('#ea', a.amount, 'input'); if (a.date) f.type('#ed', a.date); if (v) f.type('#ev', v.name); if (a.note != null) f.type('#en', a.note); if (a.every_month != null) f.type('#em', a.every_month);
        if (!e) f.click('[data-em="' + (a.paid_by === 'not_paid' ? 'Due' : METHODS[a.paid_by]) + '"]');
        if (a.pay) { if (!f.has('#epadd')) throw new Say('Nothing is owed on this expense.'); f.click('[data-pm="' + METHODS[a.pay.method] + '"]'); if (a.pay.amount != null) { const owed = +f.get('#epa').value; if (a.pay.amount > owed + 0.0005) throw new Say('Only ' + E.f3(owed) + ' is owed.'); f.type('#epa', a.pay.amount); } f.click('#epadd'); }
      }, '#eok');
      const x = e || E.DB.expenses[E.DB.expenses.length - 1];
      return { action: e ? 'change expense' : 'new expense', category: x.cat, amount: f3(x.amt), date: day(x.t), still_owed: E.expOwed(x), warnings: warnings.length ? warnings : undefined };
    });

  tool('save_supplier', 'Add or change a supplier', 'Add a supplier (new true) or change one: phone, sales rep, what they sell, delivery, payment terms.',
    { supplier: z.string().describe('Name of the supplier'), new: z.boolean().optional(), rename: z.string().optional(), phone: z.string().optional(), sales_rep: z.string().optional(), sells: z.string().optional(), delivery: z.string().optional(), payment_terms: z.string().optional() },
    (E, a, ctx) => {
      const v = a.new ? null : findVendor(E, a.supplier); if (v && !some(a, ['rename', 'phone', 'sales_rep', 'sells', 'delivery', 'payment_terms'])) throw new Say('Nothing to change on this supplier.');
      ctx.form(() => E.vendorSheet(v || undefined), f => { if (!v) f.type('#vn', a.supplier); else if (a.rename) f.type('#vn', a.rename);
        for (const [k, q] of [['phone', '#vph'], ['sales_rep', '#vr'], ['sells', '#vw'], ['delivery', '#vd'], ['payment_terms', '#vpay']]) if (a[k] != null) f.type(q, a[k]); }, '#vok');
      const x = v || E.DB.vendors[E.DB.vendors.length - 1]; E.audit(v ? 'edit' : 'add', 'Supplier ' + x.name);
      return { action: v ? 'change supplier' : 'new supplier', supplier: x.name };
    });

  tool('edit_customer', 'Change a customer', 'Correct a customer\'s name, phone, area, email, company or notes. Find by phone, name or customer_id.',
    { customer_id: z.string().optional(), phone: z.string().optional(), name: z.string().optional(), new_name: z.string().min(1).optional(), new_phone: z.string().optional(), area: z.string().optional(), email: z.string().optional(), company: z.string().optional(), notes: z.string().max(2000).optional() },
    (E, a, ctx) => {
      if (!some(a, ['new_name', 'new_phone', 'area', 'email', 'company', 'notes'])) throw new Say('Nothing to change on this customer.');
      const c = findCust(E, { id: a.customer_id, phone: a.phone, name: a.name }, 'customer'); if (E.isWalk(c)) throw new Say('Walk-in is not a real customer; it is not changed.'); const was = c.name || '';
      const said = ctx.form(() => E.custSheet(c), f => { for (const [k, q] of [['new_name', '#cn'], ['new_phone', '#cp'], ['area', '#car'], ['email', '#cem'], ['company', '#cco'], ['notes', '#cnt']]) if (a[k] != null) f.type(q, a[k]); }, '#cok');
      E.audit('customer', 'Customer ' + was + (was !== c.name ? ' → ' + c.name : '') + ' changed');
      return { action: 'change customer', customer: c.name, warnings: said.length ? said : undefined };
    });

  tool('edit_car', 'Change a car', 'Correct a car: plate, VIN, make, model, year, engine (e.g. 2.5L 4 cyl; packages need it), km. Find by plate or car_id, or by its customer. To give the car to another customer use move_car.',
    { plate: z.string().optional(), car_id: z.string().optional(), customer: z.string().optional().describe('Name or phone, to find a car with no plate'), new_plate: z.string().optional(), vin: z.string().max(17).optional(), make: z.string().optional(), model: z.string().optional(), year: z.string().optional(), engine: z.string().optional(), km: z.number().int().min(0).optional() },
    (E, a, ctx) => {
      if (!some(a, ['new_plate', 'vin', 'make', 'model', 'year', 'engine', 'km'])) throw new Say('Nothing to change on this car.');
      const c = !a.car_id && !a.plate && a.customer ? findCust(E, String(a.customer).replace(/\D/g, '').length >= 7 ? { phone: a.customer } : { name: a.customer }, 'customer') : null;
      const v = findCar(E, { id: a.car_id, plate: a.plate, cust: c }), warnings = [], was = E.carName(v) + ' ' + (v.plate || '');
      if (a.new_plate && E.DB.vehicles.some(x => x !== v && E.normQ(x.plate) === E.normQ(a.new_plate))) warnings.push('Another car in ShopFlo has the plate ' + a.new_plate + '. If it is the same car, use merge_cars.');
      if (a.km != null && a.km < (+v.km || 0)) warnings.push('The new km is lower than before.');
      warnings.push(...ctx.form(() => E.vehSheet(E.custOf({ cust: v.cust }) || {}, v), f => { for (const [k, q] of [['new_plate', '#vp'], ['vin', '#vv'], ['make', '#vm'], ['model', '#vmo'], ['year', '#vy'], ['engine', '#veng'], ['km', '#vk']]) if (a[k] != null) f.type(q, a[k]); }, '#vok'));
      E.audit('customer', 'Car ' + was + ' changed' + (was !== E.carName(v) + ' ' + (v.plate || '') ? ' → ' + E.carName(v) + ' ' + (v.plate || '') : ''));
      const { car_id, ...row } = carRow(E, v); return { action: 'change car', car_id, ...row, warnings: warnings.length ? warnings : undefined };
    });

  tool('edit_service', 'Change a service price or name', 'Change the list price or the names of a service that is already in ShopFlo, or hide / show it. price = one price for every car size; prices = by size. Jobs already made keep their price.',
    { service: z.string(), price: z.number().min(0).optional(), prices: z.record(z.string(), z.number().min(0)).optional().describe('By car size name, e.g. {"SUV": 6}'), name: z.string().min(2).optional(), name_ar: z.string().optional(), hidden: z.boolean().optional() },
    (E, a, ctx) => {
      if (!some(a, ['price', 'prices', 'name', 'name_ar', 'hidden'])) throw new Say('Nothing to change on this service.'); if (a.price != null && a.prices) throw new Say('Give price or prices, not both.');
      const k = nq(a.service), hit = E.DB.services.filter(s => nq(s.name).includes(k) || nq(s.ar).includes(k)), ex = hit.filter(s => nq(s.name) === k || nq(s.ar) === k), L = ex.length ? ex : hit;
      if (!k || L.length !== 1) throw new Say(L.length ? '«' + a.service + '» matches more than one service' : 'No service matches «' + a.service + '»', { choices: L.slice(0, 20).map(s => ({ name: s.name, prices: s.p })) });
      const s = L[0], Z = E.DB.sizes || [];
      ctx.form(() => E.svcSheet(s), f => {
        if (a.name) f.type('#sn', a.name); if (a.name_ar != null) f.type('#sar', a.name_ar); if (a.hidden != null) f.type('#shd', a.hidden);
        if (a.price != null) { if (f.has('#sbz')) f.type('#sbz', false, 'change'); f.type('#sp1', a.price, 'input'); }
        if (a.prices) { if (!f.has('#sbz')) throw new Say('ShopFlo has one car size only: use price.'); f.type('#sbz', true, 'change'); for (const [z1, n] of Object.entries(a.prices)) { const i = Z.findIndex(z2 => nq(z2) === nq(z1)); if (i < 0) throw new Say('No car size «' + z1 + '».', { choices: Z }); f.type('[data-sp="' + i + '"]', n, 'input'); } }
      }, '#sok');
      return { action: 'change service', service: s.name, prices: Z.length > 1 ? Object.fromEntries(Z.map((z1, i) => [z1, f3(s.p[i] != null ? s.p[i] : s.p[s.p.length - 1])])) : f3(s.p[0]) };
    });
}
module.exports = { register };
