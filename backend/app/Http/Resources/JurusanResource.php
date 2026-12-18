<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class JurusanResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'nama' => $this->nama,
            'nama_singkat' => $this->nama_singkat,
            'kode' => $this->kode,
            'gedung_utama' => $this->gedung_utama,
            'jumlah_prodi' => $this->whenCounted('prodi'),
            'jumlah_ruangan' => $this->whenCounted('ruangan'),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
