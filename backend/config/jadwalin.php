<?php

return [
    'access_token_ttl_minutes' => (int) env('SANCTUM_ACCESS_TOKEN_TTL', 15),
    'refresh_token_ttl_days' => (int) env('REFRESH_TOKEN_TTL_DAYS', 7),
    'booking_cancel_min_hours' => (int) env('BOOKING_CANCEL_MIN_HOURS', 24),
    'frontend_url' => env('FRONTEND_URL', 'http://localhost:5173'),
    'dekanat' => [
        'name' => env('DEKANAT_NAME', 'Staff Dekanat Fakultas Teknik'),
        'email' => env('DEKANAT_EMAIL', 'dekanat@ft.unila.ac.id'),
        'password' => env('DEKANAT_PASSWORD', 'JadwalinFT2026!'),
    ],
];
