<?php

namespace App\Exceptions;

class WarInactiveException extends ApiException
{
    public function __construct(string $message = 'Periode war sedang tidak aktif atau di luar rentang waktu war.')
    {
        parent::__construct('WAR_NOT_ACTIVE', $message, null, 403);
    }
}
