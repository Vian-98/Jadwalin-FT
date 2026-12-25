<?php

namespace App\Models;

use App\Enums\StatusSlot;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class RoomSlot extends Model
{
    protected $table = 'room_slots';

    protected $fillable = [
        'ruangan_id',
        'periode_war_id',
        'hari_ke',
        'tanggal',
        'jam_mulai',
        'jam_selesai',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'hari_ke' => 'integer',
            'tanggal' => 'date',
            'status' => StatusSlot::class,
        ];
    }

    public function ruangan(): BelongsTo
    {
        return $this->belongsTo(Ruangan::class);
    }

    public function periodeWar(): BelongsTo
    {
        return $this->belongsTo(PeriodeWar::class);
    }

    public function bookingSlots(): HasMany
    {
        return $this->hasMany(BookingSlot::class);
    }

    public function activeBookingSlot(): HasOne
    {
        return $this->hasOne(BookingSlot::class)->where('is_active', true);
    }
}
