<?php

namespace App\Notifications;

use App\Models\Booking;
use Illuminate\Notifications\Notification;

class BookingCancelledNotification extends Notification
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
            'type' => 'booking_cancelled_by_dekanat',
            'title' => 'Booking Dibatalkan oleh Dekanat',
            'message' => sprintf(
                'Booking %s di %s pada %s dibatalkan oleh Dekanat. Alasan: %s',
                $this->booking->nama_kegiatan,
                $this->booking->ruangan?->nama ?? 'ruangan',
                $this->booking->tanggal?->toDateString(),
                $this->reason,
            ),
            'booking_id' => $this->booking->id,
        ];
    }
}
