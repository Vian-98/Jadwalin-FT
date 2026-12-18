<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\RuanganRequest;
use App\Http\Resources\RuanganResource;
use App\Models\Ruangan;
use App\Services\ActivityLogService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class RuanganController extends Controller
{
    public function __construct(private readonly ActivityLogService $activityLog)
    {
    }

    public function index(Request $request): JsonResponse
    {
        // Spatie QueryBuilder membaca parameter `filter[...]`; dukung juga query string
        // datar (`?gedung_id=1&search=...`) sesuai kontrak API.
        $plain = collect($request->only([
            'gedung_id', 'jurusan_id', 'kondisi', 'kapasitas_min', 'is_active', 'search',
        ]))->reject(fn ($value) => $value === null || $value === '')->all();

        if ($plain !== []) {
            $request->merge(['filter' => array_merge($plain, (array) $request->input('filter', []))]);
        }

        $query = QueryBuilder::for(Ruangan::class)
            ->with(['gedung', 'jurusan'])
            ->allowedFilters(
                AllowedFilter::exact('gedung_id'),
                AllowedFilter::exact('jurusan_id'),
                AllowedFilter::exact('kondisi'),
                AllowedFilter::callback('kapasitas_min', fn ($q, $value) => $q->where('kapasitas', '>=', (int) $value)),
                AllowedFilter::callback('is_active', fn ($q, $value) => $q->where('is_active', filter_var($value, FILTER_VALIDATE_BOOLEAN))),
                AllowedFilter::callback('search', function ($q, $value) {
                    $search = strtolower((string) $value);
                    $q->where(function ($sub) use ($search) {
                        $sub->whereRaw('LOWER(nama) LIKE ?', ["%{$search}%"])
                            ->orWhereRaw('LOWER(kode) LIKE ?', ["%{$search}%"]);
                    });
                }),
            )
            ->allowedSorts('nama', 'kode', 'kapasitas', 'created_at')
            ->defaultSort('nama')
            ->paginate(min(100, max(1, (int) $request->input('per_page', 25))))
            ->withQueryString();

        return ApiResponse::paginatedResources($query, RuanganResource::class, $request);
    }

    public function store(RuanganRequest $request): JsonResponse
    {
        $data = $this->mergeFasilitas($request->validated());
        $ruangan = Ruangan::create($data);
        $ruangan->load(['gedung', 'jurusan']);
        $this->activityLog->log('master.ruangan.created', 'ruangan', $ruangan->id, $ruangan->only(['nama', 'kode', 'kapasitas']));

        return ApiResponse::success(new RuanganResource($ruangan), 'Ruangan berhasil ditambahkan.', null, 201);
    }

    public function update(RuanganRequest $request, int $id): JsonResponse
    {
        $ruangan = Ruangan::findOrFail($id);
        $ruangan->update($this->mergeFasilitas($request->validated(), $ruangan->fasilitas ?? []));
        $ruangan->load(['gedung', 'jurusan']);
        $this->activityLog->log('master.ruangan.updated', 'ruangan', $ruangan->id, $ruangan->only(['nama', 'kode', 'kapasitas']));

        return ApiResponse::success(new RuanganResource($ruangan), 'Ruangan berhasil diperbarui.');
    }

    public function destroy(int $id): JsonResponse
    {
        $ruangan = Ruangan::withCount(['roomSlots', 'bookings'])->findOrFail($id);
        if ($ruangan->room_slots_count + $ruangan->bookings_count > 0) {
            return ApiResponse::error(
                'DATA_IN_USE',
                'Ruangan sudah memiliki slot atau riwayat booking. Nonaktifkan ruangan (is_active = false) alih-alih menghapusnya.',
                ['room_slots' => $ruangan->room_slots_count, 'bookings' => $ruangan->bookings_count],
                409,
            );
        }

        $this->activityLog->log('master.ruangan.deleted', 'ruangan', $ruangan->id, $ruangan->only(['nama', 'kode']));
        $ruangan->delete();

        return ApiResponse::success(null, 'Ruangan berhasil dihapus.');
    }

    private function mergeFasilitas(array $data, array $existing = []): array
    {
        $defaults = [
            'tv' => 0,
            'papan_tulis' => 0,
            'ac' => 0,
            'proyektor' => 0,
            'gorden_layar' => false,
            'kursi_mahasiswa' => 0,
            'meja_dosen' => 0,
            'kipas_angin' => 0,
            'jaringan_internet' => false,
        ];
        $data['fasilitas'] = array_merge($defaults, $existing, $data['fasilitas'] ?? []);

        return $data;
    }
}
