<?php

namespace App\Enums;

enum StatusPeriodeWar: string
{
    case Draft = 'draft';
    case Aktif = 'aktif';
    case Tutup = 'tutup';
    case Arsip = 'arsip';
}
