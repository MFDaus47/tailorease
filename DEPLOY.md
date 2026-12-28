# Putting Tailor-Ease on a server

## What you need
- A small Linux server (VPS) with Docker and the Compose plugin: 2 GB of memory is enough to start.
- A domain name with an A record pointing at the server. Ports 80 and 443 must be open.
- An SMTP account for sending email (Brevo, Resend, or similar) on a domain you own.
- A bucket on a provider **other than the server** for backups (Backblaze B2, Cloudflare R2, or S3).

The stack is `docker-compose.prod.yml`: `web` (Caddy with automatic HTTPS, plus PHP), `queue`, `scheduler`,
`migrate` (runs once per start) and `mongodb` (password, internal network only, no published port).

## First time
1. Copy the code to the server and `cp .env.production.example .env.production`.
2. Fill in every value. Generate secrets with `openssl rand -hex 16` (database password),
   `openssl rand -base64 756` (`MONGO_KEYFILE`, on one line) and, after the first build,
   `docker compose --env-file .env.production -f docker-compose.prod.yml run --rm web php artisan key:generate --show` (`APP_KEY`).
   `APP_URL` must be the real `https://` address: every link the app sends is built from it.
3. Start it: `docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build`
4. Create the first tailor: `docker compose --env-file .env.production -f docker-compose.prod.yml exec web php artisan tailor:create you@example.com`
   (it asks for the password). Seeding creates no users in production.
5. Check: `https://your-domain/up` answers 200, the padlock is shown, register a test customer and confirm the
   verification email arrives (that proves the queue and the mail settings).
6. Run `... exec web php artisan backup:run` once and look in the bucket.

To try the whole stack on your own computer, set `SERVER_NAME=localhost` and `APP_URL=https://localhost`
(the browser will warn about the certificate).

## Updating
`git pull`, then the same `up -d --build` command. Migrations run before the new web server starts.

### Automatic deploys (GitHub Actions)
`.github/workflows/deploy.yml` deploys every push to `main` (or a manual run) to `/srv/apps/mfdaus` on the server. That server does not
use `docker-compose.prod.yml`: it runs its own `docker-compose.yml` (Caddy on the host proxies to port 8001) with the code bind-mounted.
The workflow uploads the tracked files over SSH except the compose files, restarts the `app` container (which re-runs `composer install`,
`migrate` and `npm run build`), then waits for `/up` to answer 200. `.env` and the server's compose file are never overwritten.
Add these as repository secrets (GitHub, Settings, Secrets and variables, Actions):
- `DEPLOY_USER`: the SSH user on the server (must be able to run `docker`).
- `DEPLOY_SSH_KEY`: a private key made only for this (`ssh-keygen -t ed25519 -f deploy_key -N ""`); put `deploy_key.pub` in that user's `~/.ssh/authorized_keys`.
- `DEPLOY_KNOWN_HOSTS`: the output of `ssh-keyscan -t ed25519 72.60.208.141`, checked against the server's real fingerprint.
Files deleted from the repo are not deleted on the server.

**Many visitors at once.** That server's compose file comes from the development one, so check how it starts the app. `php artisan serve`
handles **one request at a time** unless it is told otherwise: while it reads an uploaded `.ai` or builds a PDF, everybody else waits.
Set `PHP_CLI_SERVER_WORKERS=4` under the app's `environment` and add `--no-reload` after `artisan serve` (without it the workers are ignored).
The app believes the visitor's address and `https` only from a web server on a private address, such as Caddy on the same machine, and from
Cloudflare in front of it. `APP_URL` must start with `https://`: it keeps every link on https.

## Backups
`backup:run` runs every night at 02:30 Malaysian time (the scheduler service). It stores two files in the bucket
under `backups/YYYY-MM-DD/`: `database.archive.gz` (a `mongodump`) and `files.tar.gz` (every uploaded design, preview
and receipt). It keeps the newest 14 days and one Sunday copy for each of the 8 weeks before that.
If no backup has succeeded for 36 hours, `ops:check` (hourly) logs a critical line and emails `SHOP_EMAIL`.

## Restoring (practise this once before you need it)
On a fresh server with the stack running and empty, download the two files of the day you want, then:

```
C="docker compose --env-file .env.production -f docker-compose.prod.yml"
$C cp database.archive.gz mongodb:/tmp/database.archive.gz
$C exec mongodb sh -c 'mongorestore --uri="mongodb://$MONGO_INITDB_ROOT_USERNAME:$MONGO_INITDB_ROOT_PASSWORD@localhost:27017/?authSource=admin&replicaSet=rs0" --archive=/tmp/database.archive.gz --gzip --drop'
$C cp files.tar.gz web:/tmp/files.tar.gz
$C exec web tar -xzf /tmp/files.tar.gz -C /app/storage/app
```
Then open the site, sign in, and check that the orders, payments and a design file are there.

## Online payments (CHIP)

Customers can pay a deposit or balance online through CHIP (FPX, card, DuitNow QR, e-wallets). It is off until you add keys, and bank transfer, DuitNow and cash keep working either way.

1. Register a merchant account at chip-in.asia and open the portal (portal.chip-in.asia). Approval can take a few days.
2. Under Developers, copy the **brand ID** and a **secret key**. Test and live keys are separate: a test key makes test purchases only and moves no money.
3. Put them in `.env` as `CHIP_BRAND_ID` and `CHIP_SECRET_KEY`, then restart the app and queue containers.
4. Make one test payment with a test key (test card 4444 3333 2222 1111, any future expiry, CVC 123). The order should move to deposit paid by itself within seconds.
5. Swap in the live key when you are happy. Nothing to register on CHIP's side: each purchase carries its own callback address, which is `APP_URL/chip/callback`, so `APP_URL` must be the real `https://` address.

If a callback is ever missed, the scheduler's `chip:sync` (every 5 minutes) finds the payment anyway.

## Before you tell customers about the address
- Fill in the `SHOP_*` and `PAYMENT_*` values: they are printed on invoices and shown on the privacy notice.
- Set `CSP_ENFORCE=true` after browsing the tailor pages, Print Lab and checkout with the console open.
- Add real products and photos in Manage Catalog.

Not set up: error monitoring beyond the log files (add `slack` to `LOG_STACK` and `LOG_SLACK_WEBHOOK_URL`), a firewall
(allow only 22, 80 and 443), and automatic security updates on the server itself.
