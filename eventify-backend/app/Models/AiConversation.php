<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Storage;

class AiConversation extends Model
{
    public const RETENTION_DAYS = 30;

    protected $fillable = [
        'user_id',
        'organization_id',
        'title',
        'pinned',
        'short_term_summary',
        'last_message_at',
    ];

    protected function casts(): array
    {
        return [
            'pinned' => 'boolean',
            'last_message_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function messages(): HasMany
    {
        return $this->hasMany(AiMessage::class, 'conversation_id')->orderBy('id');
    }

    /**
     * Delete conversations that have had no interaction for RETENTION_DAYS days.
     */
    public static function pruneInactive(?string $actorColumn = null, ?int $actorId = null): int
    {
        $cutoff = now()->subDays(self::RETENTION_DAYS);

        $ids = static::query()
            ->when($actorColumn && $actorId, fn ($q) => $q->where($actorColumn, $actorId))
            ->where(function ($q) use ($cutoff) {
                $q->where('last_message_at', '<=', $cutoff)
                    ->orWhere(function ($q2) use ($cutoff) {
                        $q2->whereNull('last_message_at')
                            ->where('updated_at', '<=', $cutoff);
                    });
            })
            ->pluck('id');

        if ($ids->isEmpty()) {
            return 0;
        }

        self::deleteStoredImages($ids->all());
        AiMessage::query()->whereIn('conversation_id', $ids)->delete();

        return static::query()->whereIn('id', $ids)->delete();
    }

    /**
     * Delete disk-backed chat images referenced by the given conversation IDs.
     *
     * @param  array<int, int|string>  $conversationIds
     */
    public static function deleteStoredImages(array $conversationIds): void
    {
        if (empty($conversationIds)) {
            return;
        }

        $paths = AiMessage::query()
            ->whereIn('conversation_id', $conversationIds)
            ->where('image_data', 'like', 'storage:ai-chat/%')
            ->pluck('image_data')
            ->map(fn (string $ref) => substr($ref, strlen('storage:')))
            ->filter()
            ->values()
            ->all();

        if (!empty($paths)) {
            Storage::disk('local')->delete($paths);
        }
    }
}
