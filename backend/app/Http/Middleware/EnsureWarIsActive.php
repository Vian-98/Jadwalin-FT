<?php

namespace App\Http\Middleware;

use App\Enums\StatusPeriodeWar;
use App\Models\PeriodeWar;
use App\Exceptions\WarInactiveException;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureWarIsActive
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        // Dekanat dapat bypass rentang waktu war untuk kebutuhan override.
        if ($user?->isDekanat()) {
            return $next($request);
        }

        $active = PeriodeWar::where('status', StatusPeriodeWar::Aktif->value)->latest('id')->first();
        if (! $active || ! $active->isDalamRentangWar()) {
            throw new WarInactiveException();
        }

        return $next($request);
    }
}
