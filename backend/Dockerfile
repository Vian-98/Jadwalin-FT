# syntax=docker/dockerfile:1

FROM composer:2 AS vendor

WORKDIR /app

COPY composer.json composer.lock ./
# Tahap vendor hanya mengunduh dependensi; ekstensi PHP tersedia di tahap runtime.
RUN composer install \
    --no-dev \
    --no-interaction \
    --no-scripts \
    --prefer-dist \
    --optimize-autoloader \
    --ignore-platform-reqs

COPY . .
RUN composer dump-autoload --no-dev --optimize --classmap-authoritative \
    && php artisan package:discover --ansi || true

# ---------------------------------------------------------------------------
FROM php:8.4-fpm-alpine AS runtime

# Ekstensi PHP yang dibutuhkan Laravel, PostgreSQL, PhpSpreadsheet, DomPDF
# (Predis murni PHP sehingga tidak membutuhkan ekstensi redis native).
RUN apk add --no-cache \
        nginx \
        supervisor \
        curl \
        libzip-dev \
        libpng-dev \
        libjpeg-turbo-dev \
        freetype-dev \
        icu-dev \
        libxml2-dev \
        oniguruma-dev \
        postgresql-dev \
        shadow \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install -j"$(nproc)" \
        pdo_pgsql \
        pgsql \
        bcmath \
        pcntl \
        opcache \
        zip \
        gd \
        intl \
        exif \
    && rm -rf /var/cache/apk/*

WORKDIR /var/www/html

COPY --from=vendor /app /var/www/html

# Discovery paket Laravel dijalankan dengan PHP runtime (8.4) agar kompatibel
# dengan dependensi yang di-resolve pada PHP 8.4.
RUN php artisan package:discover --ansi || true

# Konfigurasi PHP produksi
RUN cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && printf '%s\n' \
        'memory_limit = 512M' \
        'upload_max_filesize = 25M' \
        'post_max_size = 25M' \
        'expose_php = Off' \
        'opcache.enable = 1' \
        'opcache.memory_consumption = 192' \
        'opcache.max_accelerated_files = 20000' \
        'opcache.validate_timestamps = 0' \
        'date.timezone = Asia/Jakarta' \
        > "$PHP_INI_DIR/conf.d/zz-jadwalin.ini"

COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY docker/supervisord.conf /etc/supervisor/conf.d/supervisord.conf
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh \
    && rm -f /etc/nginx/http.d/default.conf 2>/dev/null || true

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=5 \
    CMD wget -qO- http://127.0.0.1/up >/dev/null 2>&1 || exit 1

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
