<?php

namespace App\Support;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class AccountDeletion
{
    /** Days between the request and the permanent removal. */
    public const GRACE_DAYS = 14;

    /**
     * Permanently removes the personal data of an account whose grace
     * period is over, then soft-deletes the row. The row stays so event
     * and team history keep working, but nothing in it identifies the
     * person any more and the email can be registered again.
     */
    public static function purge(User $user): void
    {
        foreach (['avatar', 'cover_image', 'cv_path'] as $column) {
            if ($user->{$column}) {
                foreach (['public', 'local'] as $disk) {
                    try {
                        Storage::disk($disk)->delete($user->{$column});
                    } catch (\Throwable) {
                        // A missing file must not stop the deletion.
                    }
                }
            }
        }

        // The row stays (soft delete), so its courses would stay too: remove
        // them with their certificate files, which are personal documents.
        $user->courses()->get()->each->delete();

        $user->forceFill([
            'name' => 'Deleted user',
            'email' => 'deleted-' . $user->id . '-' . Str::lower(Str::random(6)) . '@deleted.invalid',
            'phone' => null,
            'headline' => null,
            'location' => null,
            'major' => null,
            'city' => null,
            'about' => null,
            'interests' => null,
            'experience' => null,
            'avatar' => null,
            'cover_image' => null,
            'cv_path' => null,
            'cv_original_name' => null,
            'google_id' => null,
            'pending_email' => null,
            'email_change_token' => null,
            'email_change_expires_at' => null,
            'password' => Str::random(60),
            'deletion_scheduled_at' => null,
        ])->save();

        $user->tokens()->delete();
        $user->skills()->detach();

        DatabaseNotification::where('notifiable_type', $user->getMorphClass())
            ->where('notifiable_id', $user->getKey())
            ->delete();

        $user->delete();

        AuditLog::record(
            type: AuditLog::TYPE_DELETE,
            action: 'Permanently Deleted Account',
            location: AuditLog::LOCATION_USERS,
            actor: null,
            target: $user,
            sensitive: true,
            details: 'The 14-day period passed and the personal data of the account was removed.',
        );
    }
}