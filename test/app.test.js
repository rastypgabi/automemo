import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import pg from 'pg';
import { createApp } from '../src/app.js';
import { migrate } from '../src/migrate.js';
import { readConfig } from '../src/config.js';
import { normalizePhone } from '../src/phone.js';

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error('Set TEST_DATABASE_URL to an empty test database (its public schema is erased)');
const pool = new pg.Pool({ connectionString: url });
let server, base, offServer, offBase;

const listen = (handler) => new Promise((ok) => { const s = createServer((q, r) => handler(q, r)); s.listen(0, '127.0.0.1', () => ok(s)); });

before(async () => {
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  await migrate(pool);
  await migrate(pool); // running twice changes nothing
  const start = async (mode) => {
    let app;
    const s = await listen((q, r) => app(q, r));
    const origin = `http://127.0.0.1:${s.address().port}`;
    app = createApp({ pool, config: readConfig({ APP_SECRET: 'x'.repeat(32), DATABASE_URL: url, BASE_URL: origin, SMS_MODE: mode }) }).handler;
    return [s, origin];
  };
  [server, base] = await start('test');
  [offServer, offBase] = await start('');
});
beforeEach(() => pool.query('TRUNCATE users, login_codes, sessions'));
after(async () => { server.close(); offServer.close(); await pool.end(); });

function browser(root = base) {
  const jar = new Map();
  const call = async (path, body, headers = {}) => {
    const res = await fetch(root + path, {
      method: body ? 'POST' : 'GET', redirect: 'manual', body: body && new URLSearchParams(body),
      headers: { cookie: [...jar].map((c) => c.join('=')).join('; '), ...(body && { origin: root }), ...headers },
    });
    for (const c of res.headers.getSetCookie()) {
      const [k, v] = c.split(';')[0].split('=');
      if (v) jar.set(k, v); else jar.delete(k);
    }
    return { status: res.status, to: res.headers.get('location'), html: await res.text(), headers: res.headers };
  };
  return { jar, get: (p, h) => call(p, null, h), post: (p, b, h) => call(p, b, h) };
}
const codeOn = (page) => /class="cod">(\d{6})</.exec(page.html)[1];
async function toCode(b, phone = '0712 345 678') {
  assert.equal((await b.post('/intrare', { telefon: phone })).to, '/cod');
  return codeOn(await b.get('/cod'));
}
async function join(b, phone) {
  assert.equal((await b.post('/cod', { cod: await toCode(b, phone) })).to, '/cont-nou');
  assert.equal((await b.post('/cont-nou', { termeni: 'da' })).to, '/memo');
}
const allowNewCode = () => pool.query(`UPDATE login_codes SET created_at = created_at - interval '2 minutes'`);

test('phone numbers', () => {
  for (const p of ['0712345678', '+40 712 345 678', '0040712345678', '0712-345-678']) assert.equal(normalizePhone(p), '+40712345678');
  for (const p of ['', '0212345678', '071234567', '+491701234567', '07123456789', null]) assert.equal(normalizePhone(p), null);
});

test('the secret is required', () => {
  assert.throws(() => readConfig({ DATABASE_URL: 'x' }), /APP_SECRET/);
});

test('create an account, sign out, sign in again', async () => {
  const b = browser();
  assert.equal((await b.get('/memo')).to, '/intrare');
  await join(b);
  assert.equal((await b.get('/memo')).status, 200);
  const page = await b.get('/cont');
  assert.match(page.html, /0712 345 678/);
  assert.match(page.html, /Mai ai 60 de zile/);

  const old = new Map(b.jar);
  assert.equal((await b.post('/iesire', { x: '1' })).to, '/');
  assert.equal((await b.get('/cont')).to, '/intrare');
  const thief = browser();
  for (const [k, v] of old) thief.jar.set(k, v);
  assert.equal((await thief.get('/cont')).to, '/intrare', 'a signed-out session is dead');

  // The same number signs in without the terms step, and stays one account.
  assert.equal((await b.post('/cod', { cod: await toCode(b, '+40712345678') })).to, '/memo');
  assert.equal((await pool.query('SELECT count(*)::int n FROM users')).rows[0].n, 1);
});

test('no account without accepting the terms', async () => {
  const b = browser();
  await b.post('/cod', { cod: await toCode(b) });
  assert.equal((await b.post('/cont-nou', { x: '1' })).status, 422);
  assert.equal((await pool.query('SELECT count(*)::int n FROM users')).rows[0].n, 0);
});

test('no account without a confirmed code', async () => {
  const b = browser();
  await toCode(b);
  assert.equal((await b.post('/cont-nou', { termeni: 'da' })).to, '/intrare');
  assert.equal((await pool.query('SELECT count(*)::int n FROM users')).rows[0].n, 0);
});

test('five wrong codes, then even the right one is refused', async () => {
  const b = browser();
  const code = await toCode(b);
  const wrong = code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await b.post('/cod', { cod: wrong })).status, 422);
  assert.match((await b.post('/cod', { cod: code })).html, /expirat/);
  assert.equal((await b.get('/memo')).to, '/intrare');
});

test('guesses sent at the same moment are all counted', async () => {
  const b = browser();
  const code = await toCode(b);
  const wrong = code === '000000' ? '111111' : '000000';
  await Promise.all(Array.from({ length: 12 }, () => b.post('/cod', { cod: wrong })));
  assert.equal((await pool.query('SELECT attempts FROM login_codes')).rows[0].attempts, 5);
});

test('an expired code is refused; a code works only in its own browser', async () => {
  const a = browser(), c = browser();
  const code = await toCode(a);
  await toCode(c, '0799 999 999');
  assert.equal((await c.post('/cod', { cod: code })).status, 422);
  await pool.query(`UPDATE login_codes SET expires_at = now() - interval '1 second'`);
  assert.equal((await a.post('/cod', { cod: code })).status, 422);
});

test('limits on asking for codes', async () => {
  const b = browser();
  const ask = (phone) => b.post('/intrare', { telefon: phone });
  assert.equal((await ask('0712345678')).status, 303);
  assert.equal((await ask('0712345678')).status, 429, 'one a minute');
  for (let i = 0; i < 4; i++) { await allowNewCode(); assert.equal((await ask('0712345678')).status, 303); }
  await allowNewCode();
  assert.equal((await ask('0712345678')).status, 429, 'five an hour');
  for (let i = 10; i < 25; i++) assert.equal((await ask(`07200000${i}`)).status, 303);
  assert.equal((await ask('0730000000')).status, 429, 'twenty an hour from one address');

  await pool.query('TRUNCATE login_codes');
  const same = await Promise.all(Array.from({ length: 6 }, () => browser().post('/intrare', { telefon: '0712345678' })));
  assert.equal(same.filter((r) => r.status === 303).length, 1);
});

test('forms from other sites are refused', async () => {
  const b = browser();
  assert.equal((await b.post('/intrare', { telefon: '0712345678' }, { origin: 'https://evil.example' })).status, 403);
  await join(b);
  await b.post('/cont/sterge', { sigur: 'da' }, { origin: 'https://evil.example' });
  assert.equal((await b.get('/cont')).status, 200);
});

test('deleting the account removes everything', async () => {
  const b = browser();
  await join(b);
  assert.equal((await b.post('/cont/sterge', { x: '1' })).status, 422);
  assert.equal((await b.post('/cont/sterge', { sigur: 'da' })).to, '/');
  for (const t of ['users', 'sessions', 'login_codes']) assert.equal((await pool.query(`SELECT count(*)::int n FROM ${t}`)).rows[0].n, 0, t);
});

test('without test mode the code is never shown and nothing is pretended', async () => {
  const res = await browser(offBase).post('/intrare', { telefon: '0712345678' });
  assert.equal(res.status, 503);
  assert.doesNotMatch(res.html, /class="cod"/);
});

test('typed text is escaped, big forms and unknown pages are refused', async () => {
  const b = browser();
  assert.doesNotMatch((await b.post('/intrare', { telefon: '"><script>x' })).html, /<script/);
  assert.equal((await b.post('/intrare', { telefon: 'x'.repeat(20000) })).status, 413);
  for (const p of ['/nu', '/../package.json', '/fonts/..%2f..%2fpackage.json']) assert.equal((await b.get(p)).status, 404);
});

test('public pages', async () => {
  for (const p of ['/', '/intrare', '/termeni', '/confidentialitate', '/stil.css', '/logo.svg', '/healthz']) {
    const res = await browser().get(p);
    assert.equal(res.status, 200, p);
    assert.doesNotMatch(res.html, /undefined|\[object/);
  }
});

test('on https the cookies are locked to the site', async () => {
  const { handler } = createApp({ pool, config: readConfig({ APP_SECRET: 'x'.repeat(32), DATABASE_URL: url, BASE_URL: 'https://a.test', SMS_MODE: 'test' }) });
  const s = await listen(handler);
  const res = await fetch(`http://127.0.0.1:${s.address().port}/intrare`, { method: 'POST', redirect: 'manual', headers: { origin: 'https://a.test' }, body: new URLSearchParams({ telefon: '0712345678' }) });
  assert.match(res.headers.get('set-cookie'), /^__Host-automemo_cod=.*HttpOnly; SameSite=Lax;.*Secure/);
  await res.text();
  s.close();
});
