<?php

namespace App\Mail;

use App\Models\Organization;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/**
 * Tells an organization that an admin suspended or reactivated its
 * account. One template: the wording follows the new status, and the
 * reason is shown for a suspension.
 */
class OrganizationStatusMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public string $organizationName,
        public string $status,
        public ?string $reason = null,
    ) {
    }

    public function envelope(): Envelope
    {
        $subject = match ($this->status) {
            Organization::STATUS_SUSPENDED => 'Your Eventify organization has been suspended',
            default => 'Your Eventify organization is active again',
        };

        return new Envelope(subject: $subject);
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.organization-status',
            with: [
                'organizationName' => $this->organizationName,
                'status' => $this->status,
                'reason' => $this->reason,
            ],
        );
    }
}