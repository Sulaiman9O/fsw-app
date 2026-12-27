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

const EXPORT = `;window.__E={get DB(){return DB},set DB(v){DB=v},S,blankDB,snapshot,jobTotals,isInvoiced,jobDue,isCreditM,issueInvoice,closeJob,logJ,audit,svcItem,newJobFor,reopenInvoice,makeReminders,partOfItem,f3,uid,now,byId,vehOf,custOf,isWalk,carName,mv,merge3,normQ,svcPrice,pkgFor,pkgPrice,pkgBuild,pkgApply,pkgExtras,oilRecipe,applyOilRecipe,isEV,lowParts};`;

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
    const ctx = { mayDelete: new Set() };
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
module.exports = { run, appCode };
