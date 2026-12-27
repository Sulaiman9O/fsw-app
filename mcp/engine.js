/* Runs ShopFlo's OWN code (the same signed app.js the tablets download) in a headless page, so a job opened, edited,
   closed or paid through Claude is changed exactly like on the tablet: invoice numbers, stock taken out, costs,
   reminders, history lines. Nothing is re-written by hand here.
   - The code comes from the same place the devices update from, and is used only if its signature checks with the
     app's own public key (fresh/www/index.html PUB). No valid code → no writing (fail closed).
   - A change is computed on a copy; the result is the app's own snapshot() difference (rec documents + the "ws"
     settings), which is what a device would send. */
const { JSDOM } = require('jsdom');
const crypto = require('crypto');
const BASE = process.env.APP_CODE_BASE || 'https://raw.githubusercontent.com/Sulaiman9O/fsw-app/main/docs/garage/';
const PUB = 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEQ8AOwQ/KnjhVbQh/Sw7r0NFGqGXW+gaQT3GoQ+LpgesWv3qDYVvgU01avPAMfSJWfXxTX0mNU/aqxMbthVcMUQ==';
const BOOT = '(function(){\n  const C=window.Capacitor';
const ACTOR = process.env.ACTOR_NAME || 'Claude';

let code = null, checkedAt = 0;
async function txt(u) { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error('code ' + r.status); return r.text(); }
async function appCode() {
  if (code && Date.now() - checkedAt < 10 * 60e3) return code;
  try {
    const v = JSON.parse(await txt(BASE + 'version.json?t=' + Date.now()));
    if (!code || v.v !== code.v) {
      const [css, js, sigT] = await Promise.all([txt(BASE + 'app.css?v=' + v.v), txt(BASE + 'app.js?v=' + v.v), txt(BASE + 'sig.json?v=' + v.v)]);
      const sg = JSON.parse(sigT); if (sg.v !== v.v) throw new Error('signature is for another version');
      const key = await crypto.webcrypto.subtle.importKey('spki', Buffer.from(PUB, 'base64'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      const ok = await crypto.webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, Buffer.from(sg.sig, 'base64'), new TextEncoder().encode(v.v + '\n' + css + '\n' + js));
      if (!ok) throw new Error('app code signature does not match');
      const cut = js.lastIndexOf(BOOT); if (cut < 0) throw new Error('app code layout changed — the connector needs an update');
      code = { v: v.v, js: js.slice(0, cut) };
    }
    checkedAt = Date.now();
  } catch (e) { if (!code) throw e; }   /* keep the last good code if GitHub is briefly unreachable */
  return code;
}

const EXPORT = `;window.__E={get DB(){return DB},set DB(v){DB=v},S,blankDB,snapshot,jobTotals,isInvoiced,jobDue,isCreditM,issueInvoice,closeJob,logJ,audit,svcItem,newJobFor,reopenInvoice,makeReminders,partOfItem,f3,uid,now,byId,vehOf,custOf,isWalk,carName,mv,merge3,normQ,svcPrice,pkgFor,pkgPrice,pkgBuild,pkgApply,pkgExtras,oilRecipe,applyOilRecipe,isEV,lowParts,today,partSheet,receivePo,newPo,vendorSheet,expSheet,custSheet,vehSheet,svcSheet,drumNew,isDrum,suggestPrice,expOwed,vendOwed,poPart};`;

/* The app's own forms (part, order received, supplier, expense, customer, car, service) are filled in and saved here the way a person does
   on the tablet, so its checks and side effects (history lines, average cost, linked parts) are the app's, not a copy of them.
     form(open, fill, button): open() shows the form; fill(f) types into it; then the button is pressed.
   If the app does not save, its own message comes back as an AppSays error. */
class AppSays extends Error { }
function forms(w) {
  const doc = w.document, st = w.__F = { said: [], saved: 0, sheets: [], asked: null };
  w.__sheet = (html, bind) => { const old = doc.getElementById('sheet'); if (old) old.remove(); const el = doc.createElement('div'); el.id = 'sheet'; el.innerHTML = html; doc.body.appendChild(el);
    st.sheets.push(((el.querySelector('h3') || el).textContent || '').trim().slice(0, 200)); if (bind) bind(el); };
  w.eval(`openSheet=window.openSheet=function(h,b){window.__sheet(h,b)};toast=window.toast=function(s){window.__F.said.push(String(s))};save=window.save=function(){window.__F.saved++};confirmSheet=window.confirmSheet=function(t,b,cb){window.__F.asked={text:String(t).replace(/<[^>]+>/g,' '),cb}};`);
  return function form(open, fill, button) {
    Object.assign(st, { said: [], saved: 0, sheets: [], asked: null }); const old = doc.getElementById('sheet'); if (old) old.remove();
    open();
    if (st.asked) { const cb = st.asked.cb; st.asked = null; cb(); }   /* a plain «are you sure?»: the owner already said yes to the preview */
    else {
      const el = doc.getElementById('sheet'); if (!el) throw new AppSays(st.said.join(' · ') || 'the app did not open this form');
      const get = q => { const x = doc.getElementById('sheet').querySelector(q); if (!x) throw new Error('the app\'s form changed (' + q + ') — the connector needs an update'); return x; };
      const f = { has: q => !!doc.getElementById('sheet').querySelector(q), get, click: q => get(q).click(),
        fire: (q, ev) => get(q).dispatchEvent(new w.Event(ev)),
        type(q, v, ev) { const x = get(q); if (x.type === 'checkbox') x.checked = !!v; else { x.value = String(v); if (x.tagName === 'SELECT' && x.value !== String(v)) throw new AppSays('«' + v + '» is not one of the choices: ' + [...x.options].map(o => o.textContent.trim()).filter(Boolean).slice(0, 60).join(', ')); } if (ev) f.fire(q, ev); } };
      fill(f); st.saved = 0; st.said = []; st.sheets = []; f.click(button);
    }
    if (!st.saved) throw new AppSays('ShopFlo did not save: ' + (st.said.join(' · ') || (st.asked && st.asked.text) || st.sheets.join(' · ') || 'no reason given'));
    return st.said.slice();
  };
}

/* run fn(E, w, ctx) on a copy of the workshop; returns {ops, result, version, merge3, close} — call close() when done.
   ctx.mayDelete: record keys (e.g. "vehicles\u0001<id>") this one change is allowed to delete (merge_cars only). */
async function run(data, fn) {
  const c = await appCode();
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { runScripts: 'outside-only', url: 'https://engine.shopflo.local/' });
  const w = dom.window;
  try {
    w.eval(c.js + EXPORT);
    for (const f of ['save', 'render', 'go', 'toast', 'syncPush', 'trail', 'openSheet', 'closeSheet', 'flushNow']) w.eval(`try{${f}=function(){}}catch(e){}`);
    w.eval(`syncDev=function(){return 'claude'};confirm=function(){return false};alert=function(){}`);
    const E = w.__E;
    const db = Object.assign(E.blankDB(), JSON.parse(JSON.stringify(data)));
    E.DB = db;
    Object.assign(E.S, { user: { id: 'claude', name: ACTOR, role: 'owner' }, r: 'home', p: {} });
    const before = E.snapshot();
    const ctx = { mayDelete: new Set(), form: (...a) => (ctx._f = ctx._f || forms(w))(...a) };
    const result = fn(E, w, ctx);
    const after = E.snapshot();
    const ops = [];
    after.rec.forEach((v, k) => { if (before.rec.get(k) !== v) ops.push({ coll: 'rec', k, v, was: before.rec.get(k) }); });
    before.rec.forEach((v, k) => { if (!after.rec.has(k)) ops.push({ coll: 'rec', k, v: null, was: v }); });
    if (after.kv.get('ws') !== before.kv.get('ws')) ops.push({ coll: 'kv', k: 'ws', v: after.kv.get('ws'), was: before.kv.get('ws') });
    const kvOther = []; after.kv.forEach((v, k) => { if (k !== 'ws' && !k.startsWith('#') && before.kv.get(k) !== v) kvOther.push(k); });
    if (kvOther.length) throw new Error('refused: this would change workshop settings (' + kvOther.join(', ') + ')');
    /* never delete a record, except old service reminders the app itself replaces (and the one duplicate car of merge_cars) */
    const bad = ops.filter(o => o.v == null && !o.k.startsWith('reminders\u0001') && !ctx.mayDelete.has(o.k));
    if (bad.length) throw new Error('refused: this would delete ' + bad.map(o => o.k.split('\u0001')[0]).join(', '));
    const merge = (b, m, s2) => JSON.parse(w.JSON.stringify(E.merge3(w.JSON.parse(JSON.stringify(b === undefined ? null : b)) ?? undefined, w.JSON.parse(JSON.stringify(m)), w.JSON.parse(JSON.stringify(s2)))));
    return { ops, result, version: c.v, merge, close: () => w.close() };
  } catch (e) { w.close(); throw e; }
}
module.exports = { run, appCode, AppSays };
