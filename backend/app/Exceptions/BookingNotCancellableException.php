<?php

namespace App\Exceptions;

class BookingNotCancellableException extends ApiException
{
    public function __construct(string $message = 'Booking ini tidak dapat dibatalkan.', string $code = 'CANCELLATION_NOT_ALLOWED')
    {
        parent::__construct($code, $message, null, 422);
    }
}
