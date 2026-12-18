<?php

namespace App\Enums;

enum StatusBooking: string
{
    case Confirmed = 'confirmed';
    case CancelledByProdi = 'cancelled_by_prodi';
    case CancelledByDekanat = 'cancelled_by_dekanat';
}
