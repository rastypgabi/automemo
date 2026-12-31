import { DAYS, KINDS } from './memos.js';
import { MAX_CONTACTS } from './contacts.js';
import { icon, calendar } from './icons.js';
import { MAX_PHOTOS } from './photos.js';
import { showPhone } from './phone.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const zile = (n) => (n === 1 ? 'o zi' : `${n}${n % 100 >= 20 || (n > 0 && n % 100 === 0) ? ' de' : ''} zile`);

export const doc = (title, body, cls = '') => `<!doctype html>
<html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><link rel="icon" href="/logo.svg"><link rel="stylesheet" href="/tipar.css"><link rel="stylesheet" href="/stil.css"></head>
<body class="${cls}">${body}</body></html>`;

const logo = (n) => `<img src="/logo.svg" alt="" width="${n}" height="${n}">`;
const err = (e) => (e ? `<p class="eroare" role="alert">${esc(e)}</p>` : '');
const footer = `<footer class="negru"><div class="lat subsol">${logo(38)}<span>[Datele firmei]</span><a href="/termeni">Termeni</a><a href="/confidentialitate">Confidențialitate</a></div></footer>`;
const header = (user) => `<header class="negru"><div class="lat cap"><a class="marca" href="/">${logo(44)}AutoMemo</a><a class="buton alb" href="${user ? '/memo' : '/intrare'}">${user ? 'Contul meu' : 'Intră în cont'}</a></div></header>`;

const faq = [
  ['Ce este un memo?', 'Un număr de mașină, o serie de șasiu sau orice altceva pentru care vrei să ții minte termene.'],
  ['Pot urmări și altceva decât mașini?', 'Da. De exemplu acte, plăți sau programări.'],
  ['Am nevoie de parolă?', 'Nu. De fiecare dată când intri în cont îți trimitem un cod prin SMS.'],
];

export const home = ({ user }) => doc('AutoMemo', `${header(user)}
<section class="portocaliu"><div class="lat erou"><div><h1>Îți reamintește ce ai de plătit și nu numai.</h1>
<p>Pui o dată termenele pentru RCA, ITP, rovinietă sau acte. Te anunțăm prin SMS și email înainte să expire.</p>
<a class="buton negru" href="${user ? '/memo' : '/intrare'}">${user ? 'Deschide AutoMemo' : 'Încearcă 60 de zile gratuit'}</a></div>
<div class="desen"><p class="sms"><small>Exemplu, 07:00</small>AutoMemo: Rovinieta pentru B 202 AMO expira in 2 zile.</p><p class="sms"><small>Exemplu, 07:00</small>AutoMemo: ITP pentru B 202 AMO expira in 7 zile.</p><img src="/duba.svg" alt=""></div></div></section>
<main><section class="lat"><h2>Pui data o singură dată</h2><div class="pasi">
<div><h3>Adaugi un memo</h3><p>O mașină, după număr sau serie de șasiu, un set de acte sau orice altceva.</p></div>
<div><h3>Pui data expirării</h3><p>La mașini îți sugerăm RCA, ITP, rovinietă și CASCO. Poți face și alerte proprii.</p></div>
<div><h3>Primești mesajul la timp</h3><p>Alegi cu câte zile înainte, la ce ore și pe ce telefoane și emailuri.</p></div></div></section>
<section class="negru"><div class="lat pret"><h2>60 lei pe an</h2><p>Primele 60 de zile sunt gratuite. Memo-uri și alerte nelimitate, până la 8 poze pe memo și până la 6 telefoane.</p></div></section>
<section class="lat"><h2>Întrebări frecvente</h2>${faq.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</section></main>${footer}`);

const card = (title, h1, body) => doc(title, `<div class="intrare"><div class="sus negru"><a href="/" aria-label="AutoMemo, prima pagină">${logo(72)}</a><h1>${h1}</h1></div><main>${body}</main></div>`, 'fond');

export const phone = ({ typed = '', error }) => card('Intră în cont', 'Intră în cont', `<form method="post" action="/intrare">
<label>Numărul tău de telefon<input name="telefon" type="tel" inputmode="tel" autocomplete="tel" placeholder="0712 345 678" value="${esc(typed)}" required autofocus></label>${err(error)}
<p class="gri">Îți trimitem un cod prin SMS. Fără parolă. Dacă nu ai cont, îl facem imediat după.</p><button class="buton">Trimite codul</button></form>`);

export const code = ({ phone: p, testCode, error }) => card('Scrie codul', 'Scrie codul', `<form method="post" action="/cod">
${testCode ? `<p class="test"><strong>Mod de test.</strong> Nu se trimite niciun SMS. Codul este <strong class="cod">${esc(testCode)}</strong></p>` : ''}
<label>Codul din 6 cifre trimis la ${esc(showPhone(p))}<input class="cifre" name="cod" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required autofocus></label>${err(error)}
<p class="gri">Codul e bun 10 minute.</p><button class="buton">Continuă</button><a class="legatura" href="/intrare">Alt număr sau cod nou</a></form>`);

export const newAccount = ({ phone: p, error }) => card('Cont nou', 'Îți facem contul', `<form method="post" action="/cont-nou">
<p>Numărul <strong>${esc(showPhone(p))}</strong> e confirmat și nu are încă un cont. Primești 60 de zile gratuite.</p>
<label class="bifa"><input type="checkbox" name="termeni" value="da" required><span>Sunt de acord cu <a href="/termeni" target="_blank">termenii</a> și am citit pagina despre <a href="/confidentialitate" target="_blank">confidențialitate</a>.</span></label>${err(error)}
<button class="buton">Fă-mi contul</button></form>`);

const MONTHS = ['ian.', 'feb.', 'mar.', 'apr.', 'mai', 'iun.', 'iul.', 'aug.', 'sept.', 'oct.', 'nov.', 'dec.'];
const day = (iso) => Number(iso.slice(8));
const month = (iso) => MONTHS[Number(iso.slice(5, 7)) - 1];
const left = (n) => (n < 0 ? `expirat de ${zile(-n)}` : n === 0 ? 'expiră azi' : n === 1 ? 'expiră mâine' : `în ${zile(n)}`);
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const picture = (kind, cls = '') => `<img class="poza ${kind} ${cls}" src="/${kind}.svg" alt="">`;

const app = (title, on, { counts }, body, { back, action = '', cls = '' } = {}) => {
  const here = (key) => (on === key ? ' aria-current="page"' : '');
  return doc(title, `<div class="app in-${on} ${cls}"><nav aria-label="Navigare"><a class="fila memo" href="/memo"${here('memo')}>Memo <b>${counts.memos}</b></a><a class="fila plus" href="/memo/nou" aria-label="Adaugă memo">${icon('plus')}</a><a class="fila alerte" href="/alerte"${here('alerte')}><b>${counts.alerts}</b> Alerte</a></nav>
<main><header class="banda">${back ? `<a class="inapoi" href="${back[0]}">${icon('inapoi')}<span>${esc(back[1])}</span></a>` : ''}<div class="titlu"><h1>${esc(title)}</h1>${action}${back || action ? '' : `<a class="rotund" href="/cont" aria-label="Contul meu"${here('cont')}>${icon('cont')}</a>`}</div></header>${body}</main></div>`, 'fond');
};

// Deleting anywhere: a round bin at the top, then one question answered with X or a tick. Words only where more than the thing itself goes.
const bin = (label) => `<button type="button" class="rotund" popovertarget="sterge" aria-label="${label}" title="${label}">${icon('sterge')}</button>`;
const askDelete = (action, label, error, text = '') => `<div class="intrebare" id="sterge" role="dialog" aria-label="${label}?"${error ? '' : ' popover'}><form method="post" action="${action}">${icon('sterge')}${text && `<p>${text}</p>`}${err(error)}<input type="hidden" name="sigur" value="da"><div class="doua"><button type="button" class="buton negru" popovertarget="sterge" popovertargetaction="hide" aria-label="Nu" title="Nu">${icon('nu')}</button><button class="buton rosu" aria-label="Da, ${label.toLowerCase()}" title="Da, ${label.toLowerCase()}">${icon('da')}</button></div></form></div>`;
const addPerson = (kind, query = '') => `<a class="buton mic" href="/contact/nou?tip=${kind}${query}" aria-label="Adaugă ${kind}" title="Adaugă ${kind}">${icon(kind)}${icon('plus')}</a>`;
const save = (label) => `<button class="buton" aria-label="${label}" title="${label}">${icon('da')}</button>`;
const line = (name, inner, cls = '') => `<div class="camp ${cls}">${icon(name)}${inner}</div>`;
const dateField = (name, value, label, cls = '') => `<label class="${cls}">${esc(label)}<input type="date" name="${name}" min="2000-01-01" max="2099-12-31" value="${esc(value)}"></label>`;

const bell = (cls, n, one, many) => `<span class="clopot ${cls}">${icon('alerta')}<b>${n}</b><span class="ascuns"> ${n === 1 ? one : many}</span></span>`;
export const memoList = (v) => app('Memo', 'memo', v, v.memos.length ? `<div class="lista">${v.memos.map((m) => `<a class="rand" href="/memo/${m.id}"><span><strong>${esc(m.name)}</strong>
<span class="clopote">${bell('expirat', m.expired, 'alertă expirată', 'alerte expirate')}${bell('activ', m.active, 'alertă activă', 'alerte active')}</span></span>${m.photo ? `<img class="poza" src="/poza/${m.photo}/mica" alt="" loading="lazy">` : picture(m.kind)}</a>`).join('')}</div>`
  : `<section class="gol"><h2>Adaugă primul memo</h2><p>O mașină, un set de acte sau orice altceva cu termen. Pui datele o singură dată și le vezi aici, în ordinea în care expiră.</p><a class="buton" href="/memo/nou">Adaugă memo</a></section>`,
{ cls: 'plin' });

export const newMemo = (v) => {
  const k = KINDS[v.kind];
  return app('Memo nou', 'memo', v, `<div class="tipuri">${Object.entries(KINDS).map(([key, x]) => `<a href="/memo/nou?tip=${key}"${key === v.kind ? ' aria-current="true"' : ''}>${picture(key)}${x.label}</a>`).join('')}</div>
<form method="post" action="/memo/nou?tip=${v.kind}"><input name="nume" maxlength="60" aria-label="${k.field}" placeholder="${k.field}" value="${esc(v.name)}" required autocomplete="off">
${k.suggested.length ? `<fieldset><legend class="ascuns">Când expiră?</legend>${k.suggested.map((n, i) => dateField(`data${i}`, v.dates?.[i] ?? '', n, 'linie')).join('')}</fieldset>` : ''}
${err(v.error)}${save('Salvează memo')}</form>`, { back: ['/memo', 'Memo'] });
};

const arrow = (cls, name, label) => `<button type="button" class="sageata ${cls}" aria-label="${label}" title="${label}" hidden>${icon(name)}</button>`;
const gallery = ({ id, kind, name, photos }) => `<section class="poze" aria-label="Poze"><div class="galerie">${arrow('stanga', 'inapoi', 'Pozele dinainte')}<div class="sir">${photos.length
  ? photos.map((p, i) => `<a href="/poza/${p}/vezi"><img class="poza" src="/poza/${p}/mica" alt="Poza ${i + 1} pentru ${esc(name)}"></a>`).join('') : picture(kind)}
${photos.length < MAX_PHOTOS ? `<label class="adauga" title="Adaugă poze">${icon('plus')}<span aria-hidden="true">${photos.length}/${MAX_PHOTOS}</span><input id="poze" aria-label="Adaugă poze, ${photos.length} din ${MAX_PHOTOS}" type="file" accept="image/*" multiple data-catre="/memo/${id}/poze"></label>` : ''}</div>${arrow('dreapta', 'inainte', 'Pozele următoare')}</div>
<p id="stare" role="status"></p></section><script src="/poze.js" defer></script>`;

export const photo = (v) => {
  const { photos, id, name } = v.memo;
  const i = photos.indexOf(v.id);
  const to = (p, cls, name, label) => (p ? `<a class="sageata ${cls}" href="/poza/${p}/vezi" aria-label="${label}" title="${label}">${icon(name)}</a>` : '');
  const star = i > 0 ? `<form method="post" action="/poza/${v.id}/prima"><button class="rotund" aria-label="Fă-o poza principală" title="Fă-o poza principală">${icon('principala')}</button></form>`
    : `<span class="rotund aleasa" role="img" aria-label="Poza principală" title="Poza principală">${icon('principala')}</span>`;
  const file = `${plain(name).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'poza'}-${i + 1}.jpg`;
  return app(`Poza ${i + 1} din ${photos.length}`, 'memo', v, `<div class="vezi"><a href="/poza/${v.id}"><img class="intreaga" src="/poza/${v.id}" alt="Poza ${i + 1} pentru ${esc(name)}"></a>${to(photos[i - 1], 'stanga', 'inapoi', 'Poza dinainte')}${to(photos[i + 1], 'dreapta', 'inainte', 'Poza următoare')}</div>
<p id="stare" role="status"></p><script src="/poza.js" defer></script>
${askDelete(`/poza/${v.id}/sterge`, 'Șterge poza', v.error)}`,
  { back: [`/memo/${id}`, name], cls: 'poza-sus', action: `${bin('Șterge poza')}${star}<a class="rotund" href="/poza/${v.id}" download="${file}" aria-label="Descarcă poza" title="Descarcă poza">${icon('descarca')}</a><button type="button" class="rotund" id="trimite" data-poza="/poza/${v.id}" data-nume="${file}" aria-label="Trimite poza" title="Trimite poza" hidden>${icon('trimite')}</button>` });
};

const memoAlert = (a) => {
  const late = a.days_left < 0;
  return `<a class="rand alerta" href="/alerta/${a.id}"><span><strong>${esc(a.name)}</strong>${a.due
    ? `<span class="clopot ${late ? 'expirat' : 'activ'}">${icon('alerta')}${late ? '<span class="ascuns">expirat de </span>' : ''}<b>${a.days_left === 0 ? 'azi' : zile(Math.abs(a.days_left))}</b></span>` : ''}</span>${a.due
    ? `<span class="data${late ? ' expirat' : ''}"><b>${day(a.due)} ${month(a.due)}</b>${a.due.slice(0, 4)}</span>` : `<span class="data fara">${calendar('+')}<span class="ascuns">Pune data</span></span>`}</a>`;
};
export const memo = (v) => app(v.memo.name, 'memo', v, `${gallery(v.memo)}
<div class="lista">${v.memo.alerts.map(memoAlert).join('')}</div>
<a class="buton portocaliu" href="/memo/${v.memo.id}/alerta" aria-label="Creează o alertă" title="Creează o alertă">${icon('alerta')}${icon('plus')}</a>`,
{ back: ['/memo', 'Memo'], action: `<a class="rotund" href="/memo/${v.memo.id}/modifica" aria-label="Modifică" title="Modifică">${icon('modifica')}</a>` });

export const editMemo = (v) => app('Modifică memo', 'memo', v, `<form method="post" action="/memo/${v.memo.id}/modifica"><input name="nume" maxlength="60" aria-label="${KINDS[v.memo.kind].field}" placeholder="${KINDS[v.memo.kind].field}" value="${esc(v.name)}" required autocomplete="off">
${err(v.error)}${save('Salvează')}</form>${askDelete(`/memo/${v.memo.id}/sterge`, 'Șterge memo-ul', v.deleteError)}`,
{ back: [`/memo/${v.memo.id}`, v.memo.name], action: bin('Șterge memo-ul') });

const where = (c) => (c.kind === 'telefon' ? showPhone(c.address) : c.address);
const NOT_YET = '<p class="gri">Deocamdată doar păstrăm alegerile. Nu trimitem încă mesaje.</p>';
const people = ({ user, contacts, alert: a }) => {
  const box = (value, on, name, at) => `<label class="om"><input type="checkbox" name="cui" value="${value}"${on ? ' checked' : ''}><span><strong>${esc(name)}</strong>${esc(at)}</span></label>`;
  const own = showPhone(user.phone);
  return `<fieldset><legend class="ascuns">Cine primește mesajul?</legend>${contacts.length
    ? box('eu', a.to_owner, 'Eu', own) + contacts.map((c) => box(c.id, a.contact_ids.includes(c.id), c.name, where(c))).join('')
    : `<div class="om"><span><strong>Eu</strong>${own}</span></div>`}
${a.id ? `<div class="doua">${addPerson('telefon', `&amp;alerta=${a.id}`)}${addPerson('email', `&amp;alerta=${a.id}`)}</div>` : ''}</fieldset>`;
};

export const contact = (v) => {
  const { contact: c, alertId } = v;
  const phoneKind = c.kind === 'telefon';
  const gone = phoneKind ? 'Șterge telefonul' : 'Șterge emailul';
  const value = c.typed ?? (c.address ? where(c) : '');
  return app(c.id ? c.name || 'Modifică' : phoneKind ? 'Telefon nou' : 'Email nou', 'cont', v, `
<form method="post" action="${c.id ? `/contact/${c.id}` : `/contact/nou?tip=${c.kind}${alertId ? `&amp;alerta=${alertId}` : ''}`}">
<label>Nume<input name="nume" maxlength="40" placeholder="Ana, Birou, Șofer" value="${esc(c.name)}" required autocomplete="off"></label>
<label>${phoneKind ? 'Număr de telefon' : 'Adresă de email'}<input name="adresa" ${phoneKind ? 'type="tel" inputmode="tel" placeholder="0712 345 678"' : 'type="email" maxlength="254" placeholder="ana@exemplu.ro"'} value="${esc(value)}" required autocomplete="off"></label>
${c.id ? '' : `<label class="bifa"><input type="checkbox" name="toate" value="da"${c.all ? ' checked' : ''}><span>Pune-l la toate alertele pe care le am acum</span></label>`}
<p class="gri">Adaugă numai oameni care sunt de acord. Înainte de primul mesaj, fiecare va trebui să confirme.</p>
${err(v.error)}${save('Salvează')}</form>
${c.id ? askDelete(`/contact/${c.id}/sterge`, gone, v.deleteError, 'Alertele rămase fără nimeni vin la numărul tău.') : ''}`,
  { action: c.id ? bin(gone) : '', back: alertId ? [`/alerta/${alertId}`, 'Alertă'] : ['/cont', 'Contul meu'] });
};

export const alert = (v) => {
  const { alert: a, memo: m } = v;
  const date = a.due && !v.error ? a.due.split('-').reverse().join('.') : null;
  return app(a.id ? 'Alertă' : 'Alertă nouă', 'alerte', v, `
<form method="post" action="${a.id ? `/alerta/${a.id}` : `/memo/${m.id}/alerta`}">
${line('alerta', `<input name="nume" maxlength="60" aria-label="Ce expiră?" placeholder="Ce expiră?" value="${esc(a.name)}" required autocomplete="off">`)}
${line('data', `<input type="date" name="data" aria-label="Data expirării${a.days_left < 0 ? ', termenul a trecut' : ''}" min="2000-01-01" max="2099-12-31" value="${esc(a.due ?? '')}">`, a.days_left < 0 ? 'trecut' : '')}
${line('ora', `<input type="time" name="ora1" aria-label="Prima oră" value="${esc(a.first_time)}" required><input type="time" name="ora2" aria-label="A doua oră, opțional" value="${esc(a.second_time)}">`)}
<fieldset><legend>Zile înainte</legend><div class="zile">${DAYS.map((d) => `<label><input type="radio" name="zile" value="${d}"${d === a.days_before ? ' checked' : ''} required><span>${d}</span></label>`).join('')}</div></fieldset>
${people(v)}
${err(v.error)}${save('Salvează alerta')}</form>
${date ? `<section class="mesaj" aria-label="Așa va arăta mesajul">${icon('telefon')}<p>${esc(plain(`AutoMemo: ${a.name} pentru ${m.name} expira pe ${date}, ${a.days_before === 1 ? 'maine' : `in ${zile(a.days_before)}`}.`))}</p></section>` : ''}
${a.id ? askDelete(`/alerta/${a.id}/sterge`, 'Șterge alerta', v.deleteError) : ''}`, { action: a.id ? bin('Șterge alerta') : '', back: [`/memo/${m.id}`, m.name] });
};

const MONTH_NAMES = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
export const alertList = (v) => {
  const row = (a) => `<a class="termen${a.days_left < 0 ? ' expirat' : ''}" href="/alerta/${a.id}"><span class="zi">${a.due.slice(8)}</span><span class="ce"><strong>${esc(a.name)}</strong>${esc(a.memo_name)}</span><b title="${left(a.days_left)}">${calendar(Math.abs(a.days_left))}<span class="ascuns">${left(a.days_left)}</span></b></a>`;
  const byMonth = (list) => [...new Set(list.map((a) => a.due.slice(0, 7)))].map((m) => `<h3>${MONTH_NAMES[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}</h3>${list.filter((a) => a.due.startsWith(m)).map(row).join('')}`).join('');
  return app('Alerte', 'alerte', v, v.alerts.length ? [['Alerte expirate', (a) => a.days_left < 0], ['Alerte active', (a) => a.days_left >= 0]].map(([title, test]) => {
    const list = v.alerts.filter(test);
    return list.length ? `<section class="grup"><h2>${title}</h2>${byMonth(list)}</section>` : '';
  }).join('') : `<section class="gol"><h2>Nicio alertă încă</h2><p>Alertele apar aici după ce pui o dată de expirare la un memo.</p><a class="buton" href="${v.counts.memos ? '/memo' : '/memo/nou'}">${v.counts.memos ? 'Vezi memo-urile' : 'Adaugă memo'}</a></section>`, { cls: 'plin' });
};

export const expired = (v) => app('Perioada gratuită s-a încheiat', 'cont', v, '<section class="gol"><p>Memo-urile și alertele tale sunt păstrate și le poți vedea, dar nu le mai poți adăuga sau modifica fără abonament.</p><a class="buton" href="/memo">Vezi memo-urile</a></section>');

export const account = (v) => app('Contul meu', 'cont', v, `
<section class="proba">${v.user.trial_days > 0 ? `<h2>Perioadă gratuită</h2><p>Mai ai ${zile(v.user.trial_days)}.</p>` : '<h2>Perioada gratuită s-a încheiat</h2><p>Abonamentul va putea fi plătit aici.</p>'}</section>
<section class="oameni"><h2>Cine primește mesajele</h2><div class="lista"><div class="rand"><span><strong>Eu</strong><em>${esc(showPhone(v.user.phone))}</em></span></div>
${v.contacts.map((c) => `<a class="rand" href="/contact/${c.id}"><span><strong>${esc(c.name)}</strong><em>${esc(where(c))}</em></span>${icon('modifica')}<span class="ascuns">Modifică</span></a>`).join('')}</div>
<div class="doua">${['telefon', 'email'].map((kind) => (v.contacts.filter((c) => c.kind === kind).length < MAX_CONTACTS[kind] ? addPerson(kind) : '')).join('')}</div>
<p class="gri">Cel mult 6 telefoane, cu al tău, și ${MAX_CONTACTS.email} adrese de email. La fiecare alertă alegi cine primește mesajul.</p>${NOT_YET}</section>
${askDelete('/cont/sterge', 'Șterge contul', v.error, 'Se șterg numărul tău și tot ce ai în cont. Nu se poate anula.')}`,
{ action: `${bin('Șterge contul')}<form method="post" action="/iesire"><button class="rotund" aria-label="Ieși din cont" title="Ieși din cont">${icon('iesire')}</button></form>` });

export const message = (title, text) => doc(title, `${header()}<main class="lat text"><h1>${esc(title)}</h1><p>${esc(text)}</p><p><a href="/">Prima pagină</a></p></main>`);

const legal = (title, body) => doc(title, `${header()}<main class="lat text"><p class="test"><strong>Ciornă, de verificat de un avocat.</strong> Ce e între paranteze drepte urmează să fie completat.</p><h1>${title}</h1>${body}</main>${footer}`);

export const terms = () => legal('Termeni și condiții', `
<h2>Cine suntem</h2><p>Serviciul AutoMemo este oferit de [denumirea firmei, CUI, sediu, email].</p>
<h2>Ce face serviciul</h2><p>AutoMemo îți trimite mesaje înainte de termenele pe care le introduci. Datele le pui tu, iar tu răspunzi de corectitudinea lor. Un mesaj poate întârzia sau poate să nu ajungă din motive care țin de operatorul de telefonie sau de email, așa că termenul legal rămâne răspunderea ta.</p>
<h2>Alte persoane</h2><p>Poți adăuga telefoane și emailuri ale altor persoane numai cu acordul lor. Ele primesc mesaje numai după ce confirmă și pot renunța oricând.</p>
<h2>Contul</h2><p>Contul se face cu un număr de telefon confirmat prin cod. Ai cel puțin [18] ani sau folosești serviciul pentru o firmă.</p>
<h2>Perioada gratuită și abonamentul</h2><p>Primele 60 de zile sunt gratuite. Apoi abonamentul costă 60 lei pe an [TVA, mod de plată, reînnoire]. Nimic nu se plătește automat fără acordul tău.</p>
<h2>Dreptul de retragere</h2><p>[Dreptul consumatorului de a se retrage în 14 zile și cum se aplică la serviciul deja început.]</p>
<h2>Încetare</h2><p>Îți poți șterge contul oricând, din pagina „Contul meu”.</p>
<h2>Reclamații</h2><p>Scrie-ne la [email]. Te poți adresa și ANPC, anpc.ro.</p>`);

export const privacy = () => legal('Confidențialitate', `
<h2>Cine răspunde de date</h2><p>[Denumirea firmei, CUI, sediu, email].</p>
<h2>Ce păstrăm și de ce</h2><ul><li>Numărul de telefon, ca să intri în cont și să primești mesajele (executarea contractului).</li><li>Memo-urile și alertele pe care le scrii tu: nume, date de expirare și orele de anunțare (executarea contractului).</li><li>Pozele pe care le adaugi. Le micșorăm pe dispozitivul tău, iar locația salvată de telefon în ele nu ajunge la noi. Le vezi numai tu.</li><li>Numele, telefonul sau emailul altor persoane pe care le adaugi ca să primească alertele tale. Trebuie să ai acordul lor, iar înainte de primul mesaj le cerem să confirme [temei legal și informarea lor]. Le poți șterge oricând.</li><li>Data la care ai acceptat termenii și data la care se termină perioada gratuită.</li><li>La cererea unui cod, o formă criptată a adresei IP, ca să oprim abuzurile. Se șterge după cel mult o zi și ceva (interes legitim).</li></ul>
<h2>Cookie-uri</h2><p>Folosim numai două, strict necesare: unul cât scrii codul și unul care te ține conectat, cel mult 90 de zile. Nu folosim publicitate, statistici sau alte servicii de urmărire.</p>
<h2>Cui le dăm</h2><p>Furnizorului de găzduire [nume] și furnizorului de SMS [nume], numai pentru funcționarea serviciului.</p>
<h2>Cât timp</h2><p>Cât ai cont. Când îl ștergi, datele dispar din aplicație imediat, iar din copiile de siguranță în cel mult [30] de zile.</p>
<h2>Drepturile tale</h2><p>Poți cere accesul, corectarea, ștergerea, restricționarea sau transferul datelor și te poți opune prelucrării, la [email]. Poți depune plângere la ANSPDCP, dataprotection.ro.</p>`);
