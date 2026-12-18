<?php

namespace App\Models;

use App\Enums\StatusBooking;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Booking extends Model
{
    protected $fillable = [
        'periode_war_id',
        'ruangan_id',
        'prodi_id',
        'user_id',
        'hari_ke',
        'tanggal',
        'jam_mulai',
        'jam_selesai',
        'jumlah_slot',
        'is_external_jurusan',
        'nama_kegiatan',
        'nama_dosen',
        'keterangan',
        'status',
        'cancelled_by',
        'cancelled_at',
        'alasan_pembatalan',
        'alasan_override',
        'is_dekanat_override',
    ];

    protected function casts(): array
    {
        return [
            'hari_ke' => 'integer',
            'tanggal' => 'date',
            'cancelled_at' => 'datetime',
            'is_dekanat_override' => 'boolean',
            'is_external_jurusan' => 'boolean',
            'jumlah_slot' => 'integer',
            'status' => StatusBooking::class,
        ];
    }

    public function periodeWar(): BelongsTo
    {
        return $this->belongsTo(PeriodeWar::class);
    }

    public function ruangan(): BelongsTo
    {
        return $this->belongsTo(Ruangan::class);
    }

    public function prodi(): BelongsTo
    {
        return $this->belongsTo(Prodi::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function cancelledBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by');
    }

    public function slots(): HasMany
    {
        return $this->hasMany(BookingSlot::class);
    }

    public function roomSlots(): BelongsToMany
    {
        return $this->belongsToMany(RoomSlot::class, 'booking_slots')
            ->withPivot(['is_active', 'created_at']);
    }
}
