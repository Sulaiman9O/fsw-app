/* ShopFlo MCP server — read-only connector for Claude.
   Remote MCP over Streamable HTTP at  POST /mcp , protected by OAuth 2.1 (PKCE + dynamic client registration):
   Claude opens a ShopFlo sign-in page, the owner types the connector password, Claude gets a 1-hour token
   (renewed with a 60-day refresh token). Nothing is stored: codes and tokens are signed with TOKEN_SECRET,
   so changing TOKEN_SECRET signs everyone out.
   Env:  OWNER_PASSWORD (the sign-in password)   TOKEN_SECRET (long random)   PUBLIC_URL (optional, the https address)
         FIREBASE_PROJECT / SHOPFLO_WS (defaults: the workshop)   PORT (Cloud Run sets it) */
const express = require('express');
const crypto = require('crypto');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const { mcpAuthRouter, getOAuthProtectedResourceMetadataUrl } = require('@modelcontextprotocol/sdk/server/auth/router.js');
const { requireBearerAuth } = require('@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js');
const { InvalidGrantError, InvalidTokenError } = require('@modelcontextprotocol/sdk/server/auth/errors.js');
const tools = require('./tools');
const writeTools = process.env.ENABLE_WRITE === '1' ? require('./write') : null;   /* writing is off unless ENABLE_WRITE=1 */

const PASSWORD = process.env.OWNER_PASSWORD, SECRET = process.env.TOKEN_SECRET;
/* a second, read-only password (e.g. for a brother): his Claude only gets the reading tools */
const READ_PASSWORD = process.env.READONLY_PASSWORD || '';
if (!PASSWORD || PASSWORD.length < 10 || !SECRET || SECRET.length < 32) { console.error('Set OWNER_PASSWORD (10+ chars) and TOKEN_SECRET (32+ chars).'); process.exit(1); }
const SCOPE = 'shopflo.read', WSCOPE = 'shopflo.write';
const scopesOf = role => role === 'owner' ? [SCOPE, WSCOPE] : [SCOPE];

/* ---------- signed, self-contained tokens ---------- */
const b64 = s => Buffer.from(s).toString('base64url');
const mac = s => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');
const sign = o => { const p = b64(JSON.stringify(o)); return p + '.' + mac(p); };
function unsign(t, typ) {
  const [p, m] = String(t || '').split('.'); if (!p || !m) return null;
  const a = Buffer.from(mac(p)), b = Buffer.from(m); if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let o; try { o = JSON.parse(Buffer.from(p, 'base64url').toString()); } catch (e) { return null; }
  if (o.typ !== typ || (o.exp && o.exp < Date.now())) return null; return o;
}
const usedCodes = new Map();   /* a code works once (per running copy); codes live 5 minutes anyway */

/* ---------- OAuth provider ---------- */
const clientsStore = {
  getClient(id) { const o = unsign(id, 'cl'); if (!o) return undefined; return { ...o.meta, client_id: id, client_secret: o.meta.token_endpoint_auth_method === 'none' ? undefined : mac('secret:' + id), client_id_issued_at: o.iat }; },
  registerClient(info) {
    const meta = { redirect_uris: info.redirect_uris, client_name: info.client_name, token_endpoint_auth_method: info.token_endpoint_auth_method || 'client_secret_post', grant_types: info.grant_types, response_types: info.response_types, scope: info.scope };
    const iat = Math.floor(Date.now() / 1000), id = sign({ typ: 'cl', meta, iat });
    return { ...info, ...meta, client_id: id, client_id_issued_at: iat, client_secret: meta.token_endpoint_auth_method === 'none' ? undefined : mac('secret:' + id), client_secret_expires_at: 0 };
  }
};
const esc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function loginPage(req, err) {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ShopFlo · ربط Claude</title>
<style>body{font-family:system-ui,-apple-system,Segoe UI,Tahoma,sans-serif;background:#0B1F3A;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0}
.c{background:#fff;color:#0B1F3A;border-radius:18px;padding:28px;width:min(92vw,380px);box-shadow:0 10px 40px #0006}h1{font-size:20px;margin:0 0 6px}p{margin:0 0 16px;color:#4a5568;font-size:14px;line-height:1.6}
input{width:100%;box-sizing:border-box;font-size:17px;padding:13px;border:1.5px solid #cbd5e1;border-radius:12px;margin-bottom:12px}button{width:100%;font-size:17px;padding:13px;border:0;border-radius:12px;background:#1E6FE8;color:#fff;font-weight:700}
.e{color:#c0262d;font-size:14px;margin-bottom:10px}</style></head><body><form class="c" method="post" action="/login">
<h1>ربط Claude ببيانات الورشة</h1><p>Claude يطلب يقرأ بيانات شوب فلو (قراءة بس، بدون أي تعديل).<br>اكتب كلمة سر الموصّل عشان توافق.</p>
${err ? `<div class="e">${esc(err)}</div>` : ''}<input type="password" name="password" autocomplete="current-password" placeholder="كلمة السر" autofocus required>
<input type="hidden" name="req" value="${esc(req)}"><button>موافق</button></form></body></html>`;
}
const provider = {
  clientsStore,
  async authorize(client, params, res) {
    const req = sign({ typ: 'req', cid: client.client_id, ru: params.redirectUri, ch: params.codeChallenge, st: params.state, res: params.resource && params.resource.href, sc: params.scopes, exp: Date.now() + 15 * 60e3 });
    res.status(200).set('Content-Type', 'text/html; charset=utf-8').set('Cache-Control', 'no-store').send(loginPage(req));
  },
  async challengeForAuthorizationCode(client, code) { const o = unsign(code, 'code'); if (!o || o.cid !== client.client_id) throw new InvalidGrantError('bad code'); return o.ch; },
  async exchangeAuthorizationCode(client, code, verifier, redirectUri) {
    const o = unsign(code, 'code'); if (!o || o.cid !== client.client_id) throw new InvalidGrantError('bad code');
    if (redirectUri && redirectUri !== o.ru) throw new InvalidGrantError('redirect_uri mismatch');
    if (usedCodes.has(code)) throw new InvalidGrantError('code already used'); usedCodes.set(code, o.exp);
    for (const [k, e] of usedCodes) if (e < Date.now()) usedCodes.delete(k);
    return tokensFor(client.client_id, o.res, o.role);
  },
  async exchangeRefreshToken(client, refresh) { const o = unsign(refresh, 'rt'); if (!o || o.cid !== client.client_id || o.pw !== pwTag(o.role) || (o.role !== 'owner' && !READ_PASSWORD)) throw new InvalidGrantError('bad refresh token'); return tokensFor(client.client_id, o.res, o.role); },
  async verifyAccessToken(token) {
    const o = unsign(token, 'at'); if (!o || o.pw !== pwTag(o.role) || (o.role !== 'owner' && !READ_PASSWORD)) throw new InvalidTokenError('invalid or expired token');
    return { token, clientId: o.cid, scopes: scopesOf(o.role), expiresAt: Math.floor(o.exp / 1000), resource: o.res ? new URL(o.res) : undefined };
  }
};
const pwTag = role => crypto.createHmac('sha256', SECRET).update('pw:' + (role === 'owner' ? PASSWORD : READ_PASSWORD)).digest('base64url').slice(0, 10);
function tokensFor(cid, res, role) {
  role = role === 'owner' ? 'owner' : 'read'; const exp = Date.now() + 3600e3;
  /* the role is inside the signed token; the passwords' fingerprint too, so changing a password signs that person out */
  return { access_token: sign({ typ: 'at', cid, res, role, pw: pwTag(role), exp }), token_type: 'Bearer', expires_in: 3600, scope: scopesOf(role).join(' '), refresh_token: sign({ typ: 'rt', cid, res, role, pw: pwTag(role), exp: Date.now() + 60 * 864e5 }) };
}

/* ---------- password tries: 5 wrong per address in 15 minutes, then wait ---------- */
const tries = new Map();
function tooMany(ip) { const now = Date.now(), a = (tries.get(ip) || []).filter(t => now - t < 15 * 60e3); tries.set(ip, a); return a.length >= 5; }

/* ---------- app ---------- */
const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
let routes = null;
function base(req) { return (process.env.PUBLIC_URL || ('https://' + req.get('host'))).replace(/\/$/, ''); }
function build(B) {
  {
    const mcpUrl = new URL(B + '/mcp');
    routes = express.Router();
    routes.use(mcpAuthRouter({ provider, issuerUrl: new URL(B), resourceServerUrl: mcpUrl, scopesSupported: [SCOPE, WSCOPE], resourceName: 'ShopFlo' }));
    /* some clients ask the root address first */
    routes.get('/.well-known/oauth-protected-resource', (req, res) => res.json({ resource: mcpUrl.href, authorization_servers: [new URL(B).href], scopes_supported: [SCOPE, WSCOPE], resource_name: 'ShopFlo' }));
    routes.post('/login', express.urlencoded({ extended: false, limit: '20kb' }), (req, res) => {
      const ip = req.ip;
      if (tooMany(ip)) return res.status(429).set('Content-Type', 'text/html; charset=utf-8').send(loginPage(req.body.req, 'محاولات كثيرة. حاول بعد 15 دقيقة.'));
      const r = unsign(req.body.req, 'req'); if (!r) return res.status(400).send('Expired. Start again from Claude.');
      const H = x => crypto.createHash('sha256').update(String(x)).digest(), a = H(req.body.password || '');
      const role = crypto.timingSafeEqual(a, H(PASSWORD)) ? 'owner' : (READ_PASSWORD.length >= 10 && crypto.timingSafeEqual(a, H(READ_PASSWORD)) ? 'read' : null);
      if (!role) { tries.get(ip).push(Date.now()); return res.status(401).set('Content-Type', 'text/html; charset=utf-8').send(loginPage(req.body.req, 'كلمة السر غلط.')); }
      const code = sign({ typ: 'code', cid: r.cid, ru: r.ru, ch: r.ch, res: r.res, role, exp: Date.now() + 5 * 60e3, n: crypto.randomBytes(8).toString('hex') });
      const u = new URL(r.ru); u.searchParams.set('code', code); if (r.st) u.searchParams.set('state', r.st);
      res.redirect(302, u.href);
    });
    const auth = requireBearerAuth({ verifier: provider, requiredScopes: [SCOPE], resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(mcpUrl) });
    routes.post('/mcp', auth, express.json({ limit: '1mb' }), async (req, res) => {
      const canWrite = !!(writeTools && req.auth && req.auth.scopes.includes(WSCOPE));   /* owner only; the read-only password never gets them */
      const server = new McpServer({ name: 'shopflo', version: '1.0.0' }, { instructions: 'ShopFlo workshop data (Fast Service World).' + (canWrite ? ' Changing tools (jobs, payments, parts and stock, purchases, expenses, suppliers, customers, cars, service prices) always return a preview first: show it to the owner in simple words and call again with confirm_token ONLY after he clearly says yes.' : ' Read-only.') + ' Money is in OMR with 3 decimals. Dates/times are Oman time. «Job» = job card; a job counts in sales only once it has an invoice.' });
      tools.register(server, { owner: !!(req.auth && req.auth.scopes.includes(WSCOPE)) }); if (canWrite) writeTools.register(server);
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on('close', () => { transport.close(); server.close(); });
      try { await server.connect(transport); await transport.handleRequest(req, res, req.body); }
      catch (e) { console.error(e); if (!res.headersSent) res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal error' }, id: null }); }
    });
    routes.all('/mcp', (req, res) => res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed' }, id: null }));
    routes.get('/', (req, res) => res.type('text').send('ShopFlo MCP. Add ' + B + '/mcp as a custom connector in Claude.'));
  }
}
/* the address is known at start (PUBLIC_URL); only without it is it taken from the first request */
if (process.env.PUBLIC_URL) build(process.env.PUBLIC_URL.replace(/\/$/, ''));
app.use((req, res, next) => { if (!routes) build(base(req)); routes(req, res, next); });
const port = +process.env.PORT || 8080;
app.listen(port, () => console.log('ShopFlo MCP on :' + port));
