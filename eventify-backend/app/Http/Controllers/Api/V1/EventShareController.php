<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\EventShare;
use App\Models\User;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class EventShareController extends Controller
{
    use ApiResponse;

    /**
     * Record one click on the share button. Open to guests too.
     */
    public function store(Request $request, Event $event): JsonResponse
    {
        if ($event->status !== Event::STATUS_PUBLISHED) {
            return $this->error('Event not found.', 404);
        }

        $user = $request->user('sanctum');

        EventShare::create([
            'event_id' => $event->getKey(),
            'user_id' => $user instanceof User ? $user->getKey() : null,
        ]);

        return $this->success(
            ['shares_count' => EventShare::where('event_id', $event->getKey())->count()],
            'Share recorded.',
            201
        );
    }
}