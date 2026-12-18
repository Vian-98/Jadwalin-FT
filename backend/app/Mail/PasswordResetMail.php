<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class PasswordResetMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly string $recipientName,
        public readonly string $resetLink,
        public readonly string $actorName,
        public readonly string $time,
    ) {
    }

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Permintaan Reset Password Akun Jadwalin FT');
    }

    public function content(): Content
    {
        return new Content(view: 'emails.password-reset');
    }
}
