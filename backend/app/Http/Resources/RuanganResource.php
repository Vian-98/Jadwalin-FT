<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RuanganResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'nama' => $this->nama,
            'kode' => $this->kode,
            'gedung_id' => $this->gedung_id,
            'jurusan_id' => $this->jurusan_id,
            'lantai' => $this->lantai,
            'kapasitas' => $this->kapasitas,
            'fasilitas' => $this->fasilitas ?? [],
            'kondisi' => $this->kondisi?->value,
            'is_active' => $this->is_active,
            'catatan' => $this->catatan,
            'gedung' => $this->whenLoaded('gedung', fn () => $this->gedung ? [
                'id' => $this->gedung->id,
                'nama' => $this->gedung->nama,
                'kode' => $this->gedung->kode,
            ] : null),
            'jurusan' => $this->whenLoaded('jurusan', fn () => $this->jurusan ? [
                'id' => $this->jurusan->id,
                'nama' => $this->jurusan->nama,
                'nama_singkat' => $this->jurusan->nama_singkat,
            ] : null),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
