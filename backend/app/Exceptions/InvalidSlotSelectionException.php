<?php

namespace App\Exceptions;

class InvalidSlotSelectionException extends ApiException
{
    public function __construct(string $message = 'Pilihan slot tidak valid. Pastikan slot berurutan di ruangan dan tanggal yang sama.', mixed $details = null)
    {
        parent::__construct('INVALID_SLOT_SELECTION', $message, $details, 422);
    }
}
