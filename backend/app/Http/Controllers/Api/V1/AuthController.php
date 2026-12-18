<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\ChangePasswordRequest;
use App\Http\Requests\LoginRequest;
use App\Http\Requests\ResetPasswordRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\ActivityLogService;
use App\Services\AuthTokenService;
use App\Services\PasswordResetService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;

class AuthController extends Controller
{
    private const MAX_ATTEMPTS = 5;

    private const LOCKOUT_SECONDS = 900;

    public function __construct(
        private readonly AuthTokenService $authTokens,
        private readonly PasswordResetService $passwordReset,
        private readonly ActivityLogService $activityLog,
    ) {
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $email = strtolower(trim((string) $request->input('email')));
        $password = (string) $request->input('password');
        $ipKey = 'login:ip:'.$request->ip();
        $emailKey = 'login:email:'.$email;

        foreach ([$ipKey, $emailKey] as $key) {
            if (RateLimiter::tooManyAttempts($key, self::MAX_ATTEMPTS)) {
                $seconds = RateLimiter::availableIn($key);

                return ApiResponse::error(
                    'TOO_MANY_ATTEMPTS',
                    'Terlalu banyak percobaan masuk. Silakan coba lagi dalam '.ceil($seconds / 60).' menit.',
                    ['retry_after' => $seconds],
                    429,
                );
            }
        }

        $user = User::where('email', $email)->first();

        if (! $user || ! Hash::check($password, $user->password)) {
            RateLimiter::hit($ipKey, self::LOCKOUT_SECONDS);
            RateLimiter::hit($emailKey, self::LOCKOUT_SECONDS);

            $this->activityLog->log('auth.login_failed', 'users', $user?->id, ['email' => $email], $user);

            return ApiResponse::error('INVALID_CREDENTIALS', 'Email atau password salah.', null, 401);
        }

        if (! $user->is_active) {
            return ApiResponse::error('ACCOUNT_INACTIVE', 'Akun Anda sedang tidak aktif. Hubungi Staff Dekanat.', null, 403);
        }

        RateLimiter::clear($ipKey);
        RateLimiter::clear($emailKey);

        $result = $this->authTokens->login($user, $request);
        $refreshRaw = $result['refresh_token'];
        unset($result['refresh_token']);

        $result['user'] = new UserResource($user->load('prodi.jurusan'));

        return ApiResponse::success($result, 'Login berhasil.')->withCookie($this->authTokens->refreshCookie($refreshRaw));
    }

    public function refresh(Request $request): JsonResponse
    {
        $result = $this->authTokens->refresh($request);
        $refreshRaw = $result['refresh_token'];
        unset($result['refresh_token']);
        $result['user'] = new UserResource($result['user']);

        return ApiResponse::success($result, 'Sesi berhasil diperbarui.')->withCookie($this->authTokens->refreshCookie($refreshRaw));
    }

    public function logout(Request $request): JsonResponse
    {
        $this->authTokens->logout($request->user(), $request);

        return ApiResponse::success(null, 'Anda telah keluar dari sistem.')->withCookie($this->authTokens->forgetRefreshCookie());
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load('prodi.jurusan');

        return ApiResponse::success(new UserResource($user), 'OK');
    }

    public function changePassword(ChangePasswordRequest $request): JsonResponse
    {
        $user = $request->user();

        if (! Hash::check((string) $request->input('current_password'), $user->password)) {
            return ApiResponse::error('INVALID_CURRENT_PASSWORD', 'Password saat ini tidak sesuai.', null, 422);
        }

        $user->forceFill([
            'password' => Hash::make((string) $request->input('password')),
            'must_change_password' => false,
        ])->save();

        $this->activityLog->log('auth.password_changed', 'users', $user->id, [], $user);

        $this->authTokens->revokeAllForUser($user);
        $result = $this->authTokens->login($user->fresh(), $request);
        $refreshRaw = $result['refresh_token'];
        unset($result['refresh_token']);
        $result['user'] = new UserResource($user->fresh()->load('prodi.jurusan'));

        return ApiResponse::success($result, 'Password berhasil diperbarui.')
            ->withCookie($this->authTokens->refreshCookie($refreshRaw));
    }

    public function resetPassword(ResetPasswordRequest $request): JsonResponse
    {
        $this->passwordReset->resetPassword(
            strtolower(trim((string) $request->input('email'))),
            (string) $request->input('token'),
            (string) $request->input('password'),
        );

        return ApiResponse::success(null, 'Password berhasil diperbarui. Silakan masuk dengan password baru Anda.');
    }
}
