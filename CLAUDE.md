# AutoMemo: note pentru Claude

**Rasty deține proiectul și nu e programator.** Scrie-i în română, pe înțeles; partea tehnică o alegi tu.
Complet separat de tapme.city: fără cod, conturi, cookie-uri sau bază de date comune. Mai târziu se mută pe automemo.ro.

## Reguli
- Publici doar după „ok publică”, apoi îi spui când e live.
- **`main` este live:** serverul ia singur orice commit de pe `main` (`deploy/deploy.sh`). Lucrezi pe o ramură și treci pe `main` numai cu testele verzi și după „ok publică”.
- Migrațiile doar adaugă, ca versiunea veche să meargă dacă cea nouă e dată înapoi. `compose.yml`, `deploy.sh`, cron și nginx se schimbă pe server numai de Stefan.
- Parole și chei numai în `/srv/automemo/.env` pe server, niciodată în cod, GitHub sau chat.
- Cât mai puține date personale, fără trackere, fără scripturi sau fonturi externe (CSP în `src/app.js`).
- Termenii și confidențialitatea sunt ciorne pentru avocat. Când schimbi ce date păstrăm, schimbă și pagina.

## Produsul
Memo = o mașină (număr sau serie de șasiu), acte sau orice altceva. Alertă = ceva ce expiră, legat de un memo: dată, cu câte zile
înainte, două ore, pe ce telefoane și emailuri. La mașini se sugerează RCA, ITP, rovinietă, CASCO, inactive până se pune data.
60 lei pe an, 60 de zile gratuit; fără abonament nu se mai poate adăuga sau modifica. Până la 8 poze pe memo, 6 telefoane, mai multe emailuri.
Culori (Rasty): numai portocaliu #F26541, negru #1A1A1A, griuri și alb, plus roșu aprins #E1000F doar pentru expirat, erori și ștergere; font Lato. SMS-urile se scriu fără diacritice.

**Deschise, de decis cu Rasty:** firma, furnizorii de SMS și email, plata, limita de SMS-uri, mutarea datelor din aplicația veche.

## Codul
`src/app.js` rutele, `src/pages.js` paginile, `src/auth.js` coduri, sesiuni și limite, `src/sms.js` trimiterea, `migrations/` baza de date.
- Intrare: telefon românesc → cod din 6 cifre → contul existent, sau acceptarea termenilor și cont nou. Fără parolă.
- **`SMS_MODE=test` arată codul pe pagină**, deci oricine poate intra în orice cont: numai cu parola din nginx. Fără mod de test și fără furnizor nu se poate intra.
- Memo-uri și alerte: `src/memos.js` (reguli și interogări, mereu cu id-ul contului). Alertă fără dată = sugestie inactivă. Zilele se numără după ora României.
- Cine primește: `src/contacts.js`; 5 telefoane pe lângă al contului și 6 emailuri, alese la fiecare alertă (`alert_contacts`, `alerts.to_owner` = numărul contului). O alertă nu rămâne fără nimeni.
- Poze: `src/photos.js`, `public/poze.js` (încărcare și galerie), `public/poza.js` (trimite poza prin meniul telefonului). Browserul le micșorează la JPEG de cel mult 800 KB plus una mică, pentru că nginx refuză peste 1 MB; se păstrează în baza de date, 8 pe memo și 400 pe cont.
- **Încă nefăcute:** trimiterea mesajelor, confirmarea de către persoanele adăugate (obligatorie înainte de primul mesaj către ele), plata.
- În afară de adăugarea pozelor, paginile merg fără JavaScript. Fără stiluri inline (CSP le blochează).
- Teste: `TEST_DATABASE_URL=postgres://... npm test`. Șterg schema `public` a acelei baze.
- **Regula culorilor (Rasty):** negru = memo, portocaliu = alertă, scrisul gri pe alb și alb pe culoare. Contul și plusul sunt gri. `--accent` se pune după secțiune (`.in-memo`, `.in-alerte`, `.in-cont`).
- Lista Memo (Rasty): fundal negru, numele, clopoțel roșu cu câte alerte au expirat, clopoțel portocaliu cu câte sunt active, poza pătrată în dreapta. Fără săgeată la Memo în bara de jos și fără titlu sau buton sus (se repetau); sus rămâne doar omulețul.
- Pagina Alerte (Rasty): fundal portocaliu, fără titlu și săgeată, „Alerte expirate” (roșii) apoi „Alerte active” (albe), pe luni, în ordinea datelor, cu ziua în căsuță; cele două titluri în gri închis. În dreapta un calendar cu numărul de zile în el, fără text.
- Butoanele de sus sunt rotunde, doar cu icon (contul, creionul de la memo), fără text (Rasty).
- Pagina unui memo (Rasty): pozele sunt o galerie de pătrate, trei pe ecran, cu săgeți stânga-dreapta, iar ultimul pătrat e plusul cu „1/8”. La fiecare alertă: clopoțel cu zilele rămase (roșu dacă a expirat), în dreapta un pătrat cu ziua și luna, iar anul dedesubt.
- Pagina unei poze (Rasty): săgețile pe poză, iar sus, pe un singur rând cu înapoi, doar iconuri: coșul, steaua (plină = poza principală), descarcă, trimite, în ordinea asta, fără „Poza 2 din 4”; coșul întreabă o dată, cu X și bifă, fără text. Nimic sub poză.
- **Fără texte inutile (Rasty):** icon în loc de cuvânt oriunde se înțelege singur, cu `aria-label` și `title`. Orice icon nou se adaugă în `src/icons.js`, de unde apare singur în galeria de pe `/stil`.
- Ștergerea e la fel peste tot (`bin` și `askDelete` în `src/pages.js`): coș rotund sus, apoi X și bifă. Text apare numai la cont și la contacte, unde ștergerea schimbă și altceva.
- Formularele nu au explicații: icon lângă câmp (clopoțel, calendar, ceas), butonul de salvare e o bifă; data trecută e roșie. „Nu trimitem încă mesaje” rămâne numai în cont.
- **Tiparul:** culorile, mărimile de scris și colțurile se scriu numai în `public/tipar.css`, iconurile numai în `src/icons.js`; `/stil` le arată (numai în modul de test). Orice ecran nou le folosește pe acestea; un test refuză valori scrise direct în `stil.css`.
- Bara de jos (Rasty): Memo și câte sunt, plus la mijloc (memo nou, pe gri), Alerte și câte sunt. Contul e la omulețul din dreapta sus. Rasty nu vrea plăcuțe de înmatriculare desenate.
- Aplicația și intrarea în cont au un singur aspect, de telefon. Pe ecrane de la 700px apar într-un telefon desenat (numai CSS, la finalul `stil.css`); prima pagină și textele legale rămân pe tot ecranul.
