import { showPhone } from './phone.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const zile = (n) => (n === 1 ? 'o zi' : `${n}${n % 100 >= 20 || (n > 0 && n % 100 === 0) ? ' de' : ''} zile`);

const doc = (title, body, cls = '') => `<!doctype html>
<html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><link rel="icon" href="/logo.svg"><link rel="stylesheet" href="/stil.css"></head>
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

const app = (title, on, body) => doc(title, `<div class="app"><nav class="negru" aria-label="Navigare"><a class="marca" href="/memo">${logo(40)}<span>AutoMemo</span></a>
<a class="fila" href="/memo"${on === 'memo' ? ' aria-current="page"' : ''}>Memo</a><a class="fila" href="/cont"${on === 'cont' ? ' aria-current="page"' : ''}>Contul meu</a></nav><main><h1>${title}</h1>${body}</main></div>`);

export const memo = () => app('Memo', 'memo', `<section class="gol"><h2>Ești în contul tău</h2>
<p>Aici vor sta mașinile și actele tale. Adăugarea de memo-uri și alerte este următorul pas la care lucrăm.</p></section>`);

export const account = ({ user, error }) => app('Contul meu', 'cont', `
<section class="proba">${user.trial_days > 0 ? `<h2>Perioadă gratuită</h2><p>Mai ai ${zile(user.trial_days)}.</p>` : '<h2>Perioada gratuită s-a încheiat</h2><p>Abonamentul va putea fi plătit aici.</p>'}</section>
<dl><dt>Telefon</dt><dd>${esc(showPhone(user.phone))}</dd></dl>
<form method="post" action="/iesire"><button class="buton negru">Ieși din cont</button></form>
<details${error ? ' open' : ''}><summary>Șterge contul</summary><form method="post" action="/cont/sterge"><p>Se șterg numărul tău și tot ce ai în cont. Nu se poate anula.</p>
<label class="bifa"><input type="checkbox" name="sigur" value="da" required><span>Da, vreau să șterg contul.</span></label>${err(error)}<button class="buton rosu">Șterge definitiv</button></form></details>`);

export const message = (title, text) => doc(title, `${header()}<main class="lat text"><h1>${esc(title)}</h1><p>${esc(text)}</p><p><a href="/">Prima pagină</a></p></main>`);

const legal = (title, body) => doc(title, `${header()}<main class="lat text"><p class="test"><strong>Ciornă, de verificat de un avocat.</strong> Ce e între paranteze drepte urmează să fie completat.</p><h1>${title}</h1>${body}</main>${footer}`);

export const terms = () => legal('Termeni și condiții', `
<h2>Cine suntem</h2><p>Serviciul AutoMemo este oferit de [denumirea firmei, CUI, sediu, email].</p>
<h2>Ce face serviciul</h2><p>AutoMemo îți trimite mesaje înainte de termenele pe care le introduci. Datele le pui tu, iar tu răspunzi de corectitudinea lor. Un mesaj poate întârzia sau poate să nu ajungă din motive care țin de operatorul de telefonie sau de email, așa că termenul legal rămâne răspunderea ta.</p>
<h2>Contul</h2><p>Contul se face cu un număr de telefon confirmat prin cod. Ai cel puțin [18] ani sau folosești serviciul pentru o firmă.</p>
<h2>Perioada gratuită și abonamentul</h2><p>Primele 60 de zile sunt gratuite. Apoi abonamentul costă 60 lei pe an [TVA, mod de plată, reînnoire]. Nimic nu se plătește automat fără acordul tău.</p>
<h2>Dreptul de retragere</h2><p>[Dreptul consumatorului de a se retrage în 14 zile și cum se aplică la serviciul deja început.]</p>
<h2>Încetare</h2><p>Îți poți șterge contul oricând, din pagina „Contul meu”.</p>
<h2>Reclamații</h2><p>Scrie-ne la [email]. Te poți adresa și ANPC, anpc.ro.</p>`);

export const privacy = () => legal('Confidențialitate', `
<h2>Cine răspunde de date</h2><p>[Denumirea firmei, CUI, sediu, email].</p>
<h2>Ce păstrăm și de ce</h2><ul><li>Numărul de telefon, ca să intri în cont și să primești mesajele (executarea contractului).</li><li>Data la care ai acceptat termenii și data la care se termină perioada gratuită.</li><li>La cererea unui cod, o formă criptată a adresei IP, ca să oprim abuzurile. Se șterge după cel mult o zi și ceva (interes legitim).</li></ul>
<h2>Cookie-uri</h2><p>Folosim numai două, strict necesare: unul cât scrii codul și unul care te ține conectat, cel mult 90 de zile. Nu folosim publicitate, statistici sau alte servicii de urmărire.</p>
<h2>Cui le dăm</h2><p>Furnizorului de găzduire [nume] și furnizorului de SMS [nume], numai pentru funcționarea serviciului.</p>
<h2>Cât timp</h2><p>Cât ai cont. Când îl ștergi, datele dispar din aplicație imediat, iar din copiile de siguranță în cel mult [30] de zile.</p>
<h2>Drepturile tale</h2><p>Poți cere accesul, corectarea, ștergerea, restricționarea sau transferul datelor și te poți opune prelucrării, la [email]. Poți depune plângere la ANSPDCP, dataprotection.ro.</p>`);
