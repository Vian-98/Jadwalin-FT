<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PeriodeWarResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'nama' => $this->nama,
            'semester' => $this->semester?->value,
            'tahun_akademik' => $this->tahun_akademik,
            'tanggal_mulai_war' => $this->tanggal_mulai_war?->toIso8601String(),
            'tanggal_akhir_war' => $this->tanggal_akhir_war?->toIso8601String(),
            'tanggal_berlaku_mulai' => $this->tanggal_berlaku_mulai?->toDateString(),
            'tanggal_berlaku_akhir' => $this->tanggal_berlaku_akhir?->toDateString(),
            'persentase_lock' => $this->persentase_lock,
            'batas_prioritas_pemilik_at' => $this->batas_prioritas_pemilik_at?->toIso8601String(),
            'is_priority_cutoff_passed' => $this->isPriorityCutoffPassed(),
            'jam_mulai_operasional' => substr((string) $this->jam_mulai_operasional, 0, 5),
            'jam_akhir_operasional' => substr((string) $this->jam_akhir_operasional, 0, 5),
            'durasi_slot_menit' => $this->durasi_slot_menit,
            'hari_operasional' => $this->hari_operasional ?? [],
            'batas_batal_jam' => $this->batas_batal_jam,
            'status' => $this->status?->value,
            'status_label' => match ($this->status?->value) {
                'draft' => 'Draft',
                'aktif' => 'Aktif',
                'tutup' => 'Ditutup',
                'arsip' => 'Arsip',
                default => (string) $this->status?->value,
            },
            'is_dalam_rentang_war' => $this->isDalamRentangWar(),
            'created_by' => $this->created_by,
            'creator' => $this->whenLoaded('creator', fn () => $this->creator ? ['id' => $this->creator->id, 'name' => $this->creator->name] : null),
            'total_slot' => $this->whenCounted('roomSlots'),
            'jumlah_booking' => $this->whenCounted('bookings'),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
