<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\User;
use Illuminate\Support\Facades\Auth;

class ActivityLogService
{
    public function log(string $action, string $entityType, ?int $entityId = null, array $metadata = [], ?User $user = null): ActivityLog
    {
        $user ??= Auth::user();
        $request = request();

        return ActivityLog::create([
            'user_id' => $user?->id,
            'role' => $user?->role?->value,
            'action' => $action,
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'metadata' => $metadata ?: null,
            'ip_address' => $request?->ip(),
            'user_agent' => $request?->userAgent(),
            'created_at' => now(),
        ]);
    }
}
