<?php

namespace Tests\Feature;

use App\Jobs\SendPasswordResetEmail;
use App\Jobs\SendTemporaryPasswordEmail;
use App\Models\Prodi;
use App\Models\User;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Tests\ApiTestCase;

class AuthTest extends ApiTestCase
{
    public function test_login_berhasil_mengembalikan_access_token_dan_set_refresh_cookie(): void
    {
        $response = $this->postJson('/api/v1/auth/login', [
            'email' => config('jadwalin.dekanat.email'),
            'password' => config('jadwalin.dekanat.password'),
        ]);

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.token_type', 'Bearer')
            ->assertJsonPath('data.user.role', 'staff_dekanat')
            ->assertJsonMissingPath('data.user.password')
            ->assertJsonMissingPath('data.refresh_token');

        $this->assertNotEmpty($response->json('data.access_token'));
        $cookie = collect($response->headers->getCookies())->first(fn ($c) => $c->getName() === 'refresh_token');
        $this->assertNotNull($cookie);
        $this->assertTrue($cookie->isHttpOnly());
        $this->assertSame('strict', $cookie->getSameSite());
    }

    public function test_login_gagal_kredensial_salah_dan_akun_nonaktif(): void
    {
        $this->postJson('/api/v1/auth/login', [
            'email' => config('jadwalin.dekanat.email'),
            'password' => 'salah-password',
        ])->assertStatus(401)->assertJsonPath('error.code', 'INVALID_CREDENTIALS');

        $user = $this->makeStaffProdi('TE-S1', 'nonaktif@ft.unila.ac.id');
        $user->update(['is_active' => false]);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'nonaktif@ft.unila.ac.id',
            'password' => 'Password123!',
        ])->assertStatus(403)->assertJsonPath('error.code', 'ACCOUNT_INACTIVE');
    }

    public function test_login_terkunci_setelah_lima_kali_gagal(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/login', [
                'email' => 'tidakada@ft.unila.ac.id',
                'password' => 'salah',
            ])->assertStatus(401);
        }

        $response = $this->postJson('/api/v1/auth/login', [
            'email' => 'tidakada@ft.unila.ac.id',
            'password' => 'salah',
        ]);

        $response->assertStatus(429)->assertJsonPath('error.code', 'TOO_MANY_ATTEMPTS');
    }

    public function test_me_dan_logout_mencabut_token(): void
    {
        $headers = $this->authHeaders($this->dekanat());

        $this->withHeaders($headers)->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.role', 'staff_dekanat');

        $this->withHeaders($headers)->postJson('/api/v1/auth/logout')->assertOk();

        $this->withHeaders($headers)->getJson('/api/v1/auth/me')
            ->assertStatus(401)
            ->assertJsonPath('error.code', 'UNAUTHENTICATED');
    }

    public function test_refresh_merotasi_token_dan_menolak_token_lama(): void
    {
        $login = $this->postJson('/api/v1/auth/login', [
            'email' => config('jadwalin.dekanat.email'),
            'password' => config('jadwalin.dekanat.password'),
        ])->assertOk();

        $cookie = collect($login->headers->getCookies())->first(fn ($c) => $c->getName() === 'refresh_token');
        $raw = $cookie->getValue();

        $refresh = $this->withCredentials()->withUnencryptedCookie('refresh_token', $raw)
            ->postJson('/api/v1/auth/refresh')
            ->assertOk()
            ->assertJsonPath('data.user.role', 'staff_dekanat');

        $newCookie = collect($refresh->headers->getCookies())->first(fn ($c) => $c->getName() === 'refresh_token');
        $this->assertNotSame($raw, $newCookie->getValue());

        // Token lama sudah dicabut.
        $this->withCredentials()->withUnencryptedCookie('refresh_token', $raw)
            ->postJson('/api/v1/auth/refresh')
            ->assertStatus(401)
            ->assertJsonPath('error.code', 'INVALID_REFRESH_TOKEN');
    }

    public function test_change_password_wajib_password_saat_ini_benar(): void
    {
        $user = $this->makeStaffProdi('TE-S1', 'ganti@ft.unila.ac.id', 'Password123!');
        $headers = $this->authHeaders($user);

        $this->withHeaders($headers)->postJson('/api/v1/auth/change-password', [
            'current_password' => 'salah',
            'password' => 'PasswordBaru123!',
            'password_confirmation' => 'PasswordBaru123!',
        ])->assertStatus(422)->assertJsonPath('error.code', 'INVALID_CURRENT_PASSWORD');

        $this->withHeaders($headers)->postJson('/api/v1/auth/change-password', [
            'current_password' => 'Password123!',
            'password' => 'PasswordBaru123!',
            'password_confirmation' => 'PasswordBaru123!',
        ])->assertOk();

        $user->refresh();
        $this->assertTrue(Hash::check('PasswordBaru123!', $user->password));
        $this->assertFalse($user->must_change_password);
    }

    public function test_dekanat_reset_password_mengirim_email_dan_token_one_time(): void
    {
        $this->fakeQueue();
        $dekanatHeaders = $this->authHeaders($this->dekanat());
        $target = $this->makeStaffProdi('TE-S1', 'target@ft.unila.ac.id');

        $response = $this->withHeaders($dekanatHeaders)
            ->postJson("/api/v1/users/{$target->id}/reset-password")
            ->assertOk();

        $this->assertStringNotContainsString('token', strtolower(json_encode($response->json('data') ?? [])));
        $log = \App\Models\ActivityLog::where('action', 'password_reset_triggered')->firstOrFail();
        $this->assertSame($this->dekanat()->id, $log->user_id);
        $this->assertSame($target->id, $log->metadata['target_user_id']);
        $this->assertSame($target->email, $log->metadata['target_email']);

        Bus::assertDispatched(SendPasswordResetEmail::class, function (SendPasswordResetEmail $job) use ($target) {
            return $job->recipientEmail === $target->email
                && str_contains($job->resetLink, '/reset-password?token=');
        });

        // Ambil link dari job yang di-dispatch.
        $link = null;
        Bus::dispatched(SendPasswordResetEmail::class)->each(function ($job) use (&$link) {
            $link = $job->resetLink;
        });
        parse_str(parse_url($link, PHP_URL_QUERY), $query);
        $token = $query['token'];

        // Token tersimpan sebagai hash, bukan plaintext.
        $record = DB::table('password_reset_tokens')->where('email', $target->email)->first();
        $this->assertSame(hash('sha256', $token), $record->token);

        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $target->email,
            'token' => $token,
            'password' => 'PasswordBaru456!',
            'password_confirmation' => 'PasswordBaru456!',
        ])->assertOk();

        $this->assertTrue(Hash::check('PasswordBaru456!', $target->fresh()->password));

        // Token tidak dapat dipakai dua kali.
        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $target->email,
            'token' => $token,
            'password' => 'PasswordLain789!',
            'password_confirmation' => 'PasswordLain789!',
        ])->assertStatus(422)->assertJsonPath('error.code', 'INVALID_RESET_TOKEN');
    }

    public function test_token_reset_kedaluwarsa_setelah_satu_jam(): void
    {
        $target = $this->makeStaffProdi('TE-S1', 'expired@ft.unila.ac.id');
        $token = 'token-uji-kedaluwarsa';

        DB::table('password_reset_tokens')->insert([
            'email' => $target->email,
            'token' => hash('sha256', $token),
            'created_at' => now()->subMinutes(61),
        ]);

        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $target->email,
            'token' => $token,
            'password' => 'PasswordBaru789!',
            'password_confirmation' => 'PasswordBaru789!',
        ])->assertStatus(422)->assertJsonPath('error.code', 'INVALID_RESET_TOKEN');
    }

    public function test_buat_user_staff_prodi_mengirim_password_sementara_tanpa_mengembalikannya(): void
    {
        $this->fakeQueue();
        $headers = $this->authHeaders($this->dekanat());
        $prodi = Prodi::where('kode', 'TS-S1')->firstOrFail();

        $response = $this->withHeaders($headers)->postJson('/api/v1/users', [
            'name' => 'Staff Teknik Sipil',
            'email' => 'staff.ts@ft.unila.ac.id',
            'prodi_id' => $prodi->id,
        ])->assertStatus(201)
            ->assertJsonPath('data.role', 'staff_prodi')
            ->assertJsonPath('data.must_change_password', true)
            ->assertJsonMissingPath('data.password');

        $this->assertArrayNotHasKey('password', $response->json('data'));
        $this->assertArrayNotHasKey('temporary_password', $response->json('data'));

        Bus::assertDispatched(SendTemporaryPasswordEmail::class, function (SendTemporaryPasswordEmail $job) {
            return $job->recipientEmail === 'staff.ts@ft.unila.ac.id'
                && strlen($job->temporaryPassword) >= 12;
        });

        // Prodi yang sama tidak boleh punya dua akun aktif.
        $this->withHeaders($headers)->postJson('/api/v1/users', [
            'name' => 'Staff Kedua',
            'email' => 'staff2.ts@ft.unila.ac.id',
            'prodi_id' => $prodi->id,
        ])->assertStatus(422)->assertJsonPath('error.code', 'VALIDATION_ERROR');

        // Prodi tidak eligible (PPI) ditolak.
        $ppi = Prodi::where('kode', 'PPI')->firstOrFail();
        $this->withHeaders($headers)->postJson('/api/v1/users', [
            'name' => 'Staff PPI',
            'email' => 'ppi@ft.unila.ac.id',
            'prodi_id' => $ppi->id,
        ])->assertStatus(422);
    }

    public function test_password_sementara_dari_email_dapat_digunakan_login(): void
    {
        Mail::fake();
        $headers = $this->authHeaders($this->dekanat());
        $prodi = Prodi::where('kode', 'AR-S1')->firstOrFail();

        $this->withHeaders($headers)->postJson('/api/v1/users', [
            'name' => 'Staff Arsitektur',
            'email' => 'staff.ar@ft.unila.ac.id',
            'prodi_id' => $prodi->id,
        ])->assertStatus(201);

        $captured = null;
        Mail::assertSent(\App\Mail\TemporaryPasswordMail::class, function ($mail) use (&$captured) {
            $captured = $mail;

            return true;
        });

        $this->postJson('/api/v1/auth/login', [
            'email' => 'staff.ar@ft.unila.ac.id',
            'password' => $captured->temporaryPassword,
        ])->assertOk()->assertJsonPath('data.user.must_change_password', true);
    }

    public function test_batas_permintaan_mengembalikan_429(): void
    {
        for ($i = 0; $i < 61; $i++) {
            $response = $this->getJson('/api/v1/public/periode-aktif');
        }

        $response->assertStatus(429)->assertJsonPath('success', false);
    }
}
