<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\RefreshToken;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Cookie;

class AuthTokenService
{
    public const REFRESH_COOKIE = 'refresh_token';

    public function __construct(private readonly ActivityLogService $activityLog)
    {
    }

    public function login(User $user, Request $request): array
    {
        [$accessToken, $expiresAt] = $this->issueAccessToken($user);
        $refreshRaw = $this->issueRefreshToken($user, $request);

        $this->activityLog->log('auth.login', 'users', $user->id, [
            'email' => $user->email,
            'role' => $user->role->value,
        ], $user);

        return [
            'user' => $user->load('prodi.jurusan'),
            'access_token' => $accessToken,
            'token_type' => 'Bearer',
            'expires_in' => now()->diffInSeconds($expiresAt),
            'expires_at' => $expiresAt->toIso8601String(),
            'refresh_token' => $refreshRaw,
        ];
    }

    public function refresh(Request $request): array
    {
        $raw = $request->cookie(self::REFRESH_COOKIE);
        if (! is_string($raw) || $raw === '') {
            throw new ApiException('INVALID_REFRESH_TOKEN', 'Sesi Anda telah berakhir. Silakan masuk kembali.', null, 401);
        }

        $hash = hash('sha256', $raw);
        $token = RefreshToken::where('token_hash', $hash)->first();

        if (! $token || $token->revoked_at !== null || $token->expires_at->isPast()) {
            throw new ApiException('INVALID_REFRESH_TOKEN', 'Sesi Anda telah berakhir. Silakan masuk kembali.', null, 401);
        }

        $user = $token->user;
        if (! $user || ! $user->is_active) {
            throw new ApiException('ACCOUNT_INACTIVE', 'Akun Anda tidak aktif. Hubungi Dekanat.', null, 403);
        }

        // Refresh token rotation: token lama langsung dicabut.
        $token->update(['revoked_at' => now()]);

        [$accessToken, $expiresAt] = $this->issueAccessToken($user);
        $refreshRaw = $this->issueRefreshToken($user, $request);

        return [
            'user' => $user->load('prodi.jurusan'),
            'access_token' => $accessToken,
            'token_type' => 'Bearer',
            'expires_in' => now()->diffInSeconds($expiresAt),
            'expires_at' => $expiresAt->toIso8601String(),
            'refresh_token' => $refreshRaw,
        ];
    }

    public function logout(?User $user, Request $request): void
    {
        if ($user) {
            $user->currentAccessToken()?->delete();
        }

        $raw = $request->cookie(self::REFRESH_COOKIE);
        if (is_string($raw) && $raw !== '') {
            RefreshToken::where('token_hash', hash('sha256', $raw))
                ->whereNull('revoked_at')
                ->update(['revoked_at' => now()]);
        }

        if ($user) {
            $this->activityLog->log('auth.logout', 'users', $user->id, [], $user);
        }
    }

    public function revokeAllForUser(User $user): void
    {
        RefreshToken::where('user_id', $user->id)->whereNull('revoked_at')->update(['revoked_at' => now()]);
        $user->tokens()->delete();
    }

    public function refreshCookie(string $raw): Cookie
    {
        $days = (int) config('jadwalin.refresh_token_ttl_days', 7);
        $secure = app()->environment('production') && str_starts_with((string) config('app.url'), 'https://');

        return cookie(
            self::REFRESH_COOKIE,
            $raw,
            $days * 24 * 60,
            '/',
            null,
            $secure,
            true,
            false,
            'strict',
        );
    }

    public function forgetRefreshCookie(): Cookie
    {
        return cookie(self::REFRESH_COOKIE, '', -1, '/', null, false, true, false, 'strict');
    }

    private function issueAccessToken(User $user): array
    {
        $ttl = (int) config('jadwalin.access_token_ttl_minutes', 15);
        $expiresAt = now()->addMinutes($ttl);
        $newToken = $user->createToken('access-token', ['*'], $expiresAt);

        return [$newToken->plainTextToken, $expiresAt];
    }

    private function issueRefreshToken(User $user, Request $request): string
    {
        $raw = Str::random(64);
        $days = (int) config('jadwalin.refresh_token_ttl_days', 7);

        RefreshToken::create([
            'user_id' => $user->id,
            'token_hash' => hash('sha256', $raw),
            'expires_at' => now()->addDays($days),
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'created_at' => now(),
        ]);

        return $raw;
    }
}
