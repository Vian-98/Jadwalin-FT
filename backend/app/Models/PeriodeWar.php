<?php

namespace App\Models;

use App\Enums\Semester;
use App\Enums\StatusPeriodeWar;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PeriodeWar extends Model
{
    protected $table = 'periode_war';

    protected $fillable = [
        'nama',
        'semester',
        'tahun_akademik',
        'tanggal_mulai_war',
        'tanggal_akhir_war',
        'persentase_lock',
        'batas_prioritas_pemilik_at',
        'jam_mulai_operasional',
        'jam_akhir_operasional',
        'durasi_slot_menit',
        'hari_operasional',
        'batas_batal_jam',
        'tanggal_berlaku_mulai',
        'tanggal_berlaku_akhir',
        'status',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'semester' => Semester::class,
            'status' => StatusPeriodeWar::class,
            'tanggal_mulai_war' => 'datetime',
            'tanggal_akhir_war' => 'datetime',
            'batas_prioritas_pemilik_at' => 'datetime',
            'tanggal_berlaku_mulai' => 'date',
            'tanggal_berlaku_akhir' => 'date',
            'hari_operasional' => 'array',
            'persentase_lock' => 'integer',
            'durasi_slot_menit' => 'integer',
            'batas_batal_jam' => 'integer',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function roomSlots(): HasMany
    {
        return $this->hasMany(RoomSlot::class);
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }

    public function quotaOverrides(): HasMany
    {
        return $this->hasMany(RoomQuotaOverride::class);
    }

    public function isPriorityCutoffPassed(?Carbon $waktu = null): bool
    {
        if (! $this->batas_prioritas_pemilik_at) {
            return false;
        }

        $waktu ??= now();

        return $waktu->greaterThanOrEqualTo($this->batas_prioritas_pemilik_at);
    }

    public function isDalamRentangWar(?Carbon $waktu = null): bool
    {
        $waktu ??= now();

        return $this->status === StatusPeriodeWar::Aktif
            && $waktu->greaterThanOrEqualTo($this->tanggal_mulai_war)
            && $waktu->lessThanOrEqualTo($this->tanggal_akhir_war);
    }
}
