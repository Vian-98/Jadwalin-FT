<?php

namespace App\Models;

use App\Enums\Jenjang;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Prodi extends Model
{
    protected $table = 'prodi';

    protected $fillable = ['nama', 'jenjang', 'kode', 'jurusan_id', 'is_war_eligible'];

    protected function casts(): array
    {
        return [
            'jenjang' => Jenjang::class,
            'is_war_eligible' => 'boolean',
        ];
    }

    public function jurusan(): BelongsTo
    {
        return $this->belongsTo(Jurusan::class);
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }
}
