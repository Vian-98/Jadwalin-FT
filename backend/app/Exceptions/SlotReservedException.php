<?php

namespace App\Exceptions;

class SlotReservedException extends ApiException
{
    public function __construct(string $message = 'Slot ini dikhususkan untuk prodi dari jurusan pemilik ruangan.')
    {
        parent::__construct('SLOT_RESERVED_FOR_OTHER_JURUSAN', $message, null, 403);
    }
}
