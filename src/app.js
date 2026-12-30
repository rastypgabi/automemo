import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { createAuth, SESSION_DAYS } from './auth.js';
import { createSms } from './sms.js';
import { normalizePhone } from './phone.js';
import * as pages from './pages.js';

const PUBLIC = new URL('../public/', import.meta.url);
const TYPES = { '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const HEADERS = {
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'self'",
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
  confirm: 'Bifează că vrei să ștergi contul.',
};

export function createApp({ pool, config }) {
  const sms = createSms(config.smsMode);
  const auth = createAuth({ pool, secret: config.secret, sms });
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

  async function form(req) {
    let size = 0;
    const parts = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 10_000) throw Object.assign(new Error('form too large'), { status: 413 });
      parts.push(chunk);
    }
    return new URLSearchParams(Buffer.concat(parts).toString());
  }

  const routes = {
    'GET /': async ({ res, user }) => send(res, 200, pages.home({ user })),
    'GET /termeni': async ({ res }) => send(res, 200, pages.terms()),
    'GET /confidentialitate': async ({ res }) => send(res, 200, pages.privacy()),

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

    'GET /memo': async ({ res, user }) => (user ? send(res, 200, pages.memo({ user })) : go(res, '/intrare')),
    'GET /cont': async ({ res, user }) => (user ? send(res, 200, pages.account({ user })) : go(res, '/intrare')),
    'POST /iesire': async ({ res, session }) => {
      if (session) await auth.signOut(session);
      go(res, '/', [cookie(SESSION, '', 0)]);
    },
    'POST /cont/sterge': async ({ res, user, body }) => {
      if (!user) return go(res, '/intrare');
      if (body.get('sigur') !== 'da') return send(res, 422, pages.account({ user, error: ERRORS.confirm }));
      await auth.deleteAccount(user);
      go(res, '/', [cookie(SESSION, '', 0)]);
    },
  };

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
      const path = new URL(req.url, 'http://x').pathname;
      const method = req.method === 'HEAD' ? 'GET' : req.method;
      if (path === '/healthz') {
        await pool.query('SELECT 1');
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        return res.end('ok');
      }
      const route = routes[`${method} ${path}`];
      if (!route) {
        if (method === 'GET' && await serveFile(path, res)) return;
        return send(res, 404, pages.message('Pagina nu există', 'Verifică adresa sau întoarce-te la început.'));
      }
      // Forms are accepted only from our own pages.
      if (method === 'POST' && req.headers.origin !== config.origin) {
        return send(res, 403, pages.message('Cerere refuzată', 'Deschide din nou pagina și încearcă încă o dată.'));
      }
      const jar = cookies(req);
      const session = jar[SESSION];
      await route({
        req, res, session, login: jar[LOGIN] ?? '',
        user: await auth.userOf(session),
        body: method === 'POST' ? await form(req) : null,
      });
    } catch (err) {
      if (!err.status) console.error(err);
      if (res.headersSent) return res.end();
      send(res, err.status ?? 500, pages.message('Ceva nu a mers', 'Încearcă din nou peste câteva minute.'));
    }
  }

  return { handler, auth };
}
