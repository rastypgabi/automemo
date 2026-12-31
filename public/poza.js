// Hands the photo to the phone's own share sheet. The button stays hidden where the browser has none.
{
  const button = document.getElementById('trimite');
  const status = document.getElementById('stare');
  const type = { type: 'image/jpeg' };
  let file;
  if (navigator.canShare?.({ files: [new File(['x'], 'x.jpg', type)] })) button.hidden = false;
  button.addEventListener('click', async () => {
    status.textContent = '';
    try {
      if (!file) {
        const res = await fetch(button.dataset.poza);
        if (!res.ok || res.redirected) throw new Error('photo');
        file = new File([await res.blob()], button.dataset.nume, type);
      }
      await navigator.share({ files: [file] });
    } catch (err) {
      if (err.name === 'AbortError') return;
      // A slow connection can outlast the tap; the photo is here now, so a second tap works.
      status.textContent = err.name === 'NotAllowedError' ? 'Poza e pregătită. Mai apasă o dată.' : 'Poza nu a putut fi trimisă. Încearcă din nou.';
    }
  });
}
