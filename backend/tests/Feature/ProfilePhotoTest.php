<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProfilePhotoTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_upload_view_and_delete_profile_photo_with_compression(): void
    {
        Storage::fake('local');

        $user = User::create([
            'name' => 'Staff Elektro',
            'email' => 'elektro.photo@ft.unila.ac.id',
            'password' => 'JadwalinFT2026!',
            'role' => UserRole::StaffDekanat,
            'is_active' => true,
        ]);

        Sanctum::actingAs($user);

        // Gambar resolusi besar 1400x1000 harus terkompresi otomatis <= 150 KB
        $file = UploadedFile::fake()->image('avatar-large.png', 1400, 1000);

        $upload = $this->post('/api/v1/profile/photo', [
            'photo' => $file,
        ], ['Accept' => 'application/json']);

        $upload->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.user.has_profile_photo', true);

        $photoUrl = $upload->json('data.profile_photo_url');
        $byteSize = (int) $upload->json('data.byte_size');
        $this->assertNotEmpty($photoUrl);
        $this->assertGreaterThan(0, $byteSize);
        $this->assertLessThanOrEqual(153600, $byteSize);

        // Akses endpoint gambar publik
        $view = $this->get($photoUrl);
        $view->assertOk();
        $this->assertStringStartsWith('image/', (string) $view->headers->get('Content-Type'));

        // Hapus foto
        $delete = $this->deleteJson('/api/v1/profile/photo');
        $delete->assertOk()
            ->assertJsonPath('data.user.has_profile_photo', false)
            ->assertJsonPath('data.profile_photo_url', null);

        $this->get("/api/v1/profile/photo/{$user->id}")->assertNotFound();
    }

    public function test_tiny_image_under_100px_is_rejected(): void
    {
        Storage::fake('local');

        $user = User::create([
            'name' => 'Staff Kecil',
            'email' => 'kecil.photo@ft.unila.ac.id',
            'password' => 'JadwalinFT2026!',
            'role' => UserRole::StaffDekanat,
            'is_active' => true,
        ]);

        Sanctum::actingAs($user);

        $tiny = UploadedFile::fake()->image('tiny.png', 50, 50);

        $this->post('/api/v1/profile/photo', [
            'photo' => $tiny,
        ], ['Accept' => 'application/json'])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'IMAGE_TOO_SMALL');
    }

    public function test_non_image_file_is_rejected(): void
    {
        Storage::fake('local');

        $user = User::create([
            'name' => 'Staff Uji',
            'email' => 'uji.photo@ft.unila.ac.id',
            'password' => 'JadwalinFT2026!',
            'role' => UserRole::StaffDekanat,
            'is_active' => true,
        ]);

        Sanctum::actingAs($user);

        $badFile = UploadedFile::fake()->create('dokumen.pdf', 100, 'application/pdf');

        $this->post('/api/v1/profile/photo', [
            'photo' => $badFile,
        ], ['Accept' => 'application/json'])
            ->assertStatus(422);
    }
}
