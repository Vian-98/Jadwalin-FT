<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Jurusan extends Model
{
    protected $table = 'jurusan';

    protected $fillable = ['nama', 'nama_singkat', 'kode', 'gedung_utama'];

    public function prodi(): HasMany
    {
        return $this->hasMany(Prodi::class);
    }

    public function gedung(): HasMany
    {
        return $this->hasMany(Gedung::class);
    }

    public function ruangan(): HasMany
    {
        return $this->hasMany(Ruangan::class);
    }
}
