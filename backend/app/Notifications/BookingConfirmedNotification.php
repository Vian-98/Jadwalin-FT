<?php

namespace App\Notifications;

use App\Models\Booking;
use Illuminate\Notifications\Notification;

class BookingConfirmedNotification extends Notification
{
    public function __construct(private readonly Booking $booking)
    {
    }

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toArray(object $notifiable): array
    {
        return [
            'type' => 'booking_confirmed',
            'title' => 'Booking Berhasil Dikonfirmasi',
            'message' => sprintf(
                'Booking %s di %s pada %s %s-%s telah dikonfirmasi.',
                $this->booking->nama_kegiatan,
                $this->booking->ruangan?->nama ?? 'ruangan',
                $this->booking->tanggal?->toDateString(),
                substr((string) $this->booking->jam_mulai, 0, 5),
                substr((string) $this->booking->jam_selesai, 0, 5),
            ),
            'booking_id' => $this->booking->id,
        ];
    }
}
