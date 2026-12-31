export const KINDS = {
  vehicul: { label: 'Vehicul', field: 'Număr sau serie de șasiu', example: 'B 123 ABC', suggested: ['RCA', 'ITP', 'Rovinietă', 'CASCO'] },
  acte: { label: 'Acte', field: 'Nume', example: 'Acte personale', suggested: ['Buletin', 'Pașaport', 'Permis auto'] },
  altceva: { label: 'Altceva', field: 'Nume', example: 'Centrală, chirie, medic', suggested: [] },
};
export const DAYS = [1, 2, 7, 14, 30];

const cleanName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const nameError = (s) => (!s ? 'Scrie un nume.' : s.length > 60 ? 'Numele poate avea cel mult 60 de caractere.' : null);

export function readDate(s) {
  if (!/^20\d\d-\d\d-\d\d$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s) ? s : null;
}

export function readMemo(body, kind) {
  const name = cleanName(body.get('nume'));
  const dates = {};
  let error = nameError(name);
  KINDS[kind].suggested.forEach((_, i) => {
    const typed = body.get(`data${i}`) ?? '';
    dates[i] = typed;
    if (typed && !readDate(typed)) error ??= 'Una dintre date nu e bună. Verifică ziua, luna și anul.';
  });
  return { name, dates, error };
}

// Contacts are the account's own; without any, the message goes to the account's number.
export function readAlert(body, contacts = []) {
  const picked = new Set(body.getAll('cui'));
  const a = {
    to_owner: !contacts.length || picked.has('eu'), contact_ids: contacts.map((c) => c.id).filter((id) => picked.has(id)),
    name: cleanName(body.get('nume')), due: body.get('data') ?? '', days_before: Number(body.get('zile')),
    first_time: body.get('ora1') ?? '', second_time: body.get('ora2') ?? '',
  };
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  a.error = nameError(a.name)
    ?? (a.due && !readDate(a.due) ? 'Data nu e bună. Verifică ziua, luna și anul.' : null)
    ?? (!DAYS.includes(a.days_before) ? 'Alege cu câte zile înainte te anunțăm.' : null)
    ?? (!time.test(a.first_time) || (a.second_time && !time.test(a.second_time)) ? 'Scrie orele ca 07:00.' : null)
    ?? (a.second_time && a.second_time <= a.first_time ? 'A doua oră trebuie să fie după prima.' : null)
    ?? (!a.to_owner && !a.contact_ids.length ? 'Bifează cel puțin un telefon sau un email.' : null);
  return a;
}

const TODAY = `(now() AT TIME ZONE 'Europe/Bucharest')::date`;
const ALERT = `a.id, a.memo_id, a.name, to_char(a.due_on, 'YYYY-MM-DD') AS due, a.due_on - ${TODAY} AS days_left, a.days_before,
  to_char(a.first_time, 'HH24:MI') AS first_time, coalesce(to_char(a.second_time, 'HH24:MI'), '') AS second_time,
  a.to_owner, ARRAY(SELECT contact_id::text FROM alert_contacts WHERE alert_id = a.id) AS contact_ids, m.name AS memo_name, m.kind`;

// Every query carries the user's id, so nobody reaches another account's memos by changing the address.
export function createMemos(pool) {
  const one = async (sql, args) => (await pool.query(sql, args)).rows[0] ?? null;
  return {
    counts: (userId) => one(
      `SELECT count(DISTINCT m.id)::int AS memos, count(a.due_on)::int AS alerts
         FROM memos m LEFT JOIN alerts a ON a.memo_id = m.id WHERE m.user_id = $1`, [userId]),

    // The memo with the closest date first; those without dates last.
    list: async (userId) => (await pool.query(
      `SELECT m.id, m.name, m.kind, n.expired, n.active,
              (SELECT id FROM photos WHERE memo_id = m.id ORDER BY position, id LIMIT 1) AS photo
         FROM memos m LEFT JOIN LATERAL (
           SELECT min(due_on) AS due_on, count(*) FILTER (WHERE due_on < ${TODAY})::int AS expired, count(*) FILTER (WHERE due_on >= ${TODAY})::int AS active
             FROM alerts WHERE memo_id = m.id) n ON true
        WHERE m.user_id = $1 ORDER BY n.due_on NULLS LAST, m.id`, [userId])).rows,

    alerts: async (userId) => (await pool.query(
      `SELECT ${ALERT} FROM alerts a JOIN memos m ON m.id = a.memo_id
        WHERE m.user_id = $1 AND a.due_on IS NOT NULL ORDER BY a.due_on, a.id`, [userId])).rows,

    async get(userId, id) {
      const memo = await one('SELECT id, name, kind FROM memos WHERE id = $1 AND user_id = $2', [id, userId]);
      if (memo) {
        memo.alerts = (await pool.query(
          `SELECT ${ALERT} FROM alerts a JOIN memos m ON m.id = a.memo_id WHERE m.id = $1 ORDER BY a.due_on NULLS LAST, a.id`, [id])).rows;
        memo.photos = (await pool.query('SELECT id FROM photos WHERE memo_id = $1 ORDER BY position, id', [id])).rows.map((p) => p.id);
      }
      return memo;
    },

    async create(userId, kind, { name, dates }) {
      const names = KINDS[kind].suggested;
      const row = await one(
        `WITH m AS (INSERT INTO memos (user_id, kind, name) VALUES ($1, $2, $3) RETURNING id),
              a AS (INSERT INTO alerts (memo_id, name, due_on)
                    SELECT m.id, s.name, s.due FROM m, unnest($4::text[], $5::date[]) WITH ORDINALITY AS s(name, due, n) ORDER BY s.n)
         SELECT id FROM m`, [userId, kind, name, names, names.map((_, i) => dates[i] || null)]);
      return row.id;
    },
    rename: (userId, id, name) => pool.query('UPDATE memos SET name = $3 WHERE id = $1 AND user_id = $2', [id, userId, name]),
    remove: (userId, id) => pool.query('DELETE FROM memos WHERE id = $1 AND user_id = $2', [id, userId]),

    getAlert: (userId, id) => one(`SELECT ${ALERT} FROM alerts a JOIN memos m ON m.id = a.memo_id WHERE a.id = $1 AND m.user_id = $2`, [id, userId]),
    addAlert: (userId, memoId, a) => pool.query(
      `WITH a AS (INSERT INTO alerts (memo_id, name, due_on, days_before, first_time, second_time, to_owner)
                  SELECT id, $3, $4, $5, $6, $7, $8 FROM memos WHERE id = $1 AND user_id = $2 RETURNING id)
       INSERT INTO alert_contacts SELECT a.id, c.id FROM a, contacts c WHERE c.user_id = $2 AND c.id = ANY($9::bigint[])`,
      [memoId, userId, a.name, a.due || null, a.days_before, a.first_time, a.second_time || null, a.to_owner, a.contact_ids]),
    saveAlert: (userId, id, a) => pool.query(
      `WITH a AS (UPDATE alerts SET name = $3, due_on = $4, days_before = $5, first_time = $6, second_time = $7, to_owner = $8
                   WHERE id = $1 AND memo_id IN (SELECT id FROM memos WHERE user_id = $2) RETURNING id),
            d AS (DELETE FROM alert_contacts WHERE alert_id IN (SELECT id FROM a) AND contact_id <> ALL ($9::bigint[]))
       INSERT INTO alert_contacts SELECT a.id, c.id FROM a, contacts c WHERE c.user_id = $2 AND c.id = ANY($9::bigint[]) ON CONFLICT DO NOTHING`,
      [id, userId, a.name, a.due || null, a.days_before, a.first_time, a.second_time || null, a.to_owner, a.contact_ids]),
    removeAlert: (userId, id) => pool.query(
      'DELETE FROM alerts WHERE id = $1 AND memo_id IN (SELECT id FROM memos WHERE user_id = $2)', [id, userId]),
  };
}
