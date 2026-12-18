<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class GedungResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'nama' => $this->nama,
            'kode' => $this->kode,
            'jurusan_id' => $this->jurusan_id,
            'jurusan' => $this->whenLoaded('jurusan', fn () => $this->jurusan ? [
                'id' => $this->jurusan->id,
                'nama' => $this->jurusan->nama,
                'nama_singkat' => $this->jurusan->nama_singkat,
            ] : null),
            'jumlah_ruangan' => $this->whenCounted('ruangan'),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
