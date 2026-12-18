<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class RoomQuotaOverride extends Model
{
    protected $table = 'room_quota_overrides';

    protected $fillable = [
        'periode_war_id',
        'ruangan_id',
        'tanggal',
        'is_open_overflow',
        'alasan',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'tanggal' => 'date',
            'is_open_overflow' => 'boolean',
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

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
