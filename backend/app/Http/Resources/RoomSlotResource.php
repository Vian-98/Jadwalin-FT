<?php

namespace App\Http\Resources;

use App\Services\SlotGeneratorService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RoomSlotResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $user = $request->user();
        $isDekanat = $user?->isDekanat() ?? false;

        $status = $this->status?->value ?? (string) $this->status;

        // Status tampilan bersih: hanya kosong, terisi, atau ditutup (tanpa label "Khusus Jurusan X" di sel jam)
        $displayStatus = match ($status) {
            'ditutup' => 'ditutup',
            'terbooking' => 'terisi',
            default => 'kosong',
        };

        $booking = null;
        $masked = false;
        if ($status === 'terbooking') {
            $activeBookingSlot = $this->relationLoaded('activeBookingSlot') ? $this->activeBookingSlot : null;
            $bookingModel = $activeBookingSlot?->booking;
            if ($bookingModel) {
                $isOwn = ! $isDekanat && $user?->prodi_id && (int) $bookingModel->prodi_id === (int) $user->prodi_id;
                if ($isDekanat || $isOwn) {
                    $booking = [
                        'booking_id' => $bookingModel->id,
                        'prodi_id' => $bookingModel->prodi_id,
                        'prodi_nama' => $bookingModel->prodi?->nama,
                        'prodi_jenjang' => $bookingModel->prodi?->jenjang?->value,
                        'nama_kegiatan' => $bookingModel->nama_kegiatan,
                        'nama_dosen' => $bookingModel->nama_dosen,
                        'keterangan' => $bookingModel->keterangan,
                        'milik_sendiri' => $isOwn,
                    ];
                } else {
                    $masked = true;
                }
            }
        }

        $canBook = $user !== null && $status === 'tersedia';
        $jamMulaiShort = substr((string) $this->jam_mulai, 0, 5);
        $canStartBooking = $canBook && $jamMulaiShort < '17:00';
        $hariKe = (int) ($this->hari_ke ?: ($this->tanggal?->dayOfWeekIso ?? 1));

        $label = match ($displayStatus) {
            'ditutup' => 'Tutup',
            'terisi' => $masked ? 'Terisi' : ($booking['nama_kegiatan'] ?? 'Terisi'),
            default => 'Kosong',
        };

        return [
            'id' => $this->id,
            'ruangan_id' => $this->ruangan_id,
            'periode_war_id' => $this->periode_war_id,
            'hari_ke' => $hariKe,
            'hari_label' => SlotGeneratorService::HARI_LABELS[$hariKe] ?? 'Senin',
            'tanggal' => $this->tanggal?->toDateString(),
            'jam_mulai' => $jamMulaiShort,
            'jam_selesai' => substr((string) $this->jam_selesai, 0, 5),
            'jam_mulai_detik' => (string) $this->jam_mulai,
            'jam_selesai_detik' => (string) $this->jam_selesai,
            'status' => $status,
            'display_status' => $displayStatus,
            'reserved_for_jurusan_id' => null,
            'reserved_for_jurusan' => null,
            'can_book' => $canBook,
            'can_start_booking' => $canStartBooking,
            'is_masked' => $masked,
            'label' => $label,
            'booking' => $booking,
        ];
    }
}
