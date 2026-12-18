<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('periode_war', function (Blueprint $table) {
            $table->id();
            $table->string('nama');
            $table->string('semester', 20);
            $table->string('tahun_akademik', 20);
            $table->timestampTz('tanggal_mulai_war');
            $table->timestampTz('tanggal_akhir_war');
            $table->unsignedSmallInteger('persentase_lock')->default(50);
            $table->time('jam_mulai_operasional')->default('07:30:00');
            $table->time('jam_akhir_operasional')->default('19:10:00');
            $table->unsignedSmallInteger('durasi_slot_menit')->default(50);
            $table->json('hari_operasional')->default('[1,2,3,4,5,6]');
            $table->unsignedSmallInteger('batas_batal_jam')->default(24);
            $table->date('tanggal_berlaku_mulai');
            $table->date('tanggal_berlaku_akhir');
            $table->string('status', 20)->default('draft');
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();
            $table->index(['status', 'tanggal_mulai_war']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('periode_war');
    }
};
