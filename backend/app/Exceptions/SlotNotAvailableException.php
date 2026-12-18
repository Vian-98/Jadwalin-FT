<?php

namespace App\Exceptions;

class SlotNotAvailableException extends ApiException
{
    public function __construct(string $message = 'Slot ini baru saja diambil oleh prodi lain. Silakan pilih slot lain.')
    {
        parent::__construct('SLOT_TAKEN', $message, null, 409);
    }
}
