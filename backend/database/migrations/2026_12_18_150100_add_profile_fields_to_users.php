<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('role', 30)->default('staff_prodi')->after('password');
            $table->foreignId('prodi_id')->nullable()->after('role')->constrained('prodi')->nullOnDelete();
            $table->boolean('is_active')->default(true)->after('prodi_id');
            $table->boolean('must_change_password')->default(false)->after('is_active');
            $table->index(['role', 'is_active']);
        });

        // Satu prodi hanya boleh punya satu akun aktif (v1).
        DB::statement('CREATE UNIQUE INDEX users_one_active_per_prodi ON users (prodi_id) WHERE prodi_id IS NOT NULL AND is_active = true');
    }

    public function down(): void
    {
        DB::statement('DROP INDEX IF EXISTS users_one_active_per_prodi');
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('prodi_id');
            $table->dropColumn(['role', 'is_active', 'must_change_password']);
        });
    }
};
