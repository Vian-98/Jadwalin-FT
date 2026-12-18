<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProdiResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'nama' => $this->nama,
            'jenjang' => $this->jenjang?->value,
            'kode' => $this->kode,
            'jurusan_id' => $this->jurusan_id,
            'is_war_eligible' => $this->is_war_eligible,
            'jurusan' => $this->whenLoaded('jurusan', fn () => $this->jurusan ? [
                'id' => $this->jurusan->id,
                'nama' => $this->jurusan->nama,
                'nama_singkat' => $this->jurusan->nama_singkat,
                'kode' => $this->jurusan->kode,
            ] : null),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
