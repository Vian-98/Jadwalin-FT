<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\ActivityLogService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

class ProfileController extends Controller
{
    private const MAX_FINAL_BYTES = 153600; // 150 KB (setara standar efisiensi SIM-CoAss)

    private const MIN_DIMENSION = 100;

    public function __construct(
        private readonly ActivityLogService $activityLog,
    ) {
    }

    public function showPhoto(int $userId): Response
    {
        $user = User::find($userId);

        if (! $user || ! $user->profile_photo_path || ! Storage::disk('local')->exists($user->profile_photo_path)) {
            abort(404);
        }

        $bytes = Storage::disk('local')->get($user->profile_photo_path);
        $mime = Storage::disk('local')->mimeType($user->profile_photo_path) ?: 'image/jpeg';

        return response($bytes, 200, [
            'Content-Type' => $mime,
            'Cache-Control' => 'public, max-age=31536000, immutable',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function uploadPhoto(Request $request): JsonResponse
    {
        $request->validate([
            'photo' => ['required', 'file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:10240'],
        ], [
            'photo.required' => 'Pilih file foto terlebih dahulu.',
            'photo.image' => 'Berkas harus berupa gambar yang valid.',
            'photo.mimes' => 'Format foto harus JPG, PNG, atau WEBP.',
            'photo.max' => 'Ukuran foto awal maksimal 10 MB.',
        ]);

        $user = $request->user();
        $file = $request->file('photo');
        $rawBytes = @file_get_contents($file->getRealPath());

        if ($rawBytes === false) {
            return ApiResponse::error('UPLOAD_READ_FAILED', 'Gagal membaca berkas foto yang diunggah.', null, 422);
        }

        $info = @getimagesizefromstring($rawBytes);
        if (! $info || $info[0] < self::MIN_DIMENSION || $info[1] < self::MIN_DIMENSION) {
            return ApiResponse::error(
                'IMAGE_TOO_SMALL',
                'Resolusi foto terlalu kecil. Gunakan foto minimal 100×100 piksel agar tidak buram.',
                null,
                422,
            );
        }

        $compressed = $this->compressAvatarAdaptive($rawBytes);

        if ($compressed === null) {
            // Fallback bila GD tidak tersedia di environment uji tertentu
            if (strlen($rawBytes) > self::MAX_FINAL_BYTES) {
                return ApiResponse::error(
                    'IMAGE_TOO_LARGE',
                    'Ukuran foto melebihi batas 150 KB. Silakan pilih foto yang lebih ringkas.',
                    null,
                    422,
                );
            }
            $ext = strtolower($file->extension() ?: 'jpg');
            $compressed = [
                'bytes' => $rawBytes,
                'ext' => $ext,
                'mime' => $file->getMimeType() ?: 'image/jpeg',
            ];
        }

        if (strlen($compressed['bytes']) > self::MAX_FINAL_BYTES) {
            return ApiResponse::error(
                'IMAGE_COMPRESSION_LIMIT',
                'Ukuran foto masih melebihi batas 150 KB setelah optimasi. Gunakan foto dengan detail lebih wajar.',
                null,
                422,
            );
        }

        $newPath = "profile-photos/user-{$user->id}.{$compressed['ext']}";
        Storage::disk('local')->put($newPath, $compressed['bytes']);

        if ($user->profile_photo_path && $user->profile_photo_path !== $newPath) {
            Storage::disk('local')->delete($user->profile_photo_path);
        }

        $user->forceFill([
            'profile_photo_path' => $newPath,
            'profile_photo_updated_at' => now(),
        ])->save();

        $byteSize = strlen($compressed['bytes']);

        $this->activityLog->log('profile.photo_updated', 'users', $user->id, [
            'path' => $newPath,
            'byte_size' => $byteSize,
            'mime' => $compressed['mime'],
        ], $user);

        $fresh = $user->fresh()->load('prodi.jurusan');

        return ApiResponse::success([
            'user' => new UserResource($fresh),
            'profile_photo_url' => $fresh->profilePhotoUrl(),
            'byte_size' => $byteSize,
            'size_kb' => round($byteSize / 1024, 1),
            'content_type' => $compressed['mime'],
        ], 'Foto profil berhasil dioptimasi dan diperbarui.');
    }

    public function deletePhoto(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->profile_photo_path) {
            Storage::disk('local')->delete($user->profile_photo_path);
        }

        $user->forceFill([
            'profile_photo_path' => null,
            'profile_photo_updated_at' => null,
        ])->save();

        $this->activityLog->log('profile.photo_deleted', 'users', $user->id, [], $user);

        $fresh = $user->fresh()->load('prodi.jurusan');

        return ApiResponse::success([
            'user' => new UserResource($fresh),
            'profile_photo_url' => null,
        ], 'Foto profil berhasil dihapus.');
    }

    /**
     * Center-crop persegi + kompresi adaptif bertahap (WebP bila tersedia, atau JPEG)
     * agar ukuran akhir selalu efisien (<= 150 KB) dan bersih dari metadata EXIF.
     *
     * @return array{bytes: string, ext: string, mime: string}|null
     */
    private function compressAvatarAdaptive(string $rawBytes): ?array
    {
        if (! function_exists('imagecreatefromstring')) {
            return null;
        }

        $src = @imagecreatefromstring($rawBytes);
        if (! $src) {
            return null;
        }

        $srcW = imagesx($src);
        $srcH = imagesy($src);
        $side = min($srcW, $srcH);
        $srcX = (int) floor(($srcW - $side) / 2);
        $srcY = (int) floor(($srcH - $side) / 2);

        $useWebp = function_exists('imagewebp');
        $sizes = [min($side, 512), min($side, 384), min($side, 256)];
        $qualities = [84, 74, 64, 54, 44];

        $best = null;

        foreach (array_unique($sizes) as $targetSize) {
            $dst = imagecreatetruecolor($targetSize, $targetSize);
            $white = imagecolorallocate($dst, 255, 255, 255);
            imagefill($dst, 0, 0, $white);
            imagecopyresampled($dst, $src, 0, 0, $srcX, $srcY, $targetSize, $targetSize, $side, $side);

            foreach ($qualities as $quality) {
                ob_start();
                if ($useWebp) {
                    imagewebp($dst, null, $quality);
                } else {
                    imagejpeg($dst, null, $quality);
                }
                $bytes = ob_get_clean();

                if (is_string($bytes) && strlen($bytes) > 0) {
                    $best = [
                        'bytes' => $bytes,
                        'ext' => $useWebp ? 'webp' : 'jpg',
                        'mime' => $useWebp ? 'image/webp' : 'image/jpeg',
                    ];
                    if (strlen($bytes) <= self::MAX_FINAL_BYTES) {
                        imagedestroy($dst);
                        imagedestroy($src);

                        return $best;
                    }
                }
            }

            imagedestroy($dst);
        }

        imagedestroy($src);

        return $best;
    }
}
