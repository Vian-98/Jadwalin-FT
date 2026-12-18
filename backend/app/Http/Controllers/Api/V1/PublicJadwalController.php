<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\StatusPeriodeWar;
use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Gedung;
use App\Models\Jurusan;
use App\Models\PeriodeWar;
use App\Models\Prodi;
use App\Models\Ruangan;
use App\Services\ScheduleExportService;
use App\Services\SlotGeneratorService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\Rule;

class PublicJadwalController extends Controller
{
    public function __construct(private readonly ScheduleExportService $scheduleExport)
    {
    }
    public function periodeAktif(): JsonResponse
    {
        $version = (int) Cache::get('public_schedule_version', 1);
        $data = Cache::remember('public.periode-aktif.v'.$version, 30, function () {
            $periode = PeriodeWar::where('status', StatusPeriodeWar::Aktif->value)->latest('id')->first();

            if (! $periode) {
                return null;
            }

            return [
                'id' => $periode->id,
                'nama' => $periode->nama,
                'semester' => $periode->semester?->value,
                'tahun_akademik' => $periode->tahun_akademik,
                'tanggal_mulai_war' => $periode->tanggal_mulai_war->toIso8601String(),
                'tanggal_akhir_war' => $periode->tanggal_akhir_war->toIso8601String(),
                'tanggal_berlaku_mulai' => $periode->tanggal_berlaku_mulai->toDateString(),
                'tanggal_berlaku_akhir' => $periode->tanggal_berlaku_akhir->toDateString(),
                'is_dalam_rentang_war' => $periode->isDalamRentangWar(),
                'status' => $periode->status->value,
                'jumlah_ruangan' => Ruangan::where('is_active', true)->count(),
                'slot_per_hari' => intdiv($this->minutes((string) $periode->jam_akhir_operasional) - $this->minutes((string) $periode->jam_mulai_operasional), max(1, (int) $periode->durasi_slot_menit)),
            ];
        });

        return ApiResponse::success($data, $data ? 'Periode aktif ditemukan.' : 'Belum ada periode jadwal yang aktif.');
    }

    public function filterOptions(): JsonResponse
    {
        $data = Cache::remember('public.filter-options', 60, function () {
            return [
                'gedung' => Gedung::orderBy('nama')->get(['id', 'nama', 'kode']),
                'jurusan' => Jurusan::orderBy('nama')->get(['id', 'nama', 'nama_singkat', 'kode']),
                'prodi' => Prodi::where('is_war_eligible', true)->with('jurusan:id,nama,nama_singkat')
                    ->orderBy('nama')->get(['id', 'nama', 'jenjang', 'kode', 'jurusan_id']),
                'ruangan' => Ruangan::where('is_active', true)->with('gedung:id,nama,kode,jurusan_id')
                    ->orderBy('nama')->get(['id', 'nama', 'kode', 'gedung_id', 'jurusan_id', 'kapasitas']),
            ];
        });

        return ApiResponse::success($data, 'OK');
    }

    public function jadwal(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'periode_war_id' => ['nullable', 'integer', 'exists:periode_war,id'],
            'hari_ke' => ['nullable', 'integer', 'min:0', 'max:6'],
            'tanggal' => ['nullable', 'date'],
            'minggu' => ['nullable', 'date'],
            'tanggal_mulai' => ['nullable', 'date'],
            'tanggal_selesai' => ['nullable', 'date'],
            'gedung_id' => ['nullable', 'integer'],
            'jurusan_id' => ['nullable', 'integer'],
            'prodi_id' => ['nullable', 'integer'],
            'ruangan_id' => ['nullable', 'integer'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $version = (int) Cache::get('public_schedule_version', 1);
        $cacheKey = 'public.jadwal.v'.$version.'.'.md5(json_encode($filters).'|'.($request->input('page', 1)));

        $payload = Cache::remember($cacheKey, 30, function () use ($filters) {
            $periode = ! empty($filters['periode_war_id'])
                ? PeriodeWar::find($filters['periode_war_id'])
                : PeriodeWar::where('status', StatusPeriodeWar::Aktif->value)->latest('id')->first();

            if (! $periode) {
                return ['periode' => null, 'items' => [], 'meta' => null];
            }

            $query = Booking::query()
                ->with(['ruangan.gedung', 'prodi.jurusan'])
                ->where('periode_war_id', $periode->id)
                ->where('status', 'confirmed');

            if (isset($filters['hari_ke']) && $filters['hari_ke'] !== '') {
                $query->where('hari_ke', (int) $filters['hari_ke']);
            }
            if (! empty($filters['tanggal'])) {
                $query->whereDate('tanggal', $filters['tanggal']);
            }
            if (! empty($filters['minggu'])) {
                $start = Carbon::parse($filters['minggu'])->startOfWeek(Carbon::MONDAY)->toDateString();
                $end = Carbon::parse($filters['minggu'])->endOfWeek(Carbon::SUNDAY)->toDateString();
                $query->whereBetween('tanggal', [$start, $end]);
            }
            if (! empty($filters['tanggal_mulai'])) {
                $query->whereDate('tanggal', '>=', $filters['tanggal_mulai']);
            }
            if (! empty($filters['tanggal_selesai'])) {
                $query->whereDate('tanggal', '<=', $filters['tanggal_selesai']);
            }
            if (! empty($filters['gedung_id'])) {
                $gedungId = (int) $filters['gedung_id'];
                $query->whereHas('ruangan', fn ($q) => $q->where('gedung_id', $gedungId));
            }
            if (! empty($filters['jurusan_id'])) {
                $jurusanId = (int) $filters['jurusan_id'];
                $query->whereHas('prodi', fn ($q) => $q->where('jurusan_id', $jurusanId));
            }
            if (! empty($filters['prodi_id'])) {
                $query->where('prodi_id', (int) $filters['prodi_id']);
            }
            if (! empty($filters['ruangan_id'])) {
                $query->where('ruangan_id', (int) $filters['ruangan_id']);
            }

            $paginator = $query->orderBy('hari_ke')->orderBy('jam_mulai')->paginate(25);

            $items = collect($paginator->items())->map(fn (Booking $b) => [
                'id' => $b->id,
                'hari_ke' => (int) ($b->hari_ke ?: $b->tanggal->dayOfWeekIso),
                'hari_label' => SlotGeneratorService::HARI_LABELS[(int) ($b->hari_ke ?: $b->tanggal->dayOfWeekIso)] ?? 'Senin',
                'tanggal' => $b->tanggal->toDateString(),
                'jam_mulai' => substr((string) $b->jam_mulai, 0, 5),
                'jam_selesai' => substr((string) $b->jam_selesai, 0, 5),
                'jumlah_slot' => $b->jumlah_slot,
                'nama_kegiatan' => $b->nama_kegiatan,
                'nama_dosen' => $b->nama_dosen,
                'prodi' => $b->prodi ? [
                    'id' => $b->prodi->id,
                    'nama' => $b->prodi->nama,
                    'jenjang' => $b->prodi->jenjang?->value,
                    'jurusan_nama' => $b->prodi->jurusan?->nama,
                    'jurusan_singkat' => $b->prodi->jurusan?->nama_singkat,
                ] : null,
                'ruangan' => $b->ruangan ? [
                    'id' => $b->ruangan->id,
                    'nama' => $b->ruangan->nama,
                    'kode' => $b->ruangan->kode,
                    'kapasitas' => $b->ruangan->kapasitas,
                    'gedung' => $b->ruangan->gedung ? [
                        'id' => $b->ruangan->gedung->id,
                        'nama' => $b->ruangan->gedung->nama,
                        'kode' => $b->ruangan->gedung->kode,
                    ] : null,
                ] : null,
            ])->all();

            return [
                'periode' => [
                    'id' => $periode->id,
                    'nama' => $periode->nama,
                    'semester' => $periode->semester?->value,
                    'tahun_akademik' => $periode->tahun_akademik,
                    'tanggal_berlaku_mulai' => $periode->tanggal_berlaku_mulai->toDateString(),
                    'tanggal_berlaku_akhir' => $periode->tanggal_berlaku_akhir->toDateString(),
                    'status' => $periode->status->value,
                ],
                'items' => $items,
                'meta' => [
                    'current_page' => $paginator->currentPage(),
                    'last_page' => $paginator->lastPage(),
                    'per_page' => $paginator->perPage(),
                    'total' => $paginator->total(),
                ],
            ];
        });

        return ApiResponse::success($payload['items'], 'OK', $payload['meta']);
    }

    public function exportJadwal(Request $request)
    {
        $filters = $request->validate([
            'format' => ['required', Rule::in(['csv', 'pdf'])],
            'periode_war_id' => ['nullable', 'integer', 'exists:periode_war,id'],
            'hari_ke' => ['nullable', 'integer', 'min:0', 'max:6'],
            'gedung_id' => ['nullable', 'integer'],
            'jurusan_id' => ['nullable', 'integer'],
            'prodi_id' => ['nullable', 'integer'],
            'ruangan_id' => ['nullable', 'integer'],
        ]);

        $periode = ! empty($filters['periode_war_id'])
            ? PeriodeWar::find($filters['periode_war_id'])
            : PeriodeWar::where('status', StatusPeriodeWar::Aktif->value)->latest('id')->first();

        $bookings = collect();
        if ($periode) {
            $query = Booking::query()
                ->with(['ruangan.gedung', 'prodi.jurusan'])
                ->where('periode_war_id', $periode->id)
                ->where('status', 'confirmed');

            if (isset($filters['hari_ke']) && $filters['hari_ke'] !== '') {
                $query->where('hari_ke', (int) $filters['hari_ke']);
            }
            if (! empty($filters['gedung_id'])) {
                $gedungId = (int) $filters['gedung_id'];
                $query->whereHas('ruangan', fn ($q) => $q->where('gedung_id', $gedungId));
            }
            if (! empty($filters['jurusan_id'])) {
                $jurusanId = (int) $filters['jurusan_id'];
                $query->whereHas('prodi', fn ($q) => $q->where('jurusan_id', $jurusanId));
            }
            if (! empty($filters['prodi_id'])) {
                $query->where('prodi_id', (int) $filters['prodi_id']);
            }
            if (! empty($filters['ruangan_id'])) {
                $query->where('ruangan_id', (int) $filters['ruangan_id']);
            }

            $bookings = $query->orderBy('hari_ke')->orderBy('jam_mulai')->get();
        }

        if ($filters['format'] === 'pdf') {
            return $this->scheduleExport->toPdf($bookings, $periode, 'Jadwal Kuliah — Fakultas Teknik Unila', 'jadwal-publik-ft');
        }

        return $this->scheduleExport->toCsv($bookings, 'jadwal-publik-ft');
    }

    private function minutes(string $time): int
    {
        [$h, $m] = array_map('intval', explode(':', $time));

        return $h * 60 + $m;
    }
}
