<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\JurusanRequest;
use App\Http\Resources\JurusanResource;
use App\Models\Jurusan;
use App\Services\ActivityLogService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class JurusanController extends Controller
{
    public function __construct(private readonly ActivityLogService $activityLog)
    {
    }

    public function index(): JsonResponse
    {
        $items = Jurusan::withCount('prodi')->orderBy('nama')->get();

        return ApiResponse::success(JurusanResource::collection($items)->resolve(request()));
    }

    public function store(JurusanRequest $request): JsonResponse
    {
        $jurusan = Jurusan::create($request->validated());
        $this->activityLog->log('master.jurusan.created', 'jurusan', $jurusan->id, $jurusan->only(['nama', 'kode']));

        return ApiResponse::success(new JurusanResource($jurusan), 'Jurusan berhasil ditambahkan.', null, 201);
    }

    public function update(JurusanRequest $request, int $id): JsonResponse
    {
        $jurusan = Jurusan::findOrFail($id);
        $jurusan->update($request->validated());
        $this->activityLog->log('master.jurusan.updated', 'jurusan', $jurusan->id, $jurusan->only(['nama', 'kode']));

        return ApiResponse::success(new JurusanResource($jurusan), 'Jurusan berhasil diperbarui.');
    }

    public function destroy(int $id): JsonResponse
    {
        $jurusan = Jurusan::withCount('prodi')->findOrFail($id);

        if ($jurusan->prodi_count > 0) {
            return ApiResponse::error(
                'DATA_IN_USE',
                'Jurusan masih memiliki prodi terkait sehingga tidak dapat dihapus.',
                ['prodi' => $jurusan->prodi_count],
                409,
            );
        }

        $this->activityLog->log('master.jurusan.deleted', 'jurusan', $jurusan->id, $jurusan->only(['nama', 'kode']));
        $jurusan->delete();

        return ApiResponse::success(null, 'Jurusan berhasil dihapus.');
    }
}
