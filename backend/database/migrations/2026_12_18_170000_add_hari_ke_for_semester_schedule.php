<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('room_slots', function (Blueprint $table) {
            $table->unsignedSmallInteger('hari_ke')->default(1)->after('periode_war_id');
            $table->index(['periode_war_id', 'hari_ke', 'ruangan_id', 'status'], 'room_slots_periode_hari_ruangan_idx');
        });

        Schema::table('bookings', function (Blueprint $table) {
            $table->unsignedSmallInteger('hari_ke')->default(1)->after('user_id');
            $table->index(['periode_war_id', 'hari_ke', 'ruangan_id', 'status'], 'bookings_periode_hari_ruangan_idx');
        });

        // Backfill hari_ke (1=Senin .. 6=Sabtu, 7=Minggu) secara portabel
        DB::table('room_slots')->select('id', 'tanggal')->orderBy('id')->chunk(1000, function ($rows) {
            foreach ($rows as $row) {
                $dow = Carbon::parse($row->tanggal)->dayOfWeekIso;
                DB::table('room_slots')->where('id', $row->id)->update(['hari_ke' => $dow]);
            }
        });

        DB::table('bookings')->select('id', 'tanggal')->orderBy('id')->chunk(500, function ($rows) {
            foreach ($rows as $row) {
                $dow = Carbon::parse($row->tanggal)->dayOfWeekIso;
                DB::table('bookings')->where('id', $row->id)->update(['hari_ke' => $dow]);
            }
        });
    }

    public function down(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->dropIndex('bookings_periode_hari_ruangan_idx');
            $table->dropColumn('hari_ke');
        });

        Schema::table('room_slots', function (Blueprint $table) {
            $table->dropIndex('room_slots_periode_hari_ruangan_idx');
            $table->dropColumn('hari_ke');
        });
    }
};
