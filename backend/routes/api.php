<?php

use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\BookingController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\GedungController;
use App\Http\Controllers\Api\V1\JurusanController;
use App\Http\Controllers\Api\V1\KalenderController;
use App\Http\Controllers\Api\V1\LaporanController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\PeriodeWarController;
use App\Http\Controllers\Api\V1\ProdiController;
use App\Http\Controllers\Api\V1\ProfileController;
use App\Http\Controllers\Api\V1\PublicJadwalController;
use App\Http\Controllers\Api\V1\RuanganController;
use App\Http\Controllers\Api\V1\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // ------------------------------------------------------------------
    // Public (tanpa autentikasi)
    // ------------------------------------------------------------------
    Route::prefix('public')->group(function () {
        Route::get('periode-aktif', [PublicJadwalController::class, 'periodeAktif']);
        Route::get('filter-options', [PublicJadwalController::class, 'filterOptions']);
        Route::get('jadwal', [PublicJadwalController::class, 'jadwal']);
        Route::get('jadwal/export', [PublicJadwalController::class, 'exportJadwal']);
    });

    // Foto profil (publik agar bisa dimuat tag <img> secara langsung)
    Route::get('profile/photo/{user}', [ProfileController::class, 'showPhoto']);

    // ------------------------------------------------------------------
    // Auth
    // ------------------------------------------------------------------
    Route::prefix('auth')->group(function () {
        Route::post('login', [AuthController::class, 'login'])->middleware('throttle:auth-login');
        Route::post('refresh', [AuthController::class, 'refresh'])->middleware('throttle:auth-refresh');
        Route::post('reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:password-reset');

        Route::middleware('auth:sanctum')->group(function () {
            Route::post('logout', [AuthController::class, 'logout']);
            Route::get('me', [AuthController::class, 'me']);
            Route::post('change-password', [AuthController::class, 'changePassword'])->middleware('throttle:10,1');
        });
    });

    // ------------------------------------------------------------------
    // Authenticated (semua role aktif)
    // ------------------------------------------------------------------
    Route::middleware(['auth:sanctum', 'active'])->group(function () {
        // Profil & foto pengguna
        Route::post('profile/photo', [ProfileController::class, 'uploadPhoto'])->middleware('throttle:20,1');
        Route::delete('profile/photo', [ProfileController::class, 'deletePhoto'])->middleware('throttle:20,1');

        // Master read (semua role)
        Route::get('jurusan', [JurusanController::class, 'index']);
        Route::get('prodi', [ProdiController::class, 'index']);
        Route::get('gedung', [GedungController::class, 'index']);
        Route::get('ruangan', [RuanganController::class, 'index']);

        // Periode war read
        Route::get('periode-war', [PeriodeWarController::class, 'index']);

        // Kalender & slot
        Route::get('kalender', [KalenderController::class, 'index']);
        Route::get('kalender/quick-search', [KalenderController::class, 'quickSearch']);
        Route::get('ruangan/{id}/slots', [KalenderController::class, 'ruanganSlots']);

        // Booking
        Route::get('booking', [BookingController::class, 'index']);
        Route::get('booking/export', [BookingController::class, 'export']);
        Route::get('booking/{id}', [BookingController::class, 'show']);
        Route::post('booking', [BookingController::class, 'store'])->middleware('throttle:booking');
        Route::post('booking/{id}/pindah', [BookingController::class, 'move'])->middleware('throttle:30,1');
        Route::delete('booking/{id}', [BookingController::class, 'destroy'])->middleware('throttle:30,1');

        // Notifikasi
        Route::get('notifications', [NotificationController::class, 'index']);
        Route::post('notifications/read-all', [NotificationController::class, 'readAll']);
        Route::post('notifications/{id}/read', [NotificationController::class, 'markRead']);

        // Dashboard Staff Prodi
        Route::get('dashboard/prodi', [DashboardController::class, 'prodi'])
            ->middleware('role:staff_prodi,staff_dekanat');

        // ------------------------------------------------------------------
        // Dekanat only
        // ------------------------------------------------------------------
        Route::middleware('role:staff_dekanat')->group(function () {
            // Master CRUD
            Route::post('jurusan', [JurusanController::class, 'store']);
            Route::put('jurusan/{id}', [JurusanController::class, 'update']);
            Route::delete('jurusan/{id}', [JurusanController::class, 'destroy']);

            Route::post('prodi', [ProdiController::class, 'store']);
            Route::put('prodi/{id}', [ProdiController::class, 'update']);
            Route::delete('prodi/{id}', [ProdiController::class, 'destroy']);

            Route::post('gedung', [GedungController::class, 'store']);
            Route::put('gedung/{id}', [GedungController::class, 'update']);
            Route::delete('gedung/{id}', [GedungController::class, 'destroy']);

            Route::post('ruangan', [RuanganController::class, 'store']);
            Route::put('ruangan/{id}', [RuanganController::class, 'update']);
            Route::delete('ruangan/{id}', [RuanganController::class, 'destroy']);

            // Periode war
            Route::post('periode-war', [PeriodeWarController::class, 'store']);
            Route::put('periode-war/{id}', [PeriodeWarController::class, 'update']);
            Route::get('periode-war/{id}/preview', [PeriodeWarController::class, 'preview']);
            Route::post('periode-war/{id}/aktifkan', [PeriodeWarController::class, 'activate']);
            Route::post('periode-war/{id}/tutup', [PeriodeWarController::class, 'close']);

            // Override slot, kuota overflow, & booking
            Route::patch('room-slots/{id}', [KalenderController::class, 'updateSlot']);
            Route::post('ruangan/{id}/open-overflow', [KalenderController::class, 'toggleRoomOverflow']);
            Route::post('booking/{id}/override-pindah', [BookingController::class, 'overrideMove'])->middleware('throttle:30,1');

            // Manajemen user Staff Prodi
            Route::get('users', [UserController::class, 'index']);
            Route::get('users/{id}', [UserController::class, 'show']);
            Route::post('users', [UserController::class, 'store']);
            Route::put('users/{id}', [UserController::class, 'update']);
            Route::post('users/{id}/reset-password', [UserController::class, 'resetPassword']);

            // Dashboard Dekanat
            Route::get('dashboard/dekanat', [DashboardController::class, 'dekanat']);

            // Laporan & audit log
            Route::get('laporan/penggunaan', [LaporanController::class, 'penggunaan']);
            Route::get('laporan/penggunaan/export', [LaporanController::class, 'export']);
            Route::get('laporan/log-aktivitas', [LaporanController::class, 'logAktivitas']);
            Route::get('laporan/log-actions', [LaporanController::class, 'logActions']);
        });
    });
});
