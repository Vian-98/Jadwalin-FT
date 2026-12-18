<?php

namespace App\Enums;

enum StatusSlot: string
{
    case Tersedia = 'tersedia';
    case Terbooking = 'terbooking';
    case Ditutup = 'ditutup';
}
