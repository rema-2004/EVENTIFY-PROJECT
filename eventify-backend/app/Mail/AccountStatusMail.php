<?php

namespace App\Mail;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/**
 * Tells a student that an admin suspended, banned or reactivated their
 * account. One template: the wording follows the new status, and the
 * reason is shown for a suspension or a ban.
 */
class AccountStatusMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public string $studentName,
        public string $status,
        public ?string $reason = null,
    ) {
    }

    public function envelope(): Envelope
    {
        $subject = match ($this->status) {
            User::STATUS_SUSPENDED => 'Your Eventify account has been suspended',
            User::STATUS_BANNED => 'Your Eventify account has been banned',
            default => 'Your Eventify account is active again',
        };

        return new Envelope(subject: $subject);
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.account-status',
            with: [
                'studentName' => $this->studentName,
                'status' => $this->status,
                'reason' => $this->reason,
            ],
        );
    }
}