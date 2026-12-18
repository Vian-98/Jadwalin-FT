<?php

namespace App\Jobs;

use App\Mail\TemporaryPasswordMail;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Mail;

class SendTemporaryPasswordEmail implements ShouldQueue
{
    use Queueable;

    public function __construct(
        public readonly string $recipientName,
        public readonly string $recipientEmail,
        #[\SensitiveParameter] public readonly string $temporaryPassword,
    ) {
    }

    public function handle(): void
    {
        Mail::to($this->recipientEmail)->send(new TemporaryPasswordMail($this->recipientName, $this->temporaryPassword));
    }
}
