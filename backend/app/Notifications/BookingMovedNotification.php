<?php

namespace App\Notifications;

use App\Models\Booking;
use Illuminate\Notifications\Notification;

class BookingMovedNotification extends Notification
{
    public function __construct(private readonly Booking $booking, private readonly string $reason)
    {
    }

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toArray(object $notifiable): array
    {
        return [
            'type' => 'booking_moved_by_dekanat',
            'title' => 'Jadwal Booking Dipindahkan Dekanat',
            'message' => sprintf(
                'Booking %s dipindahkan ke %s pada %s %s-%s. Alasan: %s',
                $this->booking->nama_kegiatan,
                $this->booking->ruangan?->nama ?? 'ruangan',
                $this->booking->tanggal?->toDateString(),
                substr((string) $this->booking->jam_mulai, 0, 5),
                substr((string) $this->booking->jam_selesai, 0, 5),
                $this->reason,
            ),
            'booking_id' => $this->booking->id,
        ];
    }
}
