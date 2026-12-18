<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('bookings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('periode_war_id')->constrained('periode_war')->restrictOnDelete();
            $table->foreignId('ruangan_id')->constrained('ruangan')->restrictOnDelete();
            $table->foreignId('prodi_id')->constrained('prodi')->restrictOnDelete();
            $table->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $table->date('tanggal');
            $table->time('jam_mulai');
            $table->time('jam_selesai');
            $table->unsignedSmallInteger('jumlah_slot')->default(1);
            $table->string('nama_kegiatan');
            $table->text('keterangan')->nullable();
            $table->string('status', 30)->default('confirmed');
            $table->foreignId('cancelled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('cancelled_at')->nullable();
            $table->text('alasan_pembatalan')->nullable();
            $table->text('alasan_override')->nullable();
            $table->boolean('is_dekanat_override')->default(false);
            $table->timestamps();

            $table->index(['prodi_id', 'status']);
            $table->index(['periode_war_id', 'tanggal', 'status']);
            $table->index(['ruangan_id', 'tanggal']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bookings');
    }
};
