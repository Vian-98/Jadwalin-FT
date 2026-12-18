<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\ProdiRequest;
use App\Http\Resources\ProdiResource;
use App\Models\Prodi;
use App\Services\ActivityLogService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ProdiController extends Controller
{
    public function __construct(private readonly ActivityLogService $activityLog)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = Prodi::with('jurusan')->withCount('bookings')->orderBy('nama');
        if ($request->filled('jurusan_id')) {
            $query->where('jurusan_id', $request->integer('jurusan_id'));
        }
        if ($request->filled('jenjang')) {
            $query->where('jenjang', $request->string('jenjang'));
        }
        if ($request->filled('is_war_eligible')) {
            $query->where('is_war_eligible', filter_var($request->input('is_war_eligible'), FILTER_VALIDATE_BOOLEAN));
        }

        return ApiResponse::success(ProdiResource::collection($query->get())->resolve($request));
    }

    public function store(ProdiRequest $request): JsonResponse
    {
        $data = $request->validated();
        $prodi = Prodi::create([
            'nama' => $data['nama'],
            'jenjang' => $data['jenjang'],
            'kode' => $data['kode'],
            'jurusan_id' => $data['jurusan_id'] ?? null,
            'is_war_eligible' => $data['is_war_eligible'] ?? ($data['jurusan_id'] ?? null) !== null,
        ]);
        $prodi->load('jurusan')->loadCount('bookings');
        $this->activityLog->log('master.prodi.created', 'prodi', $prodi->id, $prodi->only(['nama', 'kode', 'jenjang']));

        return ApiResponse::success(new ProdiResource($prodi), 'Program studi berhasil ditambahkan.', null, 201);
    }

    public function update(ProdiRequest $request, int $id): JsonResponse
    {
        $prodi = Prodi::findOrFail($id);
        $prodi->update($request->validated());
        $prodi->load('jurusan')->loadCount('bookings');
        $this->activityLog->log('master.prodi.updated', 'prodi', $prodi->id, $prodi->only(['nama', 'kode', 'jenjang']));

        return ApiResponse::success(new ProdiResource($prodi), 'Program studi berhasil diperbarui.');
    }

    public function destroy(int $id): JsonResponse
    {
        $prodi = Prodi::withCount(['users', 'bookings'])->findOrFail($id);
        if ($prodi->users_count + $prodi->bookings_count > 0) {
            return ApiResponse::error(
                'DATA_IN_USE',
                'Program studi masih memiliki akun atau riwayat booking sehingga tidak dapat dihapus.',
                ['users' => $prodi->users_count, 'bookings' => $prodi->bookings_count],
                409,
            );
        }

        $this->activityLog->log('master.prodi.deleted', 'prodi', $prodi->id, $prodi->only(['nama', 'kode']));
        $prodi->delete();

        return ApiResponse::success(null, 'Program studi berhasil dihapus.');
    }
}
