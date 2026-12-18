<?php

namespace App\Policies;

use App\Models\Booking;
use App\Models\User;

class BookingPolicy
{
    public function view(User $user, Booking $booking): bool
    {
        return $user->isDekanat() || (int) $user->prodi_id === (int) $booking->prodi_id;
    }

    public function cancel(User $user, Booking $booking): bool
    {
        return $user->isDekanat() || (int) $user->prodi_id === (int) $booking->prodi_id;
    }

    public function override(User $user, Booking $booking): bool
    {
        return $user->isDekanat();
    }
}
