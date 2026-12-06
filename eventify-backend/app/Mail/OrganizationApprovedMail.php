<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class OrganizationApprovedMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public string $organizationName)
    {
    }

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Your Eventify organization has been approved');
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.organization-approved',
            with: ['organizationName' => $this->organizationName],
        );
    }
}