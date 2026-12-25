<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->unsignedInteger('jumlah_mahasiswa')->nullable()->after('nama_dosen');
        });

        Schema::table('ruangan', function (Blueprint $table) {
            $table->unsignedInteger('minimal_mahasiswa')->default(0)->after('kapasitas');
        });

        // Ruangan tidak lagi memiliki jurusan pemilik; nilai lama disimpan tetapi tidak dipakai aplikasi.
        Schema::table('ruangan', function (Blueprint $table) {
            $table->dropForeign(['jurusan_id']);
        });
        Schema::table('ruangan', function (Blueprint $table) {
            $table->unsignedBigInteger('jurusan_id')->nullable()->change();
            $table->foreign('jurusan_id')->references('id')->on('jurusan')->nullOnDelete();
        });
    }

    public function down(): void
    {
        // jurusan_id dibiarkan nullable karena ruangan baru tidak memiliki nilainya.
        Schema::table('ruangan', fn (Blueprint $table) => $table->dropColumn('minimal_mahasiswa'));
        Schema::table('bookings', fn (Blueprint $table) => $table->dropColumn('jumlah_mahasiswa'));
    }
};
