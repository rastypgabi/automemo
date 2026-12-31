export const MAX_PHOTOS = 8;
export const MAX_PER_ACCOUNT = 400;
export const MAX_UPLOAD = 900_000; // nginx on the server refuses bodies over 1 MB

const isJpeg = (b) => b.length > 100 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

// The browser sends: 4 bytes with the thumbnail's length, the thumbnail, the picture.
export function readUpload(body) {
  if (body.length < 8) return null;
  const n = body.readUInt32BE(0);
  if (n > 100_000 || n + 4 >= body.length) return null;
  const thumb = body.subarray(4, 4 + n);
  const picture = body.subarray(4 + n);
  return isJpeg(thumb) && isJpeg(picture) ? { thumb, picture } : null;
}

export function createPhotos(pool) {
  const MINE = 'memo_id IN (SELECT id FROM memos WHERE user_id = $2)';
  return {
    // → 'ok' | 'full' | 'account' | 'lost'
    async add(userId, memoId, { picture, thumb }) {
      const db = await pool.connect();
      try {
        await db.query('BEGIN');
        // One upload at a time per account, so the limits hold.
        await db.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);
        const { rows: [n] } = await db.query(
          `SELECT count(DISTINCT m.id) FILTER (WHERE m.id = $2)::int AS memo, count(p.id) FILTER (WHERE m.id = $2)::int AS here,
                  count(p.id)::int AS total, coalesce(max(p.position) FILTER (WHERE m.id = $2), 0) AS last
             FROM memos m LEFT JOIN photos p ON p.memo_id = m.id WHERE m.user_id = $1`, [userId, memoId]);
        const out = !n.memo ? 'lost' : n.here >= MAX_PHOTOS ? 'full' : n.total >= MAX_PER_ACCOUNT ? 'account' : 'ok';
        if (out === 'ok') {
          await db.query('INSERT INTO photos (memo_id, position, picture, thumb) VALUES ($1, $2, $3, $4)', [memoId, n.last + 1, picture, thumb]);
        }
        await db.query('COMMIT');
        return out;
      } catch (err) {
        await db.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        db.release();
      }
    },
    async file(userId, id, small) {
      const { rows } = await pool.query(`SELECT ${small ? 'thumb' : 'picture'} AS data FROM photos WHERE id = $1 AND ${MINE}`, [id, userId]);
      return rows[0]?.data ?? null;
    },
    async memoOf(userId, id) {
      const { rows } = await pool.query(`SELECT memo_id FROM photos WHERE id = $1 AND ${MINE}`, [id, userId]);
      return rows[0]?.memo_id ?? null;
    },
    makeFirst: (userId, id) => pool.query(
      `UPDATE photos p SET position = (SELECT min(position) - 1 FROM photos o WHERE o.memo_id = p.memo_id) WHERE id = $1 AND ${MINE}`, [id, userId]),
    remove: (userId, id) => pool.query(`DELETE FROM photos WHERE id = $1 AND ${MINE}`, [id, userId]),
  };
}
