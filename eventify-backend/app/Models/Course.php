<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

class Course extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'title',
        'provider',
        'completed_at',
    ];

    /** The stored path of the private certificate never leaves the server. */
    protected $hidden = [
        'certificate_path',
    ];

    /** Where certificates are kept (the private disk, not the public one). */
    public const CERTIFICATE_DISK = 'local';
    public const CERTIFICATE_FOLDER = 'certificates';
    public const CERTIFICATE_MAX_KB = 2048;

    protected function casts(): array
    {
        return [
            'completed_at' => 'date',
        ];
    }

    protected static function booted(): void
    {
        // A deleted course takes its certificate file with it.
        static::deleting(function (self $course) {
            $course->deleteCertificateFile();
        });
    }

    // ── Relationships ──────────────────────────────────────────

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    // ── Helpers ────────────────────────────────────────────────

    public function isCompleted(): bool
    {
        return $this->completed_at !== null;
    }

    public function hasCertificate(): bool
    {
        return filled($this->certificate_path);
    }

    /** "pdf" or "image" — what the page needs to choose how to show it. */
    public function certificateType(): ?string
    {
        if (! $this->hasCertificate()) {
            return null;
        }

        return str_starts_with((string) $this->certificate_mime, 'image/') ? 'image' : 'pdf';
    }

    /** Removes the file from the disk only (the columns are left alone). */
    public function deleteCertificateFile(): void
    {
        if (! $this->hasCertificate()) {
            return;
        }

        try {
            Storage::disk(self::CERTIFICATE_DISK)->delete($this->certificate_path);
        } catch (\Throwable) {
            // A missing file must not stop the deletion.
        }
    }
}