import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { createAuth, SESSION_DAYS } from './auth.js';
import { createSms } from './sms.js';
import { normalizePhone } from './phone.js';
import { createMemos, KINDS, readAlert, readMemo } from './memos.js';
import { createContacts, MAX_CONTACTS, readContact } from './contacts.js';
import { createPhotos, MAX_PER_ACCOUNT, MAX_PHOTOS, MAX_UPLOAD, readUpload } from './photos.js';
import { GUIDE_CSS, styleGuide } from './style-guide.js';
import * as pages from './pages.js';

const PUBLIC = new URL('../public/', import.meta.url);
const TYPES = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const HEADERS = {
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self' blob:; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Robots-Tag': 'noindex, nofollow',
};
const ERRORS = {
  phone: 'Scrie un număr de mobil din România, de exemplu 0712 345 678.',
  wait: 'Ți-am trimis deja un cod. Așteaptă un minut, apoi cere altul.',
  limit: 'Ai cerut prea multe coduri. Încearcă din nou peste o oră.',
  sms: 'Nu am putut trimite codul. Încearcă din nou puțin mai târziu.',
  wrong: 'Codul nu e bun. Verifică-l și scrie-l din nou.',
  expired: 'Codul a expirat sau a fost greșit de prea multe ori. Cere unul nou.',
  terms: 'Ca să facem contul, bifează că ești de acord cu termenii.',
  confirm: 'Bifează mai întâi că vrei să ștergi.',
};

export function createApp({ pool, config }) {
  const sms = createSms(config.smsMode);
  const auth = createAuth({ pool, secret: config.secret, sms });
  const memos = createMemos(pool);
  const photos = createPhotos(pool);
  const contacts = createContacts(pool);
  // __Host- cookies need https; plain names are only for work on a local machine.
  const prefix = config.secure ? '__Host-' : '';
  const SESSION = `${prefix}automemo`;
  const LOGIN = `${prefix}automemo_cod`;

  const cookie = (name, value, seconds) =>
    `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${config.secure ? '; Secure' : ''}`;
  const cookies = (req) => Object.fromEntries((req.headers.cookie ?? '').split(';').map((c) => c.trim().split('=')).filter((p) => p.length === 2));
  const signedIn = (session) => [cookie(SESSION, session, SESSION_DAYS * 86400), cookie(LOGIN, '', 0)];
  // nginx sets X-Real-IP; the app's port is never open to the internet.
  const ipOf = (req) => req.headers['x-real-ip'] ?? req.socket.remoteAddress ?? '';

  function send(res, status, html, headers = {}) {
    res.writeHead(status, { ...HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
    res.end(html);
  }
  const go = (res, to, setCookie = []) => { res.writeHead(303, { ...HEADERS, Location: to, 'Set-Cookie': setCookie, 'Cache-Control': 'no-store' }); res.end(); };

  const say = (res, status, text) => { res.writeHead(status, { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(text); };

  async function readBody(req, max) {
    let size = 0;
    const parts = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size <= max) parts.push(chunk);
    }
    // Refused only after reading to the end (nginx stops at 1 MB): stopping halfway leaves the connection stuck for the next request.
    if (size > max) throw Object.assign(new Error('body too large'), { status: 413 });
    return Buffer.concat(parts);
  }
  const form = async (req) => new URLSearchParams((await readBody(req, 10_000)).toString());

  const routes = {
    'GET /': async ({ res, user }) => send(res, 200, pages.home({ user })),
    'GET /termeni': async ({ res }) => send(res, 200, pages.terms()),
    'GET /confidentialitate': async ({ res }) => send(res, 200, pages.privacy()),

    // The style guide, only while the site is being built.
    ...(config.smsMode === 'test' && {
      'GET /stil': async ({ res }) => send(res, 200, pages.doc('Tiparul AutoMemo', `<link rel="stylesheet" href="/stil-valori">${styleGuide()}`)),
      'GET /stil-valori': async ({ res }) => { res.writeHead(200, { ...HEADERS, 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'no-cache' }); res.end(GUIDE_CSS); },
    }),

    'GET /intrare': async ({ res, user }) => (user ? go(res, '/memo') : send(res, 200, pages.phone({}))),
    'POST /intrare': async ({ req, res, body }) => {
      const typed = body.get('telefon') ?? '';
      const phone = normalizePhone(typed);
      if (!phone) return send(res, 422, pages.phone({ typed, error: ERRORS.phone }));
      const out = await auth.sendCode(phone, ipOf(req));
      if (out.error) return send(res, out.error === 'sms' ? 503 : 429, pages.phone({ typed, error: ERRORS[out.error] }));
      go(res, '/cod', [cookie(LOGIN, out.token, 45 * 60)]);
    },

    'GET /cod': async ({ res, login }) => {
      const pending = await auth.pending(login);
      if (!pending) return go(res, '/intrare');
      if (pending.verified_at) return go(res, '/cont-nou');
      send(res, 200, pages.code({ phone: pending.phone, testCode: sms.testCode(login) }));
    },
    'POST /cod': async ({ res, login, body }) => {
      const pending = await auth.pending(login);
      if (!pending) return send(res, 422, pages.phone({ error: ERRORS.expired }));
      const code = (body.get('cod') ?? '').replace(/\D/g, '');
      const view = (error) => send(res, 422, pages.code({ phone: pending.phone, testCode: sms.testCode(login), error }));
      if (code.length !== 6) return view('Codul are 6 cifre.');
      const out = await auth.checkCode(login, code);
      if (out.error === 'expired') return send(res, 422, pages.phone({ error: ERRORS.expired }));
      if (out.error) return view(ERRORS[out.error]);
      if (out.isNew) return go(res, '/cont-nou');
      go(res, '/memo', signedIn(out.session));
    },

    'GET /cont-nou': async ({ res, login }) => {
      const pending = await auth.pending(login);
      if (!pending?.verified_at) return go(res, '/intrare');
      send(res, 200, pages.newAccount({ phone: pending.phone }));
    },
    'POST /cont-nou': async ({ res, login, body }) => {
      const pending = await auth.pending(login);
      if (!pending?.verified_at) return go(res, '/intrare');
      if (body.get('termeni') !== 'da') return send(res, 422, pages.newAccount({ phone: pending.phone, error: ERRORS.terms }));
      const out = await auth.createAccount(login);
      if (out.error) return go(res, '/intrare');
      go(res, '/memo', signedIn(out.session));
    },

    'POST /iesire': async ({ res, session }) => {
      if (session) await auth.signOut(session);
      go(res, '/', [cookie(SESSION, '', 0)]);
    },
  };

  // Pages of a signed-in member. ":id" is a number. "edit" routes need an active subscription or free period.
  const lost = (res) => send(res, 404, pages.message('Nu am găsit', 'Poate a fost șters. Întoarce-te la memo-urile tale.'));
  const confirmed = (body) => body.get('sigur') === 'da';
  const kindOf = (query) => (Object.hasOwn(KINDS, query.get('tip')) ? query.get('tip') : 'vehicul');
  async function picture(c, small) {
    const data = await photos.file(c.user.id, c.id, small);
    if (!data) return lost(c.res);
    c.res.writeHead(200, { ...HEADERS, 'Content-Type': 'image/jpeg', 'Content-Length': data.length, 'Cache-Control': 'private, max-age=3600' });
    c.res.end(data);
  }
  async function photoPage(c, error, status = 200) {
    const memoId = await photos.memoOf(c.user.id, c.id);
    if (!memoId) return lost(c.res);
    await c.show(pages.photo, { memo: await memos.get(c.user.id, memoId), id: c.id, error }, status);
  }
  const emptyAlert = { name: '', due: '', days_before: 7, first_time: '07:00', second_time: '11:00', to_owner: true, contact_ids: [] };
  const accountPage = async (c, data = {}, status = 200) => c.show(pages.account, { contacts: await contacts.list(c.user.id), ...data }, status);
  // Opened from an alert, the contact page goes back to that alert.
  const fromAlert = (c) => (/^\d{1,18}$/.test(c.query.get('alerta') ?? '') ? c.query.get('alerta') : null);
  const contactKind = (query) => (query.get('tip') === 'email' ? 'email' : 'telefon');
  const contactError = { full: (kind) => `Poți adăuga cel mult ${MAX_CONTACTS[kind]} ${kind === 'email' ? 'adrese de email' : 'telefoane, pe lângă al tău'}.`, taken: () => 'E deja în listă.' };
  const member = {
    'GET /memo': async (c) => c.show(pages.memoList, { memos: await memos.list(c.user.id) }),
    'GET /alerte': async (c) => c.show(pages.alertList, { alerts: await memos.alerts(c.user.id) }),
    'GET /cont': (c) => accountPage(c),
    'POST /cont/sterge': async (c) => {
      if (!confirmed(c.body)) return accountPage(c, { error: ERRORS.confirm }, 422);
      await auth.deleteAccount(c.user);
      go(c.res, '/', [cookie(SESSION, '', 0)]);
    },
    'GET /contact/nou': async (c) => c.show(pages.contact, { contact: { kind: contactKind(c.query) }, alertId: fromAlert(c) }),
    'POST /contact/nou': async (c) => {
      const contact = readContact(c.body, contactKind(c.query), c.user.phone);
      const out = contact.error ? null : await contacts.add(c.user.id, contact);
      const alertId = fromAlert(c);
      if (out !== 'ok') return c.show(pages.contact, { contact, alertId, error: contact.error ?? contactError[out](contact.kind) }, 422);
      go(c.res, alertId ? `/alerta/${alertId}` : '/cont');
    },
    'GET /contact/:id': async (c) => {
      const contact = await contacts.get(c.user.id, c.id);
      return contact ? c.show(pages.contact, { contact }) : lost(c.res);
    },
    'POST /contact/:id': async (c) => {
      const old = await contacts.get(c.user.id, c.id);
      if (!old) return lost(c.res);
      const contact = { id: old.id, ...readContact(c.body, old.kind, c.user.phone) };
      const out = contact.error ? null : await contacts.change(c.user.id, c.id, contact);
      if (out !== 'ok') return c.show(pages.contact, { contact, error: contact.error ?? contactError[out](old.kind) }, 422);
      go(c.res, '/cont');
    },
    'POST /contact/:id/sterge': async (c) => {
      const contact = await contacts.get(c.user.id, c.id);
      if (!contact) return lost(c.res);
      if (!confirmed(c.body)) return c.show(pages.contact, { contact, deleteError: ERRORS.confirm }, 422);
      await contacts.remove(c.user.id, c.id);
      go(c.res, '/cont');
    },
    'GET /memo/nou': async (c) => c.show(pages.newMemo, { kind: kindOf(c.query) }),
    'POST /memo/nou': async (c) => {
      const kind = kindOf(c.query);
      const typed = readMemo(c.body, kind);
      if (typed.error) return c.show(pages.newMemo, { kind, ...typed }, 422);
      go(c.res, `/memo/${await memos.create(c.user.id, kind, typed)}`);
    },
    'GET /memo/:id': async (c) => {
      const memo = await memos.get(c.user.id, c.id);
      return memo ? c.show(pages.memo, { memo }) : lost(c.res);
    },
    'POST /memo/:id/poze': async (c) => {
      const upload = readUpload(await readBody(c.req, MAX_UPLOAD));
      if (!upload) return say(c.res, 415, 'Fișierul nu e o poză pe care o putem citi.');
      const out = await photos.add(c.user.id, c.id, upload);
      if (out === 'lost') return say(c.res, 404, 'Memo-ul nu mai există.');
      if (out === 'full') return say(c.res, 409, `Poți avea cel mult ${MAX_PHOTOS} poze la un memo.`);
      if (out === 'account') return say(c.res, 409, `Ai ajuns la ${MAX_PER_ACCOUNT} de poze în cont.`);
      say(c.res, 201, 'ok');
    },
    'GET /poza/:id': (c) => picture(c, false),
    'GET /poza/:id/mica': (c) => picture(c, true),
    'GET /poza/:id/vezi': (c) => photoPage(c),
    'POST /poza/:id/prima': async (c) => {
      const memoId = await photos.memoOf(c.user.id, c.id);
      if (!memoId) return lost(c.res);
      await photos.makeFirst(c.user.id, c.id);
      go(c.res, `/memo/${memoId}`);
    },
    'POST /poza/:id/sterge': async (c) => {
      const memoId = await photos.memoOf(c.user.id, c.id);
      if (!memoId) return lost(c.res);
      if (!confirmed(c.body)) return photoPage(c, ERRORS.confirm, 422);
      await photos.remove(c.user.id, c.id);
      go(c.res, `/memo/${memoId}`);
    },
    'GET /memo/:id/modifica': async (c) => {
      const memo = await memos.get(c.user.id, c.id);
      return memo ? c.show(pages.editMemo, { memo, name: memo.name }) : lost(c.res);
    },
    'POST /memo/:id/modifica': async (c) => {
      const memo = await memos.get(c.user.id, c.id);
      if (!memo) return lost(c.res);
      const { name, error } = readMemo(new URLSearchParams({ nume: c.body.get('nume') ?? '' }), memo.kind);
      if (error) return c.show(pages.editMemo, { memo, name, error }, 422);
      await memos.rename(c.user.id, c.id, name);
      go(c.res, `/memo/${c.id}`);
    },
    'POST /memo/:id/sterge': async (c) => {
      const memo = await memos.get(c.user.id, c.id);
      if (!memo) return lost(c.res);
      if (!confirmed(c.body)) return c.show(pages.editMemo, { memo, name: memo.name, deleteError: ERRORS.confirm }, 422);
      await memos.remove(c.user.id, c.id);
      go(c.res, '/memo');
    },
    'GET /memo/:id/alerta': async (c) => {
      const memo = await memos.get(c.user.id, c.id);
      return memo ? c.show(pages.alert, { memo, alert: emptyAlert, contacts: await contacts.list(c.user.id) }) : lost(c.res);
    },
    'POST /memo/:id/alerta': async (c) => {
      const memo = await memos.get(c.user.id, c.id);
      if (!memo) return lost(c.res);
      const people = await contacts.list(c.user.id);
      const alert = readAlert(c.body, people);
      if (alert.error) return c.show(pages.alert, { memo, alert, contacts: people, error: alert.error }, 422);
      await memos.addAlert(c.user.id, c.id, alert);
      go(c.res, `/memo/${c.id}`);
    },
    'GET /alerta/:id': async (c) => {
      const alert = await memos.getAlert(c.user.id, c.id);
      return alert ? c.show(pages.alert, { alert, contacts: await contacts.list(c.user.id), memo: { id: alert.memo_id, name: alert.memo_name } }) : lost(c.res);
    },
    'POST /alerta/:id': async (c) => {
      const old = await memos.getAlert(c.user.id, c.id);
      if (!old) return lost(c.res);
      const people = await contacts.list(c.user.id);
      const alert = readAlert(c.body, people);
      if (alert.error) return c.show(pages.alert, { contacts: people, memo: { id: old.memo_id, name: old.memo_name }, alert: { ...old, ...alert }, error: alert.error }, 422);
      await memos.saveAlert(c.user.id, c.id, alert);
      go(c.res, `/memo/${old.memo_id}`);
    },
    'POST /alerta/:id/sterge': async (c) => {
      const old = await memos.getAlert(c.user.id, c.id);
      if (!old) return lost(c.res);
      if (!confirmed(c.body)) return c.show(pages.alert, { alert: old, contacts: await contacts.list(c.user.id), memo: { id: old.memo_id, name: old.memo_name }, deleteError: ERRORS.confirm }, 422);
      await memos.removeAlert(c.user.id, c.id);
      go(c.res, `/memo/${old.memo_id}`);
    },
  };
  // Without a subscription a member still sees everything, can remove other people's data, and can leave.
  const alwaysOpen = new Set(['GET /memo', 'GET /alerte', 'GET /cont', 'POST /cont/sterge', 'GET /contact/:id', 'POST /contact/:id/sterge', 'GET /memo/:id', 'GET /alerta/:id', 'GET /poza/:id', 'GET /poza/:id/mica', 'GET /poza/:id/vezi']);

  async function serveFile(path, res) {
    const type = TYPES[extname(path)];
    if (!type || !/^\/(fonts\/)?[\w-]+\.\w+$/.test(path)) return false;
    try {
      const data = await readFile(new URL(`.${path}`, PUBLIC));
      res.writeHead(200, { ...HEADERS, 'Content-Type': type, 'Cache-Control': path.startsWith('/fonts/') ? 'public, max-age=31536000' : 'no-cache' });
      res.end(data);
      return true;
    } catch (err) {
      if (err.code === 'ENOENT') return false;
      throw err;
    }
  }

  async function handler(req, res) {
    try {
      const { pathname: path, searchParams: query } = new URL(req.url, 'http://x');
      const method = req.method === 'HEAD' ? 'GET' : req.method;
      if (path === '/healthz') {
        await pool.query('SELECT 1');
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        return res.end('ok');
      }
      const id = /^\/(?:memo|alerta|poza|contact)\/(\d{1,18})(?=\/|$)/.exec(path)?.[1];
      const key = `${method} ${id ? path.replace(id, ':id') : path}`;
      const route = Object.hasOwn(routes, key) ? routes[key] : null;
      if (!route && !Object.hasOwn(member, key)) {
        if (method === 'GET' && await serveFile(path, res)) return;
        return send(res, 404, pages.message('Pagina nu există', 'Verifică adresa sau întoarce-te la început.'));
      }
      // Forms are accepted only from our own pages.
      if (method === 'POST' && req.headers.origin !== config.origin) {
        return send(res, 403, pages.message('Cerere refuzată', 'Deschide din nou pagina și încearcă încă o dată.'));
      }
      const jar = cookies(req);
      const session = jar[SESSION];
      const user = await auth.userOf(session);
      const ctx = { req, res, session, user, id, query, login: jar[LOGIN] ?? '', body: method === 'POST' && key !== 'POST /memo/:id/poze' ? await form(req) : null };
      if (route) return await route(ctx);
      if (!user) return go(res, '/intrare');
      ctx.show = async (page, data, status = 200) => send(res, status, page({ user, counts: await memos.counts(user.id), ...data }));
      if (user.trial_days <= 0 && !alwaysOpen.has(key)) return await ctx.show(pages.expired, {}, 403);
      await member[key](ctx);
    } catch (err) {
      if (!err.status) console.error(err);
      if (res.headersSent) return res.end();
      send(res, err.status ?? 500, pages.message('Ceva nu a mers', 'Încearcă din nou peste câteva minute.'));
    }
  }

  return { handler, auth };
}
