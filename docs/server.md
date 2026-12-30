# AutoMemo pe server (pentru Stefan, ca root)

Se face **o singură dată**. După aceea, orice commit nou pe `main` ajunge singur pe server în câteva minute.
Totul e separat de tapme.city: director, bază Postgres, `.env`, rețea Docker și bloc nginx proprii.

Se presupune Debian/Ubuntu, Docker Compose v2, git, nginx pe gazdă și certbot cu modulul nginx. Dacă nginx sau certificatele
sunt făcute altfel pe server, adaptează pașii 4 și 5. Comenzile nu au fost încercate pe serverul acesta.

**0. Verificări.** Ambele trebuie să nu afișeze nimic. Dacă portul 3100 e ocupat, alege altul în `.env` și în blocul nginx.

```bash
nginx -T 2>/dev/null | grep -n automemo
ss -ltn | grep ':3100 '
```

**1. Fișierele.** `.env` se face numai prima dată: refăcut, baza de date nu ar mai recunoaște parola.

```bash
mkdir -p /srv/automemo && cd /srv/automemo && chmod 700 .
git clone https://github.com/rastypgabi/automemo repo
cp repo/deploy/compose.yml compose.yml
install -m 700 repo/deploy/deploy.sh deploy.sh
[ -e .env ] || (umask 077; sed -e "s/^DB_PASSWORD=.*/DB_PASSWORD=$(openssl rand -hex 32)/" -e "s/^APP_SECRET=.*/APP_SECRET=$(openssl rand -hex 32)/" repo/deploy/.env.example > .env)
```

**2. Prima pornire.** Trebuie să se termine cu `live: ...`, iar a doua comandă să răspundă `ok`.

```bash
/srv/automemo/deploy.sh
curl -s http://127.0.0.1:3100/healthz
```

**3. Parola de previzualizare.** Obligatorie cât timp `SMS_MODE=test`: codul de intrare apare atunci pe pagină.
Utilizatorul este `automemo`, iar parola o dă Rasty. O cere de două ori și păstrează doar forma criptată.

```bash
printf 'automemo:%s\n' "$(openssl passwd -6)" > /etc/nginx/automemo.htpasswd
chown root:www-data /etc/nginx/automemo.htpasswd && chmod 640 /etc/nginx/automemo.htpasswd
```

**4. nginx.** Reload, nu restart, ca tapme.city să nu se oprească.

```bash
install -m 644 /srv/automemo/repo/deploy/nginx.conf /etc/nginx/sites-available/automemo
ln -s /etc/nginx/sites-available/automemo /etc/nginx/sites-enabled/automemo
nginx -t && systemctl reload nginx
```

**5. DNS și https.** Înregistrarea A `automemo.tapme.city` trebuie să arate spre `148.251.161.72` (o schimbă Rasty în cPanel).
Rulează certbot numai după ce prima comandă afișează adresa asta.

```bash
dig +short automemo.tapme.city @1.1.1.1
certbot --nginx -d automemo.tapme.city --redirect
```

**6. Publicarea automată și copia zilnică.**

```bash
install -m 644 /srv/automemo/repo/deploy/cron /etc/cron.d/automemo
```

**7. Verificare finală.** Prima trebuie să dea 401 (cere parola), a doua același răspuns ca înainte.

```bash
curl -sI https://automemo.tapme.city | head -1
curl -sI https://tapme.city | head -1
```

## De știut

- Ce s-a publicat: `journalctl -t automemo-deploy`. Versiunea pornită: `cat /srv/automemo/.deployed`.
- O versiune care nu pornește este dată înapoi automat și nu se reîncearcă. Reîncercare: `rm /srv/automemo/.failed`.
- Copii ale bazei: `/srv/automemo/backup`, 14 zile, zilnic și înaintea fiecărei versiuni. Sunt pe același server; o copie în altă parte e de adăugat înainte de lansare.
- **Siguranță:** cine poate scrie pe `main` în GitHub poate schimba aplicația care rulează. `compose.yml`, `deploy.sh`, cron și nginx
  sunt copii instalate de mână, deci din GitHub nu se pot da containerului alte drepturi pe server.
- Dacă depozitul devine privat, `git fetch` are nevoie de o cheie de citire (deploy key).
- Oprire: `cd /srv/automemo && docker compose stop` și șterge `/etc/cron.d/automemo`.
