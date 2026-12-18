<?php

namespace App\Exceptions;

class QuotaExternalExceededException extends ApiException
{
    public function __construct(
        string $message = 'Batas kuota prodi luar untuk ruangan ini pada hari tersebut sudah penuh. Sisa slot dicadangkan untuk jurusan pemilik ruangan.',
        ?array $details = null,
    ) {
        parent::__construct('QUOTA_EXTERNAL_EXCEEDED', $message, $details, 403);
    }
}
