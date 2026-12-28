// LOCAL TESTS ONLY. A small stand-in for the Supabase Auth and REST endpoints the app calls,
// used where the official stack cannot run. Data access goes through the real migrations:
// every REST request runs as the `authenticated`/`anon` role with the caller's JWT claims,
// so RLS and grants are the real ones. Sign-ups call the real access-code hook function.
// The real end-to-end tests run against the official Supabase stack in CI.
import http from 'node:http';
import crypto from 'node:crypto';
import pg from 'pg';

const PORT = Number(process.env.PORT || 54399);
const SECRET = 'fake-local-secret';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export const mails = [];

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const sign = (payload) => { const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64(payload); return `${h}.${p}.${crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`; };
const verify = (t) => { try { const [h, p, s] = t.split('.'); if (crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url') !== s) return null; const c = JSON.parse(Buffer.from(p, 'base64url')); return c.exp > Date.now() / 1000 ? c : null; } catch { return null; } };
const refresh = new Map();

function session(user) {
  const now = Math.floor(Date.now() / 1000);
  const access_token = sign({ sub: user.id, role: 'authenticated', email: user.email, exp: now + 3600, aud: 'authenticated' });
  const refresh_token = crypto.randomBytes(16).toString('hex');
  refresh.set(refresh_token, user.id);
  return { access_token, refresh_token, token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, user };
}
const userJson = (r) => ({ id: r.id, aud: 'authenticated', role: 'authenticated', email: r.email, email_confirmed_at: r.email_confirmed_at, user_metadata: r.raw_user_meta_data || {}, app_metadata: { provider: 'email' }, created_at: r.created_at });

async function q(sql, params = []) { return (await pool.query(sql, params)).rows; }
async function asRole(claims, fn) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query(`set local role ${claims ? 'authenticated' : 'anon'}`);
    if (claims) await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    const r = await fn(c);
    await c.query('commit');
    return r;
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}
const send = (res, status, body, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*', ...headers }); res.end(body === undefined ? '' : JSON.stringify(body)); };
const err = (res, status, code, msg) => send(res, status, { code, error_code: code, msg, message: msg });

// Default Supabase templates send {{ .ConfirmationURL }}: a link to /auth/v1/verify that redirects
// back to the app. With PKCE (code_challenge in the request) it redirects with ?code=….
// Without PKCE this imitates the custom templates (?token_hash=…) used before.
const challenges = new Map(); // token -> { challenge, method }
const codes = new Map();      // auth code -> { userId, challenge, method, type, used }
async function mail(to, type, token, siteUrl, pkce) {
  const link = pkce
    ? `http://localhost:${PORT}/auth/v1/verify?token=${token}&type=${type === 'email' ? 'signup' : type}&redirect_to=${encodeURIComponent(siteUrl)}`
    : `${siteUrl}?token_hash=${token}&type=${type}`;
  if (pkce) challenges.set(token, pkce);
  mails.push({ to, type, link, at: Date.now() });
}
const pkceOf = (body) => (body.code_challenge ? { challenge: body.code_challenge, method: body.code_challenge_method || 'plain' } : null);

async function auth(req, res, url, body, claims) {
  const path = url.pathname.replace('/auth/v1', '');
  if (path === '/signup' && req.method === 'POST') {
    const meta = body.data || {};
    const c = await pool.connect();
    let verdict;
    try { await c.query('begin'); await c.query('set local role supabase_auth_admin'); verdict = (await c.query('select app_private.before_user_created($1) as v', [{ user: { email: body.email, user_metadata: meta } }])).rows[0].v; await c.query('commit'); } finally { c.release(); }
    if (verdict.error) return err(res, verdict.error.http_code, 'hook_error', verdict.error.message);
    if (!body.password || body.password.length < 10 || !/[a-z]/.test(body.password) || !/[A-Z]/.test(body.password) || !/\d/.test(body.password)) return err(res, 422, 'weak_password', 'Password should contain at least 10 characters, lower, upper and digits');
    if ((await q('select 1 from auth.users where email = $1', [body.email])).length) return err(res, 422, 'user_already_exists', 'User already registered');
    const id = crypto.randomUUID(), token = crypto.randomBytes(16).toString('hex');
    const [u] = await q("insert into auth.users (id, email, encrypted_password, raw_user_meta_data, confirmation_token) values ($1,$2,extensions.crypt($3, extensions.gen_salt('bf')),$4,$5) returning *", [id, body.email, body.password, meta, token]);
    await mail(body.email, 'email', token, body.redirect_to || url.searchParams.get('redirect_to') || 'http://localhost:4173/', pkceOf(body));
    return send(res, 200, userJson(u));
  }
  if (path === '/verify' && req.method === 'GET') {
    const token = url.searchParams.get('token'), type = url.searchParams.get('type'), to = url.searchParams.get('redirect_to');
    const col = type === 'recovery' ? 'recovery_token' : 'confirmation_token';
    const [u] = await q(`update auth.users set ${col} = null, email_confirmed_at = coalesce(email_confirmed_at, now()) where ${col} = $1 returning *`, [token]);
    if (!u) return send(res, 303, undefined, { location: `${to}#error=access_denied&error_code=otp_expired&error_description=${encodeURIComponent('Email link is invalid or has expired')}` });
    const p = challenges.get(token); challenges.delete(token);
    const code = crypto.randomUUID();
    codes.set(code, { userId: u.id, ...p, type });
    return send(res, 303, undefined, { location: `${to}${to.includes('?') ? '&' : '?'}code=${code}` });
  }
  if (path === '/verify' && req.method === 'POST') {
    const col = body.type === 'recovery' ? 'recovery_token' : 'confirmation_token';
    const [u] = await q(`update auth.users set ${col} = null, email_confirmed_at = coalesce(email_confirmed_at, now()) where ${col} = $1 returning *`, [body.token_hash]);
    if (!u) return err(res, 403, 'otp_expired', 'Email link is invalid or has expired');
    return send(res, 200, { ...session(userJson(u)), user: userJson(u) });
  }
  if (path === '/token') {
    const grant = url.searchParams.get('grant_type');
    let u;
    if (grant === 'password') {
      [u] = await q('select * from auth.users where email = $1 and encrypted_password = extensions.crypt($2, encrypted_password)', [body.email, body.password]);
      if (!u) return err(res, 400, 'invalid_credentials', 'Invalid login credentials');
      if (!u.email_confirmed_at) return err(res, 400, 'email_not_confirmed', 'Email not confirmed');
    } else if (grant === 'pkce') {
      const c = codes.get(body.auth_code); codes.delete(body.auth_code);
      const expected = c && (c.method === 's256' || c.method === 'S256') ? crypto.createHash('sha256').update(body.code_verifier || '').digest('base64url') : body.code_verifier;
      if (!c || !body.code_verifier || expected !== c.challenge) return err(res, 400, 'bad_code_verifier', 'code challenge does not match previously saved code verifier');
      [u] = await q('select * from auth.users where id = $1', [c.userId]);
    } else if (grant === 'refresh_token') {
      const id = refresh.get(body.refresh_token); refresh.delete(body.refresh_token);
      [u] = id ? await q('select * from auth.users where id = $1', [id]) : [];
      if (!u) return err(res, 400, 'refresh_token_not_found', 'Invalid Refresh Token');
    }
    return send(res, 200, session(userJson(u)));
  }
  if (path === '/recover' && req.method === 'POST') {
    const token = crypto.randomBytes(16).toString('hex');
    const [u] = await q('update auth.users set recovery_token = $2 where email = $1 returning id', [body.email, token]);
    if (u) await mail(body.email, 'recovery', token, url.searchParams.get('redirect_to') || 'http://localhost:4173/', pkceOf(body));
    return send(res, 200, {});
  }
  if (path === '/user') {
    if (!claims) return err(res, 401, 'no_authorization', 'Invalid JWT');
    if (req.method === 'PUT' && body.password) {
      if (body.password.length < 10 || !/[a-z]/.test(body.password) || !/[A-Z]/.test(body.password) || !/\d/.test(body.password)) return err(res, 422, 'weak_password', 'Password should contain at least 10 characters');
      await q("update auth.users set encrypted_password = extensions.crypt($2, extensions.gen_salt('bf')) where id = $1", [claims.sub, body.password]);
    }
    const [u] = await q('select * from auth.users where id = $1', [claims.sub]);
    return send(res, 200, userJson(u));
  }
  if (path === '/logout') return send(res, 204);
  return err(res, 404, 'not_found', path);
}

// Minimal PostgREST subset: select with eq filters and order, insert/upsert, rpc.
async function rest(req, res, url, body, claims) {
  const schema = req.headers['accept-profile'] || req.headers['content-profile'] || 'public';
  if (!/^(app|content|public)$/.test(schema)) return err(res, 406, 'PGRST106', 'schema not exposed');
  const name = url.pathname.replace('/rest/v1/', '');
  const ident = (s) => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error('bad identifier'); return `"${s}"`; };
  try {
    if (name.startsWith('rpc/')) {
      await asRole(claims, (c) => c.query(`select ${ident(schema)}.${ident(name.slice(4))}()`));
      return send(res, 204);
    }
    const table = `${ident(schema)}.${ident(name)}`;
    if (req.method === 'GET') {
      const cols = (url.searchParams.get('select') || '*').split(',').map((c) => (c === '*' ? '*' : ident(c.trim()))).join(', ');
      const where = []; const params = [];
      for (const [k, v] of url.searchParams) if (v.startsWith('eq.')) { params.push(v.slice(3)); where.push(`${ident(k)} = $${params.length}`); }
      const order = url.searchParams.get('order');
      const sql = `select ${cols} from ${table}${where.length ? ' where ' + where.join(' and ') : ''}${order ? ` order by ${ident(order.split('.')[0])}${order.endsWith('.desc') ? ' desc' : ''}` : ''}`;
      const rows = (await asRole(claims, (c) => c.query(sql, params))).rows;
      if ((req.headers.accept || '').includes('vnd.pgrst.object')) {
        if (rows.length > 1) return err(res, 406, 'PGRST116', 'multiple rows');
        if (!rows.length) return err(res, 406, 'PGRST116', 'JSON object requested, multiple (or no) rows returned');
        return send(res, 200, rows[0]);
      }
      return send(res, 200, rows);
    }
    if (req.method === 'POST') {
      const rows = Array.isArray(body) ? body : [body];
      const upsert = (req.headers.prefer || '').includes('merge-duplicates');
      await asRole(claims, async (c) => {
        for (const row of rows) {
          const keys = Object.keys(row); const vals = keys.map((k) => (Array.isArray(row[k]) ? row[k] : row[k]));
          const pk = (await c.query(`select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = $1::regclass and i.indisprimary`, [table.replace(/"/g, '')])).rows.map((r) => r.attname);
          const conflict = upsert ? ` on conflict (${pk.map(ident).join(',')}) do update set ${keys.filter((k) => !pk.includes(k)).map((k) => `${ident(k)} = excluded.${ident(k)}`).join(', ') || `${ident(pk[0])} = excluded.${ident(pk[0])}`}` : '';
          await c.query(`insert into ${table} (${keys.map(ident).join(',')}) values (${keys.map((_, i) => `$${i + 1}`).join(',')})${conflict}`, vals);
        }
      });
      return send(res, 201, []);
    }
    return err(res, 405, 'method', 'not supported');
  } catch (e) {
    const code = e.code === '42501' ? 403 : 400;
    return send(res, code, { code: e.code, message: e.message, details: null, hint: null });
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204);
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname === '/__mails') return send(res, 200, mails);
  let raw = ''; for await (const chunk of req) raw += chunk;
  const body = raw ? JSON.parse(raw) : {};
  const bearer = (req.headers.authorization || '').replace(/^Bearer /, '');
  const claims = verify(bearer);
  try {
    if (url.pathname.startsWith('/auth/v1')) return await auth(req, res, url, body, claims);
    if (url.pathname.startsWith('/rest/v1')) return await rest(req, res, url, body, claims);
    return err(res, 404, 'not_found', url.pathname);
  } catch (e) { return err(res, 500, 'server_error', e.message); }
});
server.listen(PORT, () => console.log(`fake supabase on http://localhost:${PORT}`));
