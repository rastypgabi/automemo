// Makes the chosen photos small, then sends them one by one. Redrawing also drops the location saved by the phone.
{
  const field = document.getElementById('poze');
  const status = document.getElementById('stare');
  const MAX = 800_000;

  const jpeg = (img, side, quality) => new Promise((ok, no) => {
    const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    c.toBlob((b) => (b ? ok(b) : no(new Error('format'))), 'image/jpeg', quality);
  });

  async function prepare(file) {
    const img = new Image();
    img.src = URL.createObjectURL(file);
    try {
      await img.decode();
      const thumb = await jpeg(img, 320, 0.75);
      for (const [side, quality] of [[1600, 0.82], [1600, 0.65], [1300, 0.6], [900, 0.6]]) {
        const picture = await jpeg(img, side, quality);
        if (picture.size <= MAX) {
          const size = new DataView(new ArrayBuffer(4));
          size.setUint32(0, thumb.size);
          return new Blob([size, thumb, picture]);
        }
      }
      throw new Error('format');
    } catch {
      throw new Error(`„${file.name}” nu a putut fi citită. Încearcă o poză JPG sau PNG.`);
    } finally {
      URL.revokeObjectURL(img.src);
    }
  }

  async function send(file) {
    const body = await prepare(file);
    let res;
    try {
      res = await fetch(field.dataset.catre, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body });
    } catch {
      throw new Error('Nu e legătură la internet. Încearcă din nou.');
    }
    if (res.redirected) throw new Error('Nu mai ești conectat. Intră din nou în cont.');
    if (!res.ok) {
      const text = res.headers.get('Content-Type')?.startsWith('text/plain') ? await res.text() : '';
      throw new Error(text || 'Poza nu a putut fi salvată. Încearcă din nou.');
    }
  }

  try {
    const left = sessionStorage.getItem('poze');
    if (left) { status.textContent = left; status.className = 'eroare'; sessionStorage.removeItem('poze'); }
  } catch { /* no storage: only the message after a partial upload is lost */ }

  // The gallery: the arrows show only when there is something more on that side.
  const strip = document.querySelector('.sir');
  const [before, after] = document.querySelectorAll('.sageata');
  const arrows = () => {
    before.hidden = strip.scrollLeft < 5;
    after.hidden = strip.scrollLeft + strip.clientWidth > strip.scrollWidth - 5;
  };
  const move = (way) => strip.scrollBy({ left: way * strip.clientWidth * 0.68, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  before.addEventListener('click', () => move(-1));
  after.addEventListener('click', () => move(1));
  strip.addEventListener('scroll', arrows, { passive: true });
  addEventListener('resize', arrows);
  try {
    if (sessionStorage.getItem('poza-noua')) { sessionStorage.removeItem('poza-noua'); strip.scrollLeft = strip.scrollWidth; }
  } catch { /* the gallery then starts from the first photo */ }
  arrows();

  field?.addEventListener('change', async () => {
    const files = [...field.files];
    if (!files.length) return;
    field.disabled = true;
    status.className = '';
    let sent = 0, problem = '';
    for (const file of files) {
      status.textContent = files.length > 1 ? `Se încarcă poza ${sent + 1} din ${files.length}…` : 'Se încarcă poza…';
      try { await send(file); sent++; } catch (err) { problem = err.message; break; }
    }
    if (sent) {
      try { sessionStorage.setItem('poza-noua', '1'); if (problem) sessionStorage.setItem('poze', problem); } catch { /* as above */ }
      return location.reload();
    }
    status.textContent = problem;
    status.className = 'eroare';
    field.disabled = false;
    field.value = '';
  });
}
