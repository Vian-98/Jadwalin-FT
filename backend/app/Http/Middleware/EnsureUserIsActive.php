<?php

namespace App\Http\Middleware;

use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureUserIsActive
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if ($user && ! $user->is_active) {
            return ApiResponse::error('ACCOUNT_INACTIVE', 'Akun Anda sedang tidak aktif. Hubungi Staff Dekanat.', null, 403);
        }

        return $next($request);
    }
}
