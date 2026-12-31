import { normalizePhone } from './phone.js';

// With the account's own number there are 6 phones.
export const MAX_CONTACTS = { telefon: 5, email: 6 };

const EMAIL = /^[^\s@<>()",;:\\[\]]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;

export function readContact(body, kind, ownPhone) {
  const c = { kind, name: String(body.get('nume') ?? '').replace(/\s+/g, ' ').trim(), typed: (body.get('adresa') ?? '').trim(), all: body.get('toate') === 'da' };
  c.address = kind === 'telefon' ? normalizePhone(c.typed) : c.typed.toLowerCase();
  const valid = kind === 'telefon' ? c.address : c.address.length <= 254 && EMAIL.test(c.address);
  c.error = !c.name ? 'Scrie un nume, de exemplu Ana sau Birou.'
    : c.name.length > 40 ? 'Numele poate avea cel mult 40 de caractere.'
    : !valid ? (kind === 'telefon' ? 'Scrie un număr de mobil din România, de exemplu 0712 345 678.' : 'Scrie o adresă de email, de exemplu ana@exemplu.ro.')
    : c.address === ownPhone ? 'Acesta e numărul tău, îl ai deja în listă.' : null;
  return c;
}

export function createContacts(pool) {
  const taken = (err) => { if (err.code === '23505') return 'taken'; throw err; };
  return {
    list: async (userId) => (await pool.query(
      'SELECT id, kind, name, address FROM contacts WHERE user_id = $1 ORDER BY kind DESC, id', [userId])).rows,
    get: async (userId, id) => (await pool.query(
      'SELECT id, kind, name, address FROM contacts WHERE id = $1 AND user_id = $2', [id, userId])).rows[0] ?? null,

    // → 'ok' | 'full' | 'taken'
    async add(userId, c) {
      const db = await pool.connect();
      try {
        await db.query('BEGIN');
        // One at a time per account, so the limit holds.
        await db.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);
        const { rows: [{ n }] } = await db.query('SELECT count(*)::int AS n FROM contacts WHERE user_id = $1 AND kind = $2', [userId, c.kind]);
        if (n >= MAX_CONTACTS[c.kind]) { await db.query('ROLLBACK'); return 'full'; }
        const { rows: [{ id }] } = await db.query(
          'INSERT INTO contacts (user_id, kind, name, address) VALUES ($1, $2, $3, $4) RETURNING id', [userId, c.kind, c.name, c.address]);
        if (c.all) {
          await db.query('INSERT INTO alert_contacts SELECT a.id, $2 FROM alerts a JOIN memos m ON m.id = a.memo_id WHERE m.user_id = $1', [userId, id]);
        }
        await db.query('COMMIT');
        return 'ok';
      } catch (err) {
        await db.query('ROLLBACK').catch(() => {});
        return taken(err);
      } finally {
        db.release();
      }
    },
    change: (userId, id, c) => pool.query('UPDATE contacts SET name = $3, address = $4 WHERE id = $1 AND user_id = $2', [id, userId, c.name, c.address])
      .then(() => 'ok', taken),
    // An alert left with nobody goes back to the account's own number.
    async remove(userId, id) {
      await pool.query(
        `UPDATE alerts a SET to_owner = true
          WHERE NOT to_owner AND memo_id IN (SELECT id FROM memos WHERE user_id = $2)
            AND EXISTS (SELECT 1 FROM alert_contacts WHERE alert_id = a.id AND contact_id = $1)
            AND NOT EXISTS (SELECT 1 FROM alert_contacts WHERE alert_id = a.id AND contact_id <> $1)`, [id, userId]);
      await pool.query('DELETE FROM contacts WHERE id = $1 AND user_id = $2', [id, userId]);
    },
  };
}
