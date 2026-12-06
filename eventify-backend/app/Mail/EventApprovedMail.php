<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class EventApprovedMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public string $organizationName,
        public string $eventTitle,
    ) {
    }

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Your Eventify event has been approved');
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.event-approved',
            with: [
                'organizationName' => $this->organizationName,
                'eventTitle' => $this->eventTitle,
            ],
        );
    }
}