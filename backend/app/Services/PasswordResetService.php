<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Jobs\SendPasswordResetEmail;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class PasswordResetService
{
    public function __construct(
        private readonly ActivityLogService $activityLog,
        private readonly AuthTokenService $authTokens,
    ) {
    }

    public function sendResetLink(User $target, ?User $actor = null): void
    {
        $rawToken = Str::random(64);

        DB::table('password_reset_tokens')->updateOrInsert(
            ['email' => $target->email],
            [
                'token' => hash('sha256', $rawToken),
                'created_at' => now(),
            ],
        );

        $link = rtrim((string) config('jadwalin.frontend_url'), '/')
            .'/reset-password?token='.urlencode($rawToken)
            .'&email='.urlencode($target->email);

        $actorName = $actor?->name ?? 'Staff Dekanat';
        $waktu = now()->timezone('Asia/Jakarta')->format('d-m-Y H:i').' WIB';

        $this->activityLog->log('password_reset_triggered', 'users', $target->id, [
            'performed_by_user_id' => $actor?->id,
            'performed_by_name' => $actorName,
            'target_user_id' => $target->id,
            'target_email' => $target->email,
            'waktu' => $waktu,
        ], $actor);

        // Bila queue tidak tersedia (misal testing sync), kirim langsung lewat Mail.
        SendPasswordResetEmail::dispatch($target->name, $target->email, $link, $actorName, $waktu);
    }

    public function resetPassword(string $email, string $token, string $password): void
    {
        $record = DB::table('password_reset_tokens')->where('email', $email)->first();

        if (! $record
            || $record->created_at === null
            || now()->greaterThan(now()->parse($record->created_at)->addHour())
            || ! hash_equals((string) $record->token, hash('sha256', $token))) {
            throw new ApiException(
                'INVALID_RESET_TOKEN',
                'Link reset password tidak valid atau sudah kedaluwarsa. Minta Dekanat mengirim ulang link.',
                null,
                422,
            );
        }

        $user = User::where('email', $email)->where('is_active', true)->first();
        if (! $user) {
            throw new ApiException('ACCOUNT_NOT_FOUND', 'Akun dengan email tersebut tidak ditemukan atau tidak aktif.', null, 422);
        }

        DB::transaction(function () use ($user, $email, $password) {
            $user->forceFill([
                'password' => Hash::make($password),
                'must_change_password' => false,
            ])->save();

            DB::table('password_reset_tokens')->where('email', $email)->delete();
            $this->authTokens->revokeAllForUser($user);
            $this->activityLog->log('password_reset_completed', 'users', $user->id, [
                'email' => $email,
            ], $user);
        });
    }
}
