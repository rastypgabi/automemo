import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

export const CODE_MINUTES = 10;
export const MAX_ATTEMPTS = 5;
export const RESEND_SECONDS = 60;
export const CODES_PER_PHONE_HOUR = 5;
export const CODES_PER_IP_HOUR = 20;
export const SESSION_DAYS = 90;
export const TRIAL_DAYS = 60;

const sha = (s) => createHash('sha256').update(s).digest();
const newToken = () => randomBytes(32).toString('base64url');

export function createAuth({ pool, secret, sms }) {
  const mac = (kind, s) => createHmac('sha256', secret).update(`${kind}:${s}`).digest();

  async function tx(fn) {
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      const out = await fn(db);
      await db.query('COMMIT');
      return out;
    } catch (err) {
      await db.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      db.release();
    }
  }

  async function openSession(db, userId) {
    const token = newToken();
    await db.query(
      `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))`,
      [sha(token), userId, SESSION_DAYS],
    );
    return token;
  }

  return {
    // → { token } or { error: 'wait' | 'limit' | 'sms' }
    async sendCode(phone, ip) {
      const token = newToken();
      const code = String(randomInt(1_000_000)).padStart(6, '0');
      const ipHash = mac('ip', ip);
      const refused = await tx(async (db) => {
        // Same number or same address: one request at a time, so the limits can't be raced.
        for (const key of [`p${phone}`, `i${ipHash.toString('hex')}`].sort()) {
          await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [key]);
        }
        const { rows: [n] } = await db.query(
          `SELECT count(*) FILTER (WHERE phone = $1)::int AS phone,
                  count(*) FILTER (WHERE ip_hash = $2)::int AS ip,
                  coalesce(bool_or(phone = $1 AND created_at > now() - make_interval(secs => $3)), false) AS recent
             FROM login_codes
            WHERE (phone = $1 OR ip_hash = $2) AND created_at > now() - interval '1 hour'`,
          [phone, ipHash, RESEND_SECONDS],
        );
        if (n.recent) return 'wait';
        if (n.phone >= CODES_PER_PHONE_HOUR || n.ip >= CODES_PER_IP_HOUR) return 'limit';
        await db.query(
          `INSERT INTO login_codes (token_hash, phone, code_hash, ip_hash, expires_at)
           VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5))`,
          [sha(token), phone, mac('code', `${token}:${code}`), ipHash, CODE_MINUTES],
        );
        return null;
      });
      if (refused) return { error: refused };
      try {
        await sms.sendCode(phone, code, token);
      } catch (err) {
        console.error('SMS not sent:', err.message);
        return { error: 'sms' };
      }
      return { token };
    },

    async pending(token) {
      if (!token) return null;
      const { rows } = await pool.query(
        `SELECT phone, verified_at FROM login_codes WHERE token_hash = $1 AND expires_at > now()`, [sha(token)]);
      return rows[0] ?? null;
    },

    // → { session } for an existing account, { isNew: true } for an unknown number, or { error }
    async checkCode(token, code) {
      return tx(async (db) => {
        const { rows: [row] } = await db.query(
          `UPDATE login_codes SET attempts = attempts + 1
            WHERE token_hash = $1 AND expires_at > now() AND verified_at IS NULL AND attempts < $2
            RETURNING id, phone, code_hash, attempts`,
          [sha(token), MAX_ATTEMPTS],
        );
        if (!row) return { error: 'expired' };
        if (!timingSafeEqual(row.code_hash, mac('code', `${token}:${code}`))) {
          return { error: row.attempts >= MAX_ATTEMPTS ? 'expired' : 'wrong' };
        }
        const { rows: [user] } = await db.query('SELECT id FROM users WHERE phone = $1', [row.phone]);
        if (user) {
          await db.query('DELETE FROM login_codes WHERE id = $1', [row.id]);
          return { session: await openSession(db, user.id) };
        }
        // Fresh time to read the terms.
        await db.query(`UPDATE login_codes SET verified_at = now(), expires_at = now() + interval '30 minutes' WHERE id = $1`, [row.id]);
        return { isNew: true };
      });
    },

    async createAccount(token) {
      return tx(async (db) => {
        const { rows: [row] } = await db.query(
          `DELETE FROM login_codes WHERE token_hash = $1 AND verified_at IS NOT NULL AND expires_at > now() RETURNING phone`,
          [sha(token)],
        );
        if (!row) return { error: 'expired' };
        const { rows: [user] } = await db.query(
          `INSERT INTO users (phone, terms_accepted_at, trial_ends_at)
           VALUES ($1, now(), now() + make_interval(days => $2))
           ON CONFLICT (phone) DO UPDATE SET phone = excluded.phone RETURNING id`,
          [row.phone, TRIAL_DAYS],
        );
        return { session: await openSession(db, user.id) };
      });
    },

    async userOf(session) {
      if (!session) return null;
      const { rows } = await pool.query(
        `SELECT u.id, u.phone, u.trial_ends_at,
                greatest(0, ceil(extract(epoch FROM u.trial_ends_at - now()) / 86400))::int AS trial_days
           FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = $1 AND s.expires_at > now()`, [sha(session)]);
      return rows[0] ?? null;
    },

    signOut: (session) => pool.query('DELETE FROM sessions WHERE token_hash = $1', [sha(session)]),

    deleteAccount: (user) => tx(async (db) => {
      await db.query('DELETE FROM login_codes WHERE phone = $1', [user.phone]);
      await db.query('DELETE FROM users WHERE id = $1', [user.id]);
    }),

    async cleanUp() {
      await pool.query(`DELETE FROM login_codes WHERE created_at < now() - interval '1 day'`);
      await pool.query('DELETE FROM sessions WHERE expires_at < now()');
    },
  };
}
