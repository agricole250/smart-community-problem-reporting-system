<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\NotificationResource;
use App\Http\Responses\ApiResponse;
use App\Models\UserNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $notifications = UserNotification::query()
            ->where('user_id', $request->user()->id)
            ->with('report')
            ->latest()
            ->paginate(min(max($request->integer('per_page', 20), 1), 100))
            ->through(fn (UserNotification $notification) => NotificationResource::make($notification)->resolve());

        return $this->paginatedResponse($notifications, 'Notifications retrieved successfully.');
    }

    public function markRead(Request $request, int $notification): JsonResponse
    {
        $record = UserNotification::query()
            ->where('user_id', $request->user()->id)
            ->findOrFail($notification);

        $record->update(['read_at' => $record->read_at ?? now()]);

        return $this->successResponse(
            NotificationResource::make($record->fresh())->resolve(),
            'Notification marked as read.'
        );
    }

    public function markAllRead(Request $request): JsonResponse
    {
        $updated = UserNotification::query()
            ->where('user_id', $request->user()->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return $this->successResponse(['updated' => $updated], 'All notifications marked as read.');
    }
}
