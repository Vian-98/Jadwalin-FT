<?php

namespace App\Models;

use App\Enums\KondisiRuangan;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Ruangan extends Model
{
    protected $table = 'ruangan';

    protected $fillable = [
        'nama',
        'kode',
        'gedung_id',
        'lantai',
        'kapasitas',
        'minimal_mahasiswa',
        'fasilitas',
        'kondisi',
        'is_active',
        'catatan',
    ];

    protected function casts(): array
    {
        return [
            'fasilitas' => 'array',
            'kondisi' => KondisiRuangan::class,
            'is_active' => 'boolean',
            'kapasitas' => 'integer',
            'minimal_mahasiswa' => 'integer',
        ];
    }

    public function gedung(): BelongsTo
    {
        return $this->belongsTo(Gedung::class);
    }

    public function jurusan(): BelongsTo
    {
        return $this->belongsTo(Jurusan::class);
    }

    public function roomSlots(): HasMany
    {
        return $this->hasMany(RoomSlot::class);
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }
}
