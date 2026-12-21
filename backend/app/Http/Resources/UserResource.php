<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'role' => $this->role?->value,
            'role_label' => $this->role?->label(),
            'prodi_id' => $this->prodi_id,
            'prodi' => $this->whenLoaded('prodi', fn () => $this->prodi ? [
                'id' => $this->prodi->id,
                'nama' => $this->prodi->nama,
                'kode' => $this->prodi->kode,
                'jenjang' => $this->prodi->jenjang?->value,
                'is_war_eligible' => $this->prodi->is_war_eligible,
                'jurusan_id' => $this->prodi->jurusan_id,
                'jurusan' => $this->prodi->relationLoaded('jurusan') && $this->prodi->jurusan ? [
                    'id' => $this->prodi->jurusan->id,
                    'nama' => $this->prodi->jurusan->nama,
                    'nama_singkat' => $this->prodi->jurusan->nama_singkat,
                    'kode' => $this->prodi->jurusan->kode,
                ] : null,
            ] : null),
            'is_active' => $this->is_active,
            'must_change_password' => $this->must_change_password,
            'profile_photo_url' => $this->profilePhotoUrl(),
            'has_profile_photo' => filled($this->profile_photo_path),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
