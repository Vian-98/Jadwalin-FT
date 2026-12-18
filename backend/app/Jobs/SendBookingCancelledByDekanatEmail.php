<?php

namespace App\Jobs;

use App\Mail\BookingCancelledByDekanatMail;
use App\Models\Booking;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Mail;

class SendBookingCancelledByDekanatEmail implements ShouldQueue
{
    use Queueable;

    public function __construct(public readonly int $bookingId)
    {
    }

    public function handle(): void
    {
        $booking = Booking::with(['ruangan.gedung', 'prodi.jurusan', 'periodeWar', 'user', 'cancelledBy'])->find($this->bookingId);
        if (! $booking || ! $booking->user?->email) {
            return;
        }

        Mail::to($booking->user->email)->send(new BookingCancelledByDekanatMail($booking));
    }
}
