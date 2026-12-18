<?php

namespace App\Http\Middleware;

use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RoleMiddleware
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        // Role selalu di-resolve dari database, bukan dari payload klien.
        if (! $user) {
            return ApiResponse::error('UNAUTHENTICATED', 'Sesi Anda telah berakhir. Silakan masuk kembali.', null, 401);
        }

        if (! $user->is_active) {
            return ApiResponse::error('ACCOUNT_INACTIVE', 'Akun Anda sedang tidak aktif. Hubungi Staff Dekanat.', null, 403);
        }

        $role = $user->role?->value;
        if (! in_array($role, $roles, true)) {
            return ApiResponse::error('FORBIDDEN', 'Anda tidak memiliki hak akses untuk aksi ini.', null, 403);
        }

        return $next($request);
    }
}
