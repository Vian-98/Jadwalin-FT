<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('room_slots', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ruangan_id')->constrained('ruangan')->cascadeOnDelete();
            $table->foreignId('periode_war_id')->constrained('periode_war')->cascadeOnDelete();
            $table->date('tanggal');
            $table->time('jam_mulai');
            $table->time('jam_selesai');
            $table->foreignId('reserved_for_jurusan_id')->nullable()->constrained('jurusan')->nullOnDelete();
            $table->string('status', 20)->default('tersedia');
            $table->timestamps();

            $table->unique(['ruangan_id', 'tanggal', 'jam_mulai']);
            $table->index(['periode_war_id', 'tanggal', 'status'], 'room_slots_periode_tanggal_status_idx');
            $table->index(['ruangan_id', 'periode_war_id', 'tanggal'], 'room_slots_ruangan_periode_tanggal_idx');
            $table->index('reserved_for_jurusan_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('room_slots');
    }
};
