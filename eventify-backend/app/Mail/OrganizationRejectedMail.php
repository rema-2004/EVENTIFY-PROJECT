<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class OrganizationRejectedMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public string $organizationName,
        public string $reason,
        public bool $canReapply,
    ) {
    }

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Your Eventify organization request was not approved');
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.organization-rejected',
            with: [
                'organizationName' => $this->organizationName,
                'reason' => $this->reason,
                'canReapply' => $this->canReapply,
            ],
        );
    }
}