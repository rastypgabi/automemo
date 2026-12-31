import { readFileSync } from 'node:fs';
import { ICONS, icon, calendar } from './icons.js';

// Read from the real file, so this page can never show something else than what the app uses.
const TOKENS = [...readFileSync(new URL('../public/tipar.css', import.meta.url), 'utf8').matchAll(/^--([\w-]+):([^;]+); \/\* (.+) \*\/$/gm)]
  .map(([, name, value, use]) => ({ name, value, use }));
const colours = TOKENS.filter((t) => t.value.startsWith('#'));
const sizes = TOKENS.filter((t) => ['titlu', 'subtitlu', 'nume', 'text', 'mic'].includes(t.name));
const corners = TOKENS.filter((t) => t.name.startsWith('colt'));
const words = (name) => (name[0].toUpperCase() + name.slice(1)).replace(/-/g, ' ').replace('Rosu', 'Roșu').replace('inchis', 'închis').replace('Colt', 'Colț');

export const styleGuide = () => `<link rel="stylesheet" href="/ghid.css"><main class="ghid"><h1>Tiparul AutoMemo</h1>
<section><h2>Culori</h2><div class="culori">${colours.map((t) => `<div><i class="c-${t.name}"></i><strong>${words(t.name)}</strong><span>${t.value}</span><p>${t.use}</p></div>`).join('')}</div></section>
<section><h2>Scris</h2><p>Fontul este Lato, în trei grosimi: <span>normal</span>, <b class="bold">gros</b> și <strong>foarte gros</strong>.</p>${sizes.map((t) => `<div class="scris"><span class="s-${t.name}">Expiră pe 10 februarie</span><em>${words(t.name)}, ${t.value}. ${t.use}</em></div>`).join('')}</section>
<section><h2>Iconuri</h2><p>Linie simplă, capete rotunde, culoarea textului de lângă. Un icon stă lângă un cuvânt; singur apare la plus, la cont și la modificare, în buton rotund. Calendarul are în el numărul de zile.</p><div class="iconuri">${Object.entries(ICONS).map(([key, [label]]) => `<div>${icon(key)}${label}</div>`).join('')}</div></section>
<section><h2>Desene</h2><div class="desene">${[['vehicul', 'Vehicul'], ['acte', 'Acte'], ['altceva', 'Altceva']].map(([k, l]) => `<div><img class="poza" src="/${k}.svg" alt="">${l}</div>`).join('')}</div></section>
<section><h2>Butoane</h2><div class="sirul"><span class="buton">${icon('plus')}Memo</span><span class="buton portocaliu">${icon('alerta')}Alertă</span><span class="buton rosu">${icon('sterge')}Șterge definitiv</span></div><p>Negru pentru memo, portocaliu pentru alertă, roșu numai la ștergere.</p></section>
<section><h2>Câmpuri</h2><div class="campuri"><label>Nume<input value="Golf B 101 AMO" readonly></label><label class="bifa"><input type="checkbox" checked><span>Bifă</span></label><p class="eroare">Scrie un nume.</p><p class="test">Avertizare</p></div></section>
<section><h2>Termene</h2><div class="campuri portocaliu termene">${[[' expirat', '10', 'RCA', '3'], ['', '06', 'Rovinietă', '6']].map(([c, d, n, l]) => `<div class="termen${c}"><span class="zi">${d}</span><span class="ce"><strong>${n}</strong>Golf B 101 AMO</span><b>${calendar(l)}</b></div>`).join('')}</div></section>
<section><h2>Colțuri</h2><div class="sirul">${corners.map((t) => `<div class="colt k-${t.name}"><strong>${words(t.name)}, ${t.value}</strong>${t.use}</div>`).join('')}</div></section></main>`;
export const GUIDE_CSS = colours.map((t) => `.c-${t.name}{background:var(--${t.name})}`).concat(sizes.map((t) => `.s-${t.name}{font-size:var(--${t.name})}`), corners.map((t) => `.k-${t.name}{border-radius:var(--${t.name})}`)).join('\n');
