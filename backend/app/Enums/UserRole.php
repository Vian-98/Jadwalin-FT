<?php

namespace App\Enums;

enum UserRole: string
{
    case StaffProdi = 'staff_prodi';
    case StaffDekanat = 'staff_dekanat';

    public function label(): string
    {
        return match ($this) {
            self::StaffProdi => 'Staff Prodi',
            self::StaffDekanat => 'Staff Dekanat',
        };
    }
}
