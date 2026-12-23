/* A tiny fake Firestore (only what the connector uses), seeded from a ShopFlo backup — for testing writes without touching real data.
   node test/fakefs.js backup.json [port]   ·  GET /__dump → the workshop as {list:[...], ws}  ·  POST /__poke {k,v} → change a record "from another device" */
const http = require('http'), fs = require('fs');
const [file, port = 9099] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(file, 'utf8'));
const docs = new Map();   /* name tail "rec/<id>" or "kv/<id>" → {k,v,del,t,d} */
const enc = k => encodeURIComponent(k).replace(/\./g, '%2E');
for (const c of ['jobs', 'customers', 'vehicles', 'parts', 'reminders', 'expenses', 'services', 'vendors', 'pkgs', 'canned', 'insp']) (d[c] || []).forEach(x => docs.set('rec/' + enc(c + '\u0001' + x.id), { k: c + '\u0001' + x.id, v: JSON.stringify(x) }));
const RECL=['customers','vehicles','jobs','parts','vendors','pos','reminders','expenses','closes','counts','users','services','canned','insp','moves','audit','outPaid','mlists','scats','brandImg','pkgs','photos','bugs','msglog','arc'];
for (const [k, v] of Object.entries(d)) if (!RECL.includes(k)) docs.set('kv/' + enc(k), { k, v: JSON.stringify(v) });
const field = x => { const f = { k: { stringValue: x.k } }; if (x.del) f.del = { booleanValue: true }; else f.v = { stringValue: x.v }; if (x.d) f.d = { stringValue: x.d }; return f; };
let txN = 0; const txs = new Map(); let commits = 0;
http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => {
  const J = o => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
  const u = decodeURIComponent(req.url.split('?')[0]); const body = b ? JSON.parse(b) : {};
  const tail = n => n.replace(/^.*\/ws\/[^/]+\//, '');
  if (u === '/__dump') { const o = { ws: JSON.parse(docs.get('kv/ws').v) }; for (const [n, x] of docs) if (n.startsWith('rec/') && !x.del) { const [c] = x.k.split('\u0001'); (o[c] = o[c] || []).push(JSON.parse(x.v)); } o.commits = commits; return J(o); }
  if (u === '/__poke') { const n = (body.coll || 'rec') + '/' + enc(body.k); docs.set(n, { k: body.k, v: JSON.stringify(body.v), d: 'tablet' }); return J({ ok: 1 }); }
  if (u.endsWith(':runQuery') && body.structuredQuery.from[0].collectionId === 'kv') return J([...docs.entries()].filter(([n]) => n.startsWith('kv/')).map(([n, x]) => ({ document: { fields: field(x) } })));
  if (u.endsWith(':runQuery')) { const f = body.structuredQuery.where.compositeFilter.filters; const lo = f[0].fieldFilter.value.stringValue, hi = f[1].fieldFilter.value.stringValue;
    return J([...docs.values()].filter(x => x.k >= lo && x.k < hi && !x.k.startsWith('#')).map(x => ({ document: { fields: field(x) } }))); }
  if (u.endsWith(':beginTransaction')) { const t = 'tx' + (++txN); txs.set(t, { reads: new Map() }); return J({ transaction: t }); }
  if (u.endsWith(':batchGet')) { const T = txs.get(body.transaction); return J(body.documents.map(n => { const raw = req.url.includes('%') ? n : n; const k = tail(n); const x = docs.get(k.replace(/^(rec|kv)\//, (m) => m)); if (T) T.reads.set(k, x ? x.v + '|' + !!x.del : null); return x ? { found: { name: n, fields: field(x) } } : { missing: n }; })); }
  if (u.endsWith(':commit')) { const T = txs.get(body.transaction);
    if (T) for (const [k, was] of T.reads) { const x = docs.get(k); if ((x ? x.v + '|' + !!x.del : null) !== was) { res.statusCode = 409; return J({ error: { status: 'ABORTED', message: 'transaction contention' } }); } }
    for (const w of body.writes) { const f = w.update.fields; const k = tail(w.update.name); docs.set(k, { k: f.k.stringValue, v: f.v ? f.v.stringValue : null, del: !!(f.del && f.del.booleanValue), d: f.d && f.d.stringValue, t: Date.now() }); }
    commits++; txs.delete(body.transaction); return J({ commitTime: new Date().toISOString() }); }
  const m = u.match(/\/ws\/[^/]+\/kv\/(.+)$/); if (m && req.method === 'GET') { const x = docs.get('kv/' + m[1]); if (!x) { res.statusCode = 404; return J({}); } return J({ fields: field(x) }); }
  res.statusCode = 404; J({ error: 'not handled ' + u });
}); }).listen(+port, () => console.log('fake firestore on', port, 'docs', docs.size));
