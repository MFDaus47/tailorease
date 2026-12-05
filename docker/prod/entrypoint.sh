#!/bin/sh
set -e
# Built from the real environment on every start, so a changed .env.production takes effect on restart.
php artisan config:cache
php artisan route:cache
php artisan view:cache
php artisan event:cache
exec "$@"
