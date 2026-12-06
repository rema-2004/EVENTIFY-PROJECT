<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class Organization extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable, SoftDeletes;

    public const STATUS_PENDING = 'pending';
    public const STATUS_APPROVED = 'approved';
    public const STATUS_REJECTED = 'rejected';
    public const STATUS_SUSPENDED = 'suspended';

    // Same six values the frontend settings page offers.
    public const TYPE_UNIVERSITY = 'University';
    public const TYPE_COMPANY = 'Company';
    public const TYPE_NGO = 'NGO';
    public const TYPE_GOVERNMENT = 'Government';
    public const TYPE_STARTUP = 'Startup';
    public const TYPE_OTHER = 'Other';

    /** After this many rejections the email can no longer register. */
    public const MAX_REJECTIONS = 2;

    protected $fillable = [
        'name',
        'slug',
        'email',
        'password',
        'phone',
        'logo',
        'type',
        'description',
        'website',
        'city',
        'country',
        'license_document',
        'status',
        'admin_notes',
        'verified_at',
        'representative_name',
        'representative_title',
        'representative_phone',
        'verification_submitted_at',
        'authority_confirmed_at',
        'accuracy_confirmed_at',
        'rejection_count',
    ];

    protected $hidden = [
        'password',
        'remember_token',
        'email_change_token',
    ];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'verified_at' => 'datetime',
            'verification_submitted_at' => 'datetime',
            'authority_confirmed_at' => 'datetime',
            'accuracy_confirmed_at' => 'datetime',
            'email_change_expires_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        // The notifications table uses a polymorphic relation (no foreign
        // key), so the database cannot cascade-delete its rows. Clean them
        // up on permanent deletion only; a soft-deleted account keeps them.
        static::forceDeleted(function (self $organization) {
            DatabaseNotification::where('notifiable_type', $organization->getMorphClass())
                ->where('notifiable_id', $organization->getKey())
                ->delete();
        });
    }

    /**
     * Every allowed organization type, for validation.
     *
     * @return array<int, string>
     */
    public static function types(): array
    {
        return [
            self::TYPE_UNIVERSITY,
            self::TYPE_COMPANY,
            self::TYPE_NGO,
            self::TYPE_GOVERNMENT,
            self::TYPE_STARTUP,
            self::TYPE_OTHER,
        ];
    }

    public function documents(): HasMany
    {
        return $this->hasMany(OrganizationDocument::class);
    }

    public function events(): HasMany
    {
        return $this->hasMany(Event::class);
    }

    /**
     * The only three states the admin side knows: pending, approved and
     * rejected. An organization is "pending" only once it sent its details
     * AND its document (the verification request) and waits for the admin.
     * One that registered but never sent the request is not pending, not
     * approved and not rejected: it is not counted or listed anywhere.
     * Use this scope for every list and every number about organizations.
     */
    public function scopeRegistrationCompleted(Builder $query): Builder
    {
        return $query->where(function (Builder $q) {
            $q->where('status', '!=', self::STATUS_PENDING)
                ->orWhereNotNull('verification_submitted_at');
        });
    }

    /** Registered (step 1) but never sent the verification request (step 2). */
    public function isUnsubmitted(): bool
    {
        return $this->status === self::STATUS_PENDING && $this->verification_submitted_at === null;
    }

    /** May this rejected organization register again with the same email? */
    public function canReapply(): bool
    {
        return $this->status === self::STATUS_REJECTED && $this->rejection_count < self::MAX_REJECTIONS;
    }

    public function isApproved(): bool
    {
        return $this->status === self::STATUS_APPROVED;
    }
}