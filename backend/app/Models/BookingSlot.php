<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BookingSlot extends Model
{
    public $timestamps = false;

    protected $fillable = ['booking_id', 'room_slot_id', 'is_active', 'created_at'];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'created_at' => 'datetime',
        ];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function roomSlot(): BelongsTo
    {
        return $this->belongsTo(RoomSlot::class);
    }
}
