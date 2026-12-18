<?php

namespace App\Jobs;

use App\Mail\PasswordResetMail;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Mail;

class SendPasswordResetEmail implements ShouldQueue
{
    use Queueable;

    public function __construct(
        public readonly string $recipientName,
        public readonly string $recipientEmail,
        public readonly string $resetLink,
        public readonly string $actorName,
        public readonly string $time,
    ) {
    }

    public function handle(): void
    {
        Mail::to($this->recipientEmail)->send(new PasswordResetMail(
            $this->recipientName,
            $this->resetLink,
            $this->actorName,
            $this->time,
        ));
    }
}
