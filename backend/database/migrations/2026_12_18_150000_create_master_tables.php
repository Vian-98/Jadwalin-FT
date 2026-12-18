<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('jurusan', function (Blueprint $table) {
            $table->id();
            $table->string('nama')->unique();
            $table->string('nama_singkat');
            $table->string('kode')->unique();
            $table->string('gedung_utama')->nullable();
            $table->timestamps();
        });

        Schema::create('prodi', function (Blueprint $table) {
            $table->id();
            $table->string('nama');
            $table->string('jenjang', 20);
            $table->string('kode')->unique();
            $table->foreignId('jurusan_id')->nullable()->constrained('jurusan')->nullOnDelete();
            $table->boolean('is_war_eligible')->default(true);
            $table->timestamps();
            $table->index(['jurusan_id', 'jenjang']);
        });

        Schema::create('gedung', function (Blueprint $table) {
            $table->id();
            $table->string('nama');
            $table->string('kode')->unique();
            $table->foreignId('jurusan_id')->nullable()->constrained('jurusan')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('ruangan', function (Blueprint $table) {
            $table->id();
            $table->string('nama');
            $table->string('kode')->unique();
            $table->foreignId('gedung_id')->constrained('gedung')->restrictOnDelete();
            $table->foreignId('jurusan_id')->constrained('jurusan')->restrictOnDelete();
            $table->string('lantai', 20);
            $table->integer('kapasitas');
            $table->json('fasilitas')->default('{}');
            $table->string('kondisi', 30)->default('baik');
            $table->boolean('is_active')->default(true);
            $table->text('catatan')->nullable();
            $table->timestamps();
            $table->index(['jurusan_id', 'is_active']);
            $table->index(['gedung_id', 'is_active']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ruangan');
        Schema::dropIfExists('gedung');
        Schema::dropIfExists('prodi');
        Schema::dropIfExists('jurusan');
    }
};
