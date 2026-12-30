# AutoMemo pe server (pentru Stefan, ca root)

Proiect separat de tapme.city: director, bază Postgres, `.env`, rețea Docker și bloc nginx proprii.
Se presupune Debian/Ubuntu cu Docker Compose, nginx pe gazdă și certbot cu modulul nginx.

**0. Verificări.** Nu trebuie să existe deja un bloc pentru subdomeniu, iar portul 3100 trebuie să fie liber
(altfel schimbă-l în `deploy/.env` și în `deploy/nginx.conf`).

    nginx -T 2>/dev/null | grep -n automemo
    ss -ltn | grep 3100

**1. Codul și setările.** `.env` se face o singură dată: la o nouă rulare s-ar pierde parola bazei.

    git clone https://github.com/rastypgabi/automemo /srv/automemo
    cd /srv/automemo/deploy
    umask 077
    sed -e "s/^DB_PASSWORD=.*/DB_PASSWORD=$(openssl rand -hex 32)/" -e "s/^APP_SECRET=.*/APP_SECRET=$(openssl rand -hex 32)/" .env.example > .env

**2. Pornirea.** Trebuie să răspundă `ok`.

    docker compose up -d --build --wait
    curl -s http://127.0.0.1:3100/healthz

**3. Parola de previzualizare.** Obligatorie cât timp `SMS_MODE=test`. Utilizator `automemo`, parola o tastează Rasty.

    printf 'automemo:%s\n' "$(openssl passwd -6)" > /etc/nginx/automemo.htpasswd
    chown root:www-data /etc/nginx/automemo.htpasswd && chmod 640 /etc/nginx/automemo.htpasswd

**4. nginx.**

    cp nginx.conf /etc/nginx/sites-available/automemo
    ln -s /etc/nginx/sites-available/automemo /etc/nginx/sites-enabled/automemo
    nginx -t && systemctl reload nginx

**5. DNS.** Abia acum Rasty schimbă în cPanel înregistrarea A `automemo.tapme.city` în `148.251.161.72`.
Când `dig +short automemo.tapme.city` arată adresa asta:

    certbot --nginx -d automemo.tapme.city --redirect

**6. Verificare.** Prima trebuie să dea 401, a doua să arate că tapme.city răspunde ca înainte.

    curl -sI https://automemo.tapme.city | head -1
    curl -sI https://tapme.city | head -1

**7. Copie de siguranță zilnică** (14 zile):

```bash
mkdir -p /srv/automemo-backup && chmod 700 /srv/automemo-backup
cat > /etc/cron.d/automemo <<'CRON'
15 3 * * * root cd /srv/automemo/deploy && docker compose exec -T db pg_dump -U automemo -Fc automemo > /srv/automemo-backup/$(date +\%F).dump && find /srv/automemo-backup -name '*.dump' -mtime +14 -delete
CRON
```

## Versiune nouă

    cd /srv/automemo && git pull --ff-only && cd deploy && docker compose up -d --build --wait
