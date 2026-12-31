// One set: 24 by 24, a line of 2.2 with round ends, in the colour of the text beside it.
export const ICONS = {
  plus: ['Adaugă', '<path d="M12 4v16M4 12h16"/>'],
  inapoi: ['Înapoi', '<path d="M15 5l-7 7 7 7"/>'],
  inainte: ['Înainte', '<path d="M9 5l7 7-7 7"/>'],
  cont: ['Contul meu', '<circle cx="12" cy="8" r="4.2"/><path d="M4 21c0-4.400 3.600-7 8-7s8 2.600 8 7"/>'],
  modifica: ['Modifică', '<path d="M4 20l1-4.500L16 4.500 19.500 8l-11 11zM13.500 7l3.500 3.500"/>'],
  da: ['Da', '<path d="M4.500 12.500l5 5L19.500 7"/>'],
  nu: ['Nu', '<path d="M6 6l12 12M18 6L6 18"/>'],
  sterge: ['Șterge', '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>'],
  poza: ['Poză', '<path d="M4 8h3.500L9 5h6l1.500 3H20v11H4z"/><circle cx="12" cy="13" r="3.200"/>'],
  principala: ['Poza principală', '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/>'],
  trimite: ['Trimite', '<path d="M17.500 5.500L6 12l11.500 6.500"/><g fill="currentColor"><circle cx="17.800" cy="5.300" r="2.600"/><circle cx="5.800" cy="12" r="2.600"/><circle cx="17.800" cy="18.700" r="2.600"/></g>'],
  descarca: ['Descarcă', '<path d="M12 3.500V15M7.500 10.500L12 15l4.500-4.500M4.500 20.500h15"/>'],
  data: ['Data', '<rect x="4" y="5.500" width="16" height="15" rx="2"/><path d="M4 10.500h16M8.500 3v4M15.500 3v4"/>'],
  ora: ['Ora', '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.200 2"/>'],
  telefon: ['Telefon', '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 17.500h2"/>'],
  email: ['Email', '<rect x="3" y="5.500" width="18" height="13" rx="2"/><path d="M4 7.500l8 6 8-6"/>'],
  alerta: ['Alertă', '<path d="M5.500 16.500c1.800-1.500 2-3.500 2-6a4.500 4.500 0 0 1 9 0c0 2.500.2 4.500 2 6zM10 20h4"/>'],
  iesire: ['Ieșire', '<path d="M13 4H5v16h8M10 12h10M16 8l4 4-4 4"/>'],
};
export const icon = (name) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name][1]}</svg>`;
// A wall calendar with the number of days on its page, in the colour of the text beside it.
export const calendar = (days) => `<span class="calendar${days > 99 ? ' lung' : ''}" aria-hidden="true"><svg viewBox="0 0 48 48"><path fill="currentColor" fill-rule="evenodd" d="M7 6h34a6 6 0 0 1 6 6v29a6 6 0 0 1-6 6H7a6 6 0 0 1-6-6V12a6 6 0 0 1 6-6zM4 18v22.500a3.500 3.500 0 0 0 3.500 3.500h33a3.500 3.500 0 0 0 3.500-3.500V18zM9 11.500a4.500 4.500 0 1 0 9 0 4.500 4.500 0 1 0-9 0zM30 11.500a4.500 4.500 0 1 0 9 0 4.500 4.500 0 1 0-9 0z"/><path fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" d="M13.500 3v8M34.500 3v8"/></svg><span>${days}</span></span>`;
