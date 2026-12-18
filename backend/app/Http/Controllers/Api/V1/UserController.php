<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreUserRequest;
use App\Http\Requests\UpdateUserRequest;
use App\Http\Resources\UserResource;
use App\Jobs\SendTemporaryPasswordEmail;
use App\Models\Prodi;
use App\Models\User;
use App\Services\ActivityLogService;
use App\Services\PasswordResetService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class UserController extends Controller
{
    public function __construct(
        private readonly ActivityLogService $activityLog,
        private readonly PasswordResetService $passwordReset,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $query = User::with(['prodi.jurusan'])->orderBy('name');

        if ($request->filled('role')) {
            $query->where('role', $request->string('role'));
        }
        if ($request->filled('is_active')) {
            $query->where('is_active', filter_var($request->input('is_active'), FILTER_VALIDATE_BOOLEAN));
        }
        if ($request->filled('search')) {
            $search = strtolower((string) $request->input('search'));
            $query->where(function ($q) use ($search) {
                $q->whereRaw('LOWER(name) LIKE ?', ["%{$search}%"])
                    ->orWhereRaw('LOWER(email) LIKE ?', ["%{$search}%"]);
            });
        }

        $paginator = $query->paginate(min(100, max(1, (int) $request->input('per_page', 15))));

        return ApiResponse::paginatedResources($paginator, UserResource::class, $request);
    }

    public function show(int $id): JsonResponse
    {
        $user = User::with('prodi.jurusan')->findOrFail($id);

        return ApiResponse::success(new UserResource($user), 'OK');
    }

    public function store(StoreUserRequest $request): JsonResponse
    {
        $data = $request->validated();
        $tempPassword = Str::password(14, symbols: true);

        $user = User::create([
            'name' => $data['name'],
            'email' => strtolower(trim($data['email'])),
            'password' => Hash::make($tempPassword),
            'role' => 'staff_prodi',
            'prodi_id' => $data['prodi_id'],
            'is_active' => true,
            'must_change_password' => true,
        ]);

        $user->syncRoles(['staff_prodi']);
        $user->load('prodi.jurusan');

        $this->activityLog->log('user.created', 'users', $user->id, [
            'target_user_id' => $user->id,
            'email' => $user->email,
            'prodi_id' => $user->prodi_id,
        ]);

        SendTemporaryPasswordEmail::dispatch($user->name, $user->email, $tempPassword);

        return ApiResponse::success(
            new UserResource($user),
            'Akun berhasil dibuat. Password sementara telah dikirim ke email terdaftar.',
            null,
            201,
        );
    }

    public function update(UpdateUserRequest $request, int $id): JsonResponse
    {
        $user = User::with('prodi.jurusan')->findOrFail($id);
        $data = $request->validated();
        $actor = $request->user();

        if (array_key_exists('is_active', $data) && ! $data['is_active'] && $actor->id === $user->id) {
            return ApiResponse::error('CANNOT_DEACTIVATE_SELF', 'Anda tidak dapat menonaktifkan akun sendiri.', null, 422);
        }

        $newProdiId = array_key_exists('prodi_id', $data) ? $data['prodi_id'] : $user->prodi_id;
        $newActive = array_key_exists('is_active', $data) ? (bool) $data['is_active'] : $user->is_active;

        if ($user->isStaffProdi() && $newActive && $newProdiId !== null) {
            $conflict = User::where('prodi_id', $newProdiId)
                ->where('is_active', true)
                ->where('id', '!=', $user->id)
                ->exists();
            if ($conflict) {
                return ApiResponse::error(
                    'PRODI_ALREADY_HAS_ACTIVE_USER',
                    'Prodi ini sudah memiliki akun Staff Prodi aktif. Nonaktifkan akun lama terlebih dahulu.',
                    null,
                    409,
                );
            }
        }

        $user->fill([
            'name' => $data['name'] ?? $user->name,
            'email' => isset($data['email']) ? strtolower(trim($data['email'])) : $user->email,
            'is_active' => $newActive,
        ]);
        if ($user->isStaffProdi()) {
            $user->prodi_id = $newProdiId;
        }
        $user->save();
        $user->load('prodi.jurusan');

        $this->activityLog->log('user.updated', 'users', $user->id, [
            'target_user_id' => $user->id,
            'changes' => array_keys($data),
            'is_active' => $user->is_active,
            'prodi_id' => $user->prodi_id,
        ]);

        return ApiResponse::success(new UserResource($user), 'Data akun berhasil diperbarui.');
    }

    public function resetPassword(Request $request, int $id): JsonResponse
    {
        $user = User::findOrFail($id);

        if (! $user->is_active) {
            return ApiResponse::error('ACCOUNT_INACTIVE', 'Akun tidak aktif. Aktifkan kembali sebelum reset password.', null, 422);
        }

        $this->passwordReset->sendResetLink($user, $request->user());

        return ApiResponse::success(null, 'Link reset telah dikirim ke email terdaftar akun ini.');
    }
}
