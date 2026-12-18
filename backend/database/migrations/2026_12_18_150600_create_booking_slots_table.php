<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('booking_slots', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->constrained('bookings')->cascadeOnDelete();
            $table->foreignId('room_slot_id')->constrained('room_slots')->restrictOnDelete();
            $table->boolean('is_active')->default(true);
            $table->timestampTz('created_at')->useCurrent();

            $table->index(['booking_id', 'is_active']);
            $table->index(['room_slot_id', 'is_active']);
        });

        // Proteksi lapis kedua: hanya satu booking aktif per slot.
        DB::statement('CREATE UNIQUE INDEX booking_slots_one_active_per_slot ON booking_slots (room_slot_id) WHERE is_active = true');
    }

    public function down(): void
    {
        DB::statement('DROP INDEX IF EXISTS booking_slots_one_active_per_slot');
        Schema::dropIfExists('booking_slots');
    }
};
