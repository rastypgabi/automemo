// Romanian mobile numbers only, stored as +407xxxxxxxx.
export function normalizePhone(input) {
  const s = String(input ?? '').replace(/[\s().\-/]/g, '');
  const m = /^(?:\+40|0040|0)(7\d{8})$/.exec(s);
  return m ? `+40${m[1]}` : null;
}

export const showPhone = (p) => p.replace(/^\+40(\d{3})(\d{3})(\d{3})$/, '0$1 $2 $3');
