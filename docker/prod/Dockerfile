# syntax=docker/dockerfile:1
# Production image: Caddy (automatic HTTPS) and PHP in one process via FrankenPHP. The same image
# runs the web server, the queue worker and the scheduler; docker-compose.prod.yml picks the command.

FROM dunglas/frankenphp:1-php8.4-bookworm AS base

RUN apt-get update && apt-get install -y --no-install-recommends \
        curl gnupg unzip pkg-config libssl-dev ghostscript poppler-utils librsvg2-bin \
    && curl -fsSL https://www.mongodb.org/static/pgp/server-8.0.asc | gpg --dearmor -o /usr/share/keyrings/mongodb-server-8.0.gpg \
    && echo "deb [signed-by=/usr/share/keyrings/mongodb-server-8.0.gpg] http://repo.mongodb.org/apt/debian bookworm/mongodb-org/8.0 main" > /etc/apt/sources.list.d/mongodb-org-8.0.list \
    && apt-get update && apt-get install -y --no-install-recommends mongodb-database-tools \
    && rm -rf /var/lib/apt/lists/*

RUN install-php-extensions bcmath intl pcntl zip opcache

# PECL's own downloader was saving a truncated mongodb-2.5.7.tgz and then failing to unpack it.
RUN curl -fL --retry 5 --retry-all-errors -o /tmp/mongodb.tgz https://pecl.php.net/get/mongodb-2.5.7.tgz \
    && test "$(stat -c%s /tmp/mongodb.tgz)" -eq 2284321 \
    && pecl install /tmp/mongodb.tgz \
    && docker-php-ext-enable mongodb \
    && rm -f /tmp/mongodb.tgz

RUN cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && printf '%s\n' \
        'upload_max_filesize=60M' \
        'post_max_size=100M' \
        'memory_limit=512M' \
        'max_execution_time=60' \
        'opcache.validate_timestamps=0' \
        > "$PHP_INI_DIR/conf.d/zz-app.ini"

# Build stage: PHP dependencies without dev packages, then the front-end (the Vite plugin runs artisan).
FROM base AS build
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY --from=node:22-bookworm-slim /usr/local/bin/node /usr/local/bin/node
COPY --from=node:22-bookworm-slim /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm
WORKDIR /app
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --no-interaction
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN mkdir -p storage/app/public storage/app/private storage/framework/cache storage/framework/sessions storage/framework/views storage/logs bootstrap/cache
ENV APP_KEY=base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=
RUN composer dump-autoload --no-dev --optimize --no-scripts     && cp .env.example .env     && php artisan package:discover --ansi     && php artisan wayfinder:generate --with-form     && npm run build     && rm -f .env

FROM base AS prod
WORKDIR /app
COPY --from=build /app /app
RUN rm -rf node_modules tests .git \
    && mkdir -p storage/app/public storage/app/private storage/framework/cache storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
    && php artisan storage:link --no-interaction
COPY docker/prod/Caddyfile /etc/caddy/Caddyfile
COPY docker/prod/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh
ENV APP_ENV=production APP_DEBUG=false
ENTRYPOINT ["entrypoint.sh"]
CMD ["frankenphp", "run", "--config", "/etc/caddy/Caddyfile"]
