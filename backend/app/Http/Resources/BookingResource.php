<?php

namespace App\Http\Resources;

use App\Services\SlotGeneratorService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BookingResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $status = $this->status?->value ?? (string) $this->status;
        $hariKe = (int) ($this->hari_ke ?: ($this->tanggal?->dayOfWeekIso ?? 1));

        return [
            'id' => $this->id,
            'periode_war_id' => $this->periode_war_id,
            'ruangan_id' => $this->ruangan_id,
            'prodi_id' => $this->prodi_id,
            'user_id' => $this->user_id,
            'hari_ke' => $hariKe,
            'hari_label' => SlotGeneratorService::HARI_LABELS[$hariKe] ?? 'Senin',
            'tanggal' => $this->tanggal?->toDateString(),
            'jam_mulai' => substr((string) $this->jam_mulai, 0, 5),
            'jam_selesai' => substr((string) $this->jam_selesai, 0, 5),
            'jumlah_slot' => $this->jumlah_slot,
            'nama_kegiatan' => $this->nama_kegiatan,
            'nama_dosen' => $this->nama_dosen,
            'jumlah_mahasiswa' => $this->jumlah_mahasiswa,
            'keterangan' => $this->keterangan,
            'status' => $status,
            'status_label' => match ($status) {
                'confirmed' => 'Terkonfirmasi',
                'cancelled_by_prodi' => 'Dibatalkan Prodi',
                'cancelled_by_dekanat' => 'Dibatalkan Dekanat',
                default => $status,
            },
            'cancelled_by' => $this->cancelled_by,
            'cancelled_at' => $this->cancelled_at?->toIso8601String(),
            'alasan_pembatalan' => $this->alasan_pembatalan,
            'alasan_override' => $this->alasan_override,
            'is_dekanat_override' => $this->is_dekanat_override,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'ruangan' => $this->whenLoaded('ruangan', fn () => $this->ruangan ? [
                'id' => $this->ruangan->id,
                'nama' => $this->ruangan->nama,
                'kode' => $this->ruangan->kode,
                'kapasitas' => $this->ruangan->kapasitas,
                'lantai' => $this->ruangan->lantai,
                'gedung' => $this->ruangan->relationLoaded('gedung') && $this->ruangan->gedung ? [
                    'id' => $this->ruangan->gedung->id,
                    'nama' => $this->ruangan->gedung->nama,
                    'kode' => $this->ruangan->gedung->kode,
                ] : null,
            ] : null),
            'prodi' => $this->whenLoaded('prodi', fn () => $this->prodi ? [
                'id' => $this->prodi->id,
                'nama' => $this->prodi->nama,
                'jenjang' => $this->prodi->jenjang?->value,
                'kode' => $this->prodi->kode,
                'jurusan' => $this->prodi->relationLoaded('jurusan') && $this->prodi->jurusan ? [
                    'id' => $this->prodi->jurusan->id,
                    'nama' => $this->prodi->jurusan->nama,
                    'nama_singkat' => $this->prodi->jurusan->nama_singkat,
                ] : null,
            ] : null),
            'user' => $this->whenLoaded('user', fn () => $this->user ? [
                'id' => $this->user->id,
                'name' => $this->user->name,
                'email' => $this->user->email,
            ] : null),
            'cancelled_by_user' => $this->whenLoaded('cancelledBy', fn () => $this->cancelledBy ? [
                'id' => $this->cancelledBy->id,
                'name' => $this->cancelledBy->name,
            ] : null),
            'periode_war' => $this->whenLoaded('periodeWar', fn () => $this->periodeWar ? [
                'id' => $this->periodeWar->id,
                'nama' => $this->periodeWar->nama,
                'semester' => $this->periodeWar->semester?->value,
                'tahun_akademik' => $this->periodeWar->tahun_akademik,
                'batas_batal_jam' => $this->periodeWar->batas_batal_jam,
                'status' => $this->periodeWar->status?->value,
            ] : null),
            'slot_ids' => $this->whenLoaded('slots', fn () => $this->slots
                ->where('is_active', true)
                ->pluck('room_slot_id')
                ->values()
                ->all()),
        ];
    }
}
