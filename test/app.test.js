import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import pg from 'pg';
import { createApp } from '../src/app.js';
import { migrate } from '../src/migrate.js';
import { readConfig } from '../src/config.js';
import { MAX_PHOTOS } from '../src/photos.js';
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
beforeEach(() => pool.query('TRUNCATE users, login_codes, sessions CASCADE'));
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

const inDays = async (n) => (await pool.query(`SELECT to_char((now() AT TIME ZONE 'Europe/Bucharest')::date + $1::int, 'YYYY-MM-DD') d`, [n])).rows[0].d;
const goodAlert = { nume: 'Revizie', data: '2027-05-01', zile: '14', ora1: '08:00', ora2: '' };

test('a memo with its suggested alerts, then the alert list', async () => {
  const b = browser();
  await join(b);
  assert.match((await b.get('/memo')).html, /Adaugă primul memo/);
  const made = await b.post('/memo/nou?tip=vehicul', { nume: '  B 101   AMO ', data0: await inDays(-3), data1: await inDays(5), data2: '', data3: await inDays(90) });
  assert.match(made.to, /^\/memo\/\d+$/);
  const page = (await b.get(made.to)).html;
  assert.match(page, /<h1>B 101 AMO<\/h1>/);
  assert.match(page, /RCA<\/strong><span class="clopot expirat">[^]*?expirat de <\/span><b>3 zile/);
  assert.match(page, /Rovinietă<\/strong><\/span><span class="data fara">[^]*?Pune data/);
  assert.match((await b.get('/memo')).html, /clopot expirat[^]*<b>1<\/b>[^]*alertă expirată[^]*clopot activ[^]*<b>2<\/b>[^]*alerte active/);
  const list = (await b.get('/alerte')).html;
  assert.match(list, /Alerte expirate[^]*(ianuarie|februarie|martie|aprilie|mai|iunie|iulie|august|septembrie|octombrie|noiembrie|decembrie) 20\d\d[^]*RCA[^]*Alerte active[^]*ITP[^]*calendar[^]*>5<[^]*în 5 zile[^]*CASCO/);
  assert.doesNotMatch(list, /Rovinietă/);
  assert.match(list, /Memo <b>1<\/b>[^]*<b>3<\/b> Alerte/);
});

test('an alert is added, changed and deleted', async () => {
  const b = browser();
  await join(b);
  const memo = (await b.post('/memo/nou?tip=altceva', { nume: 'Centrală' })).to;
  assert.equal((await b.post(`${memo}/alerta`, goodAlert)).to, memo);
  const path = /href="(\/alerta\/\d+)"/.exec((await b.get(memo)).html)[1];
  assert.match((await b.get(path)).html, /AutoMemo: Revizie pentru Centrala expira pe 01\.05\.2027, in 14 zile\./);
  await b.post(path, { ...goodAlert, nume: 'Revizie anuală', zile: '30', ora2: '12:30' });
  const saved = (await b.get(path)).html;
  assert.match(saved, /Revizie anuală/);
  assert.match(saved, /value="30" checked/);
  assert.match(saved, /name="ora2"[^>]*value="12:30"/);
  for (const bad of [{ nume: '' }, { data: '2027-02-30' }, { zile: '5' }, { ora1: '25:00' }, { ora2: '07:00' }, { nume: 'x'.repeat(61) }]) {
    assert.equal((await b.post(path, { ...goodAlert, ...bad })).status, 422, JSON.stringify(bad));
  }
  assert.match((await b.get(path)).html, /Revizie anuală/);
  assert.equal((await b.post(`${path}/sterge`, { x: '1' })).status, 422);
  assert.equal((await b.post(`${path}/sterge`, { sigur: 'da' })).to, memo);
  assert.equal((await b.get(path)).status, 404);
});

test('a memo is renamed and deleted with its alerts; text is escaped', async () => {
  const b = browser();
  await join(b);
  const memo = (await b.post('/memo/nou?tip=acte', { nume: '<b>x</b>', data0: '2027-06-14' })).to;
  assert.doesNotMatch((await b.get('/alerte')).html, /<b>x/);
  await b.post(`${memo}/modifica`, { nume: 'Acte' });
  assert.match((await b.get(memo)).html, /<h1>Acte</);
  assert.equal((await b.post('/memo/nou?tip=acte', { nume: 'Y', data0: '2027-13-01' })).status, 422);
  assert.equal((await b.post(`${memo}/sterge`, { sigur: 'da' })).to, '/memo');
  assert.equal((await pool.query('SELECT count(*)::int n FROM alerts')).rows[0].n, 0);
});

test('nobody reaches the memos of another account', async () => {
  const a = browser(), c = browser();
  await join(a);
  await join(c, '0799 999 999');
  const memo = (await a.post('/memo/nou?tip=acte', { nume: 'Secret', data0: '2027-06-14' })).to;
  const alert = /href="(\/alerta\/\d+)"/.exec((await a.get(memo)).html)[1];
  for (const p of [memo, `${memo}/modifica`, `${memo}/alerta`, alert]) assert.equal((await c.get(p)).status, 404, p);
  for (const [p, f] of [[`${memo}/modifica`, { nume: 'Z' }], [`${memo}/sterge`, { sigur: 'da' }], [`${memo}/alerta`, goodAlert], [alert, goodAlert], [`${alert}/sterge`, { sigur: 'da' }]]) {
    assert.equal((await c.post(p, f)).status, 404, p);
  }
  assert.doesNotMatch((await c.get('/alerte')).html + (await c.get('/memo')).html, /Secret/);
  assert.match((await a.get(alert)).html, /value="Buletin"/);
  assert.equal((await browser().get(memo)).to, '/intrare');
});

test('after the free period everything is readable but not editable', async () => {
  const b = browser();
  await join(b);
  const memo = (await b.post('/memo/nou?tip=acte', { nume: 'Acte', data0: '2027-06-14' })).to;
  await pool.query(`UPDATE users SET trial_ends_at = now() - interval '1 day'`);
  for (const p of ['/memo', '/alerte', '/cont', memo]) assert.equal((await b.get(p)).status, 200);
  assert.equal((await b.get('/memo/nou')).status, 403);
  assert.equal((await b.post(`${memo}/modifica`, { nume: 'Z' })).status, 403);
  assert.match((await b.get(memo)).html, /<h1>Acte</);
});

const jpeg = (mark, size = 200) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size, mark)]);
const packed = (thumb, picture) => { const n = Buffer.alloc(4); n.writeUInt32BE(thumb.length); return Buffer.concat([n, thumb, picture]); };
const upload = (b, memo, body = packed(jpeg(1), jpeg(2)), headers = {}) => fetch(`${base}${memo}/poze`, {
  method: 'POST', redirect: 'manual', body, headers: { origin: base, cookie: [...b.jar].map((c) => c.join('=')).join('; '), ...headers },
}).then(async (r) => ({ status: r.status, text: await r.text() }));
const photosOn = (page) => [...new Set([...page.html.matchAll(/\/poza\/(\d+)\/vezi/g)].map((m) => m[1]))];

test('photos: added, shown, reordered, deleted', async () => {
  const b = browser();
  await join(b);
  const memo = (await b.post('/memo/nou?tip=acte', { nume: 'Acte' })).to;
  assert.equal((await upload(b, memo)).status, 201);
  assert.equal((await upload(b, memo, packed(jpeg(3), jpeg(4, 700_000)))).status, 201);
  const [first, second] = photosOn(await b.get(memo));
  const file = await fetch(`${base}/poza/${second}`, { headers: { cookie: [...b.jar].map((c) => c.join('=')).join('; ') } });
  assert.equal(file.headers.get('content-type'), 'image/jpeg');
  assert.ok(Buffer.from(await file.arrayBuffer()).equals(jpeg(4, 700_000)));
  assert.match((await b.get('/memo')).html, new RegExp(`/poza/${first}/mica`));
  assert.match((await b.get(`/poza/${second}/vezi`)).html, new RegExp(`href="/poza/${second}" download="[A-Za-z0-9-]+-2\\.jpg"`));
  assert.equal((await b.post(`/poza/${second}/prima`, { x: '1' })).to, memo);
  assert.deepEqual(photosOn(await b.get(memo)), [second, first]);
  assert.equal((await b.post(`/poza/${second}/sterge`, { x: '1' })).status, 422);
  assert.equal((await b.post(`/poza/${second}/sterge`, { sigur: 'da' })).to, memo);
  assert.deepEqual(photosOn(await b.get(memo)), [first]);
  await b.post(`${memo}/sterge`, { sigur: 'da' });
  assert.equal((await pool.query('SELECT count(*)::int n FROM photos')).rows[0].n, 0);
});

test('photos: never more than 8, even sent at the same moment; only real JPEGs', async () => {
  const b = browser();
  await join(b);
  const memo = (await b.post('/memo/nou?tip=acte', { nume: 'Acte' })).to;
  const all = await Promise.all(Array.from({ length: 11 }, () => upload(b, memo)));
  assert.equal(all.filter((r) => r.status === 201).length, MAX_PHOTOS);
  assert.match(all.find((r) => r.status === 409).text, /cel mult 8 poze/);
  assert.doesNotMatch((await b.get(memo)).html, /id="poze"/);
  const html = Buffer.from('<html><script>alert(1)</script>'.repeat(10));
  for (const bad of [Buffer.alloc(0), html, packed(html, jpeg(1)), packed(jpeg(1), html), Buffer.alloc(50, 255)]) assert.equal((await upload(b, memo, bad)).status, 415);
  assert.equal((await upload(b, memo, packed(jpeg(1), jpeg(2, 950_000)))).status, 413);
  // A refused body must not leave the connection stuck for whatever comes next.
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let i = 0; i < 6; i++) {
      const big = await fetch(`${base}/intrare`, { method: 'POST', headers: { origin: base }, body: Buffer.alloc(950_000), signal: AbortSignal.timeout(2000) });
      assert.equal(big.status, 413);
      await big.text();
      assert.match(await (await fetch(`${base}/termeni`, { signal: AbortSignal.timeout(2000) })).text(), /Termeni/);
    }
  }));
});

test('photos of another account cannot be seen, added or deleted', async () => {
  const a = browser(), c = browser();
  await join(a);
  await join(c, '0799 999 999');
  const memo = (await a.post('/memo/nou?tip=acte', { nume: 'Acte' })).to;
  await upload(a, memo);
  const [id] = photosOn(await a.get(memo));
  for (const p of ['', '/mica', '/vezi']) {
    assert.equal((await c.get(`/poza/${id}${p}`)).status, 404);
    assert.equal((await browser().get(`/poza/${id}${p}`)).to, '/intrare');
  }
  assert.equal((await upload(c, memo)).status, 404);
  assert.equal((await upload(a, memo, undefined, { origin: 'https://evil.example' })).status, 403);
  for (const p of ['prima', 'sterge']) assert.equal((await c.post(`/poza/${id}/${p}`, { sigur: 'da' })).status, 404);
  assert.deepEqual(photosOn(await a.get(memo)), [id]);
  await pool.query(`UPDATE users SET trial_ends_at = now() - interval '1 day'`);
  assert.equal((await a.get(`/poza/${id}/vezi`)).status, 200);
  assert.equal((await upload(a, memo)).status, 403);
});

const contactsOn = (page) => [...page.html.matchAll(/href="\/contact\/(\d+)"/g)].map((m) => m[1]);
const ticked = (page) => [...page.html.matchAll(/name="cui" value="(\w+)" checked/g)].map((m) => m[1]);
const alertForm = { nume: 'RCA', data: '2027-05-01', zile: '7', ora1: '07:00', ora2: '' };
const alertsOf = (page) => [...page.html.matchAll(/href="\/alerta\/(\d+)"/g)].map((m) => m[1]);

test('contacts: added, chosen for an alert, changed, removed', async () => {
  const b = browser();
  await join(b);
  const memo = (await b.post('/memo/nou?tip=vehicul', { nume: 'B 1 AAA' })).to;
  const [rca, itp] = alertsOf(await b.get(memo));
  assert.doesNotMatch((await b.get(`/alerta/${rca}`)).html, /name="cui"/);
  assert.equal((await b.post(`/contact/nou?tip=telefon&alerta=${rca}`, { nume: ' Ana  <b>', adresa: '0722 000 111' })).to, `/alerta/${rca}`);
  assert.equal((await b.post('/contact/nou?tip=email', { nume: 'Birou', adresa: 'Birou@Exemplu.RO', toate: 'da' })).to, '/cont');
  const account = await b.get('/cont');
  assert.match(account.html, /Ana &#60;b&#62;.*0722 000 111/s);
  assert.match(account.html, /birou@exemplu\.ro/);
  const [ana, office] = contactsOn(account);
  assert.deepEqual(ticked(await b.get(`/alerta/${rca}`)), ['eu', office]);

  assert.equal((await b.post(`/alerta/${rca}`, alertForm)).status, 422, 'nobody ticked');
  assert.equal((await b.post(`/alerta/${rca}`, [...Object.entries(alertForm), ['cui', ana], ['cui', office]])).to, memo);
  assert.deepEqual(ticked(await b.get(`/alerta/${rca}`)), [ana, office]);
  assert.equal((await b.post(`/alerta/${rca}`, { ...alertForm, cui: ana })).to, memo);
  assert.deepEqual(ticked(await b.get(`/alerta/${rca}`)), [ana]);
  assert.deepEqual(ticked(await b.get(`/alerta/${itp}`)), ['eu', office]);
  await b.post(`${memo}/alerta`, { ...alertForm, nume: 'Revizie', cui: office });
  assert.deepEqual(ticked(await b.get(`/alerta/${alertsOf(await b.get(memo)).find((a) => ![rca, itp].includes(a) && Number(a) > Number(itp) + 2)}`)), [office]);

  assert.equal((await b.post(`/contact/${ana}`, { nume: 'Ana Pop', adresa: '0722 000 112' })).to, '/cont');
  assert.match((await b.get('/cont')).html, /0722 000 112/);
  assert.equal((await b.post(`/contact/${ana}/sterge`, { x: '1' })).status, 422);
  assert.equal((await b.post(`/contact/${ana}/sterge`, { sigur: 'da' })).to, '/cont');
  assert.deepEqual(ticked(await b.get(`/alerta/${rca}`)), ['eu'], 'an alert is never left with nobody');
});

test('contacts: bad ones refused, limits hold at the same moment', async () => {
  const b = browser();
  await join(b);
  const add = (tip, nume, adresa) => b.post(`/contact/nou?tip=${tip}`, { nume, adresa });
  for (const [t, n, a] of [['telefon', '', '0722000111'], ['telefon', 'x', '0212345678'], ['telefon', 'Eu', '0712 345 678'], ['telefon', 'x'.repeat(41), '0722000111'],
    ['email', 'x', 'nu'], ['email', 'x', 'a@b'], ['email', 'x', 'a b@c.ro'], ['email', 'x', '<a>@c.ro'], ['email', 'x', 'a@b.ro,c@d.ro']]) assert.equal((await add(t, n, a)).status, 422, a);
  const phones = await Promise.all(Array.from({ length: 8 }, (_, i) => add('telefon', 'P', `072200011${i}`)));
  assert.equal(phones.filter((r) => r.status === 303).length, 5);
  const emails = await Promise.all(Array.from({ length: 8 }, (_, i) => add('email', 'E', `e${i}@c.ro`)));
  assert.equal(emails.filter((r) => r.status === 303).length, 6);
  const account = await b.get('/cont');
  assert.doesNotMatch(account.html, /Adaugă (telefon|email)/);
  const last = contactsOn(account).pop();
  await b.post(`/contact/${last}/sterge`, { sigur: 'da' });
  const taken = /e\d@c\.ro/.exec((await b.get('/cont')).html)[0];
  assert.match((await add('email', 'E', taken)).html, /E deja în listă/);
});

test('contacts of another account cannot be seen, used or deleted', async () => {
  const a = browser(), c = browser();
  await join(a);
  await join(c, '0799 999 999');
  await a.post('/contact/nou?tip=email', { nume: 'Ana', adresa: 'ana@c.ro' });
  await c.post('/contact/nou?tip=email', { nume: 'Altul', adresa: 'altul@c.ro' });
  const [id] = contactsOn(await a.get('/cont'));
  assert.equal((await c.get(`/contact/${id}`)).status, 404);
  assert.equal((await c.post(`/contact/${id}`, { nume: 'x', adresa: 'x@c.ro' })).status, 404);
  assert.equal((await c.post(`/contact/${id}/sterge`, { sigur: 'da' })).status, 404);
  const memo = (await c.post('/memo/nou?tip=vehicul', { nume: 'C' })).to;
  const [alert] = alertsOf(await c.get(memo));
  assert.equal((await c.post(`/alerta/${alert}`, { ...alertForm, cui: id })).status, 422);
  await c.post(`/alerta/${alert}`, [...Object.entries(alertForm), ['cui', 'eu'], ['cui', id]]);
  assert.equal((await pool.query('SELECT count(*)::int n FROM alert_contacts')).rows[0].n, 0);
  await pool.query(`UPDATE users SET trial_ends_at = now() - interval '1 day'`);
  assert.equal((await a.post('/contact/nou?tip=email', { nume: 'x', adresa: 'x@c.ro' })).status, 403);
  assert.equal((await a.post(`/contact/${id}/sterge`, { sigur: 'da' })).to, '/cont');
});

test('one style: colours, sizes and corners only from tipar.css', async () => {
  const css = await (await fetch(`${base}/stil.css`)).text();
  const tokens = new Set([...(await (await fetch(`${base}/tipar.css`)).text()).matchAll(/^--([\w-]+):/gm)].map((m) => m[1]));
  assert.deepEqual([...css.matchAll(/#[0-9a-f]{3,8}\b/gi)].map((m) => m[0]).filter((c) => !['#0000', '#0005', '#stare'].includes(c)), []);
  assert.deepEqual([...css.matchAll(/font-size:(?!var\(|clamp\()[^;}]+/g)].map((m) => m[0]), []);
  const local = new Set(['pastila', 'bara', 'accent']);
  assert.deepEqual([...css.matchAll(/var\(--([\w-]+)/g)].map((m) => m[1]).filter((n) => !tokens.has(n) && !local.has(n)), []);
  const guide = await browser().get('/stil');
  assert.equal(guide.status, 200);
  for (const name of tokens) assert.match(guide.html, new RegExp(`(c|s|k)-${name}"`), name);
  assert.equal((await browser(offBase).get('/stil')).status, 404);
});
