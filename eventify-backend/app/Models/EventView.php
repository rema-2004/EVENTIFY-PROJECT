<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;

class EventView extends Model
{
    protected $fillable = ['event_id', 'user_id', 'viewed_on'];

    /**
     * Count one view for every open of the event by a signed-in student
     * (repeat opens count). Guests, admins and organizations (including the
     * owner) are not counted. Tracking must never break the page.
     */
    public static function record(Event $event, Request $request): void
    {
        try {
            $user = $request->user('sanctum');

            if (! $user instanceof User || $user->role === 'admin') {
                return;
            }

            static::create([
                'event_id' => $event->getKey(),
                'user_id' => $user->getKey(),
                'viewed_on' => now('Asia/Amman')->toDateString(),
            ]);
        } catch (\Throwable $e) {
            report($e);
        }
    }
}