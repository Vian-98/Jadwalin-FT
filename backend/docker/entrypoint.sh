#!/bin/sh
set -e

cd /var/www/html

# Pastikan direktori runtime ada dan dapat ditulis oleh www-data.
mkdir -p storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache
chown -R www-data:www-data storage bootstrap/cache

# Tunggu PostgreSQL siap (retry loop, maksimum ~90 detik).
if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
    echo "[entrypoint] Menunggu database & menjalankan migrasi..."
    attempt=1
    until php artisan migrate --force --no-interaction; do
        if [ "$attempt" -ge 30 ]; then
            echo "[entrypoint] Gagal terhubung ke database setelah 30 percobaan." >&2
            exit 1
        fi
        attempt=$((attempt + 1))
        sleep 3
    done
fi

# Seeder bersifat idempotent (updateOrCreate), aman dijalankan berulang.
if [ "${RUN_SEED:-true}" = "true" ]; then
    echo "[entrypoint] Menjalankan seeder data master..."
    php artisan db:seed --force --no-interaction
fi

# Bersihkan cache lama agar konfigurasi/env terbaru selalu dipakai.
php artisan config:clear >/dev/null 2>&1 || true
php artisan route:clear >/dev/null 2>&1 || true
php artisan view:clear >/dev/null 2>&1 || true

echo "[entrypoint] Menjalankan php-fpm, nginx, dan queue worker..."
exec /usr/bin/supervisord -c /etc/supervisor/conf.d/supervisord.conf
