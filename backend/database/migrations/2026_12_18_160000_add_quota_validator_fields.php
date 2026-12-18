<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('periode_war', function (Blueprint $table) {
            $table->timestampTz('batas_prioritas_pemilik_at')->nullable()->after('persentase_lock');
        });

        Schema::table('bookings', function (Blueprint $table) {
            $table->boolean('is_external_jurusan')->default(false)->after('jumlah_slot');
            $table->index(
                ['periode_war_id', 'ruangan_id', 'tanggal', 'status', 'is_external_jurusan'],
                'bookings_quota_lookup_idx'
            );
        });

        // Backfill is_external_jurusan secara portabel (PostgreSQL & SQLite)
        $existingBookings = DB::table('bookings')
            ->join('prodi', 'bookings.prodi_id', '=', 'prodi.id')
            ->join('ruangan', 'bookings.ruangan_id', '=', 'ruangan.id')
            ->select('bookings.id', 'prodi.jurusan_id as prodi_jurusan_id', 'ruangan.jurusan_id as ruangan_jurusan_id')
            ->get();

        foreach ($existingBookings as $row) {
            DB::table('bookings')
                ->where('id', $row->id)
                ->update([
                    'is_external_jurusan' => ((int) ($row->prodi_jurusan_id ?? -1)) !== (int) $row->ruangan_jurusan_id,
                ]);
        }

        // Bersihkan pre-marked reserved_for_jurusan_id pada slot yang masih tersedia
        DB::table('room_slots')
            ->where('status', 'tersedia')
            ->whereNotNull('reserved_for_jurusan_id')
            ->update(['reserved_for_jurusan_id' => null]);

        Schema::create('room_quota_overrides', function (Blueprint $table) {
            $table->id();
            $table->foreignId('periode_war_id')->constrained('periode_war')->cascadeOnDelete();
            $table->foreignId('ruangan_id')->constrained('ruangan')->cascadeOnDelete();
            $table->date('tanggal')->nullable();
            $table->boolean('is_open_overflow')->default(true);
            $table->text('alasan');
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();

            $table->unique(['periode_war_id', 'ruangan_id', 'tanggal'], 'room_quota_overrides_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('room_quota_overrides');

        Schema::table('bookings', function (Blueprint $table) {
            $table->dropIndex('bookings_quota_lookup_idx');
            $table->dropColumn('is_external_jurusan');
        });

        Schema::table('periode_war', function (Blueprint $table) {
            $table->dropColumn('batas_prioritas_pemilik_at');
        });
    }
};
