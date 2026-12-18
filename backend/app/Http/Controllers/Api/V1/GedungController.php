<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\GedungRequest;
use App\Http\Resources\GedungResource;
use App\Models\Gedung;
use App\Services\ActivityLogService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class GedungController extends Controller
{
    public function __construct(private readonly ActivityLogService $activityLog)
    {
    }

    public function index(): JsonResponse
    {
        $items = Gedung::with('jurusan')->withCount('ruangan')->orderBy('nama')->get();

        return ApiResponse::success(GedungResource::collection($items)->resolve(request()));
    }

    public function store(GedungRequest $request): JsonResponse
    {
        $gedung = Gedung::create($request->validated());
        $gedung->load('jurusan')->loadCount('ruangan');
        $this->activityLog->log('master.gedung.created', 'gedung', $gedung->id, $gedung->only(['nama', 'kode']));

        return ApiResponse::success(new GedungResource($gedung), 'Gedung berhasil ditambahkan.', null, 201);
    }

    public function update(GedungRequest $request, int $id): JsonResponse
    {
        $gedung = Gedung::findOrFail($id);
        $gedung->update($request->validated());
        $gedung->load('jurusan')->loadCount('ruangan');
        $this->activityLog->log('master.gedung.updated', 'gedung', $gedung->id, $gedung->only(['nama', 'kode']));

        return ApiResponse::success(new GedungResource($gedung), 'Gedung berhasil diperbarui.');
    }

    public function destroy(int $id): JsonResponse
    {
        $gedung = Gedung::withCount('ruangan')->findOrFail($id);
        if ($gedung->ruangan_count > 0) {
            return ApiResponse::error(
                'DATA_IN_USE',
                'Gedung masih memiliki ruangan sehingga tidak dapat dihapus.',
                ['ruangan' => $gedung->ruangan_count],
                409,
            );
        }

        $this->activityLog->log('master.gedung.deleted', 'gedung', $gedung->id, $gedung->only(['nama', 'kode']));
        $gedung->delete();

        return ApiResponse::success(null, 'Gedung berhasil dihapus.');
    }
}
