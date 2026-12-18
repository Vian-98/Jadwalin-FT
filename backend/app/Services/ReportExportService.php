<?php

namespace App\Services;

use App\Enums\StatusBooking;
use App\Enums\StatusPeriodeWar;
use App\Models\Booking;
use App\Models\PeriodeWar;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use League\Csv\Writer;

class ReportExportService
{
    /**
     * Query booking terfilter sesuai parameter laporan.
     */
    private function filteredQuery(array $filters)
    {
        $query = Booking::query();

        if (! empty($filters['periode_war_id'])) {
            $query->where('periode_war_id', (int) $filters['periode_war_id']);
        }
        if (! empty($filters['jurusan_id'])) {
            $jurusanId = (int) $filters['jurusan_id'];
            $query->whereHas('prodi', fn ($q) => $q->where('jurusan_id', $jurusanId));
        }
        if (! empty($filters['prodi_id'])) {
            $query->where('prodi_id', (int) $filters['prodi_id']);
        }
        if (! empty($filters['gedung_id'])) {
            $gedungId = (int) $filters['gedung_id'];
            $query->whereHas('ruangan', fn ($q) => $q->where('gedung_id', $gedungId));
        }
        if (! empty($filters['ruangan_id'])) {
            $query->where('ruangan_id', (int) $filters['ruangan_id']);
        }
        if (! empty($filters['tanggal_mulai'])) {
            $query->whereDate('tanggal', '>=', $filters['tanggal_mulai']);
        }
        if (! empty($filters['tanggal_selesai'])) {
            $query->whereDate('tanggal', '<=', $filters['tanggal_selesai']);
        }
        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        return $query;
    }

    /**
     * Data agregasi laporan penggunaan ruangan.
     */
    public function usageData(array $filters): array
    {
        $base = $this->filteredQuery($filters);

        $periode = ! empty($filters['periode_war_id'])
            ? PeriodeWar::find((int) $filters['periode_war_id'])
            : PeriodeWar::where('status', StatusPeriodeWar::Aktif->value)->latest('id')->first();

        $perProdi = (clone $base)
            ->select(
                'prodi_id',
                DB::raw('COUNT(*) AS total_booking'),
                DB::raw("SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS booking_aktif"),
                DB::raw("SUM(CASE WHEN status <> 'confirmed' THEN 1 ELSE 0 END) AS booking_dibatalkan"),
                DB::raw("SUM(CASE WHEN status = 'confirmed' THEN jumlah_slot ELSE 0 END) AS slot_terpakai"),
                DB::raw('SUM(jumlah_slot) AS total_slot'),
                DB::raw('SUM(CASE WHEN is_dekanat_override THEN 1 ELSE 0 END) AS total_override'),
            )
            ->with(['prodi.jurusan'])
            ->groupBy('prodi_id')
            ->get()
            ->map(fn ($row) => [
                'prodi_id' => $row->prodi_id,
                'prodi' => $row->prodi?->nama,
                'jenjang' => $row->prodi?->jenjang?->value,
                'jurusan_id' => $row->prodi?->jurusan_id,
                'jurusan' => $row->prodi?->jurusan?->nama,
                'total_booking' => (int) $row->total_booking,
                'booking_aktif' => (int) $row->booking_aktif,
                'booking_dibatalkan' => (int) $row->booking_dibatalkan,
                'slot_terpakai' => (int) $row->slot_terpakai,
                'total_slot' => (int) $row->total_slot,
                'total_override' => (int) $row->total_override,
                'rata_slot_per_booking' => $row->booking_aktif > 0
                    ? round($row->slot_terpakai / $row->booking_aktif, 2)
                    : 0,
            ])
            ->sortByDesc('total_booking')
            ->values();

        $perJurusan = (clone $base)
            ->join('prodi', 'prodi.id', '=', 'bookings.prodi_id')
            ->join('jurusan', 'jurusan.id', '=', 'prodi.jurusan_id')
            ->select(
                'jurusan.id AS jurusan_id',
                'jurusan.nama AS nama',
                DB::raw('COUNT(*) AS total_booking'),
                DB::raw("SUM(CASE WHEN bookings.status = 'confirmed' THEN 1 ELSE 0 END) AS booking_aktif"),
                DB::raw("SUM(CASE WHEN bookings.status = 'confirmed' THEN bookings.jumlah_slot ELSE 0 END) AS slot_terpakai"),
            )
            ->groupBy('jurusan.id', 'jurusan.nama')
            ->orderByDesc('total_booking')
            ->get()
            ->map(fn ($row) => [
                'jurusan_id' => $row->jurusan_id,
                'nama' => $row->nama,
                'total_booking' => (int) $row->total_booking,
                'booking_aktif' => (int) $row->booking_aktif,
                'slot_terpakai' => (int) $row->slot_terpakai,
            ])->values();

        $perGedung = (clone $base)
            ->join('ruangan', 'ruangan.id', '=', 'bookings.ruangan_id')
            ->join('gedung', 'gedung.id', '=', 'ruangan.gedung_id')
            ->select(
                'gedung.id AS gedung_id',
                'gedung.nama AS nama',
                DB::raw('COUNT(*) AS total_booking'),
                DB::raw("SUM(CASE WHEN bookings.status = 'confirmed' THEN bookings.jumlah_slot ELSE 0 END) AS slot_terpakai"),
            )
            ->groupBy('gedung.id', 'gedung.nama')
            ->orderByDesc('total_booking')
            ->get()
            ->map(function ($row) use ($periode) {
                $totalSlotTersedia = 0;
                if ($periode) {
                    $totalSlotTersedia = DB::table('room_slots')
                        ->join('ruangan', 'ruangan.id', '=', 'room_slots.ruangan_id')
                        ->where('ruangan.gedung_id', $row->gedung_id)
                        ->where('room_slots.periode_war_id', $periode->id)
                        ->count();
                }

                return [
                    'gedung_id' => $row->gedung_id,
                    'nama' => $row->nama,
                    'total_booking' => (int) $row->total_booking,
                    'slot_terpakai' => (int) $row->slot_terpakai,
                    'total_slot_tersedia' => $totalSlotTersedia,
                    'utilisasi_persen' => $totalSlotTersedia > 0
                        ? round($row->slot_terpakai / $totalSlotTersedia * 100, 1)
                        : 0.0,
                ];
            })->values();

        $perRuangan = (clone $base)
            ->select(
                'ruangan_id',
                DB::raw('COUNT(*) AS total_booking'),
                DB::raw("SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS booking_aktif"),
                DB::raw("SUM(CASE WHEN status = 'confirmed' THEN jumlah_slot ELSE 0 END) AS slot_terpakai"),
            )
            ->with(['ruangan.gedung', 'ruangan.jurusan'])
            ->groupBy('ruangan_id')
            ->orderByDesc('total_booking')
            ->limit(20)
            ->get()
            ->map(fn ($row) => [
                'ruangan_id' => $row->ruangan_id,
                'nama' => $row->ruangan?->nama,
                'kode' => $row->ruangan?->kode,
                'gedung' => $row->ruangan?->gedung?->nama,
                'jurusan' => $row->ruangan?->jurusan?->nama,
                'kapasitas' => $row->ruangan?->kapasitas,
                'total_booking' => (int) $row->total_booking,
                'booking_aktif' => (int) $row->booking_aktif,
                'slot_terpakai' => (int) $row->slot_terpakai,
            ])->values();

        $totalBooking = (clone $base)->count();
        $totalAktif = (clone $base)->where('status', StatusBooking::Confirmed->value)->count();
        $totalDibatalkan = $totalBooking - $totalAktif;
        $totalSlotTerpakai = (int) (clone $base)->where('status', StatusBooking::Confirmed->value)->sum('jumlah_slot');
        $totalOverride = (clone $base)->where('is_dekanat_override', true)->count();

        $totalSlotTersedia = 0;
        if ($periode) {
            $slotQuery = DB::table('room_slots')
                ->join('ruangan', 'ruangan.id', '=', 'room_slots.ruangan_id')
                ->where('room_slots.periode_war_id', $periode->id);
            if (! empty($filters['jurusan_id'])) {
                $slotQuery->where('ruangan.jurusan_id', (int) $filters['jurusan_id']);
            }
            if (! empty($filters['gedung_id'])) {
                $slotQuery->where('ruangan.gedung_id', (int) $filters['gedung_id']);
            }
            if (! empty($filters['ruangan_id'])) {
                $slotQuery->where('room_slots.ruangan_id', (int) $filters['ruangan_id']);
            }
            $totalSlotTersedia = $slotQuery->count();
        }

        return [
            'ringkasan' => [
                'total_booking' => $totalBooking,
                'booking_aktif' => $totalAktif,
                'booking_dibatalkan' => $totalDibatalkan,
                'slot_terpakai' => $totalSlotTerpakai,
                'total_override' => $totalOverride,
                'total_slot_tersedia' => $totalSlotTersedia,
                'utilisasi_persen' => $totalSlotTersedia > 0
                    ? round($totalSlotTerpakai / $totalSlotTersedia * 100, 1)
                    : 0.0,
            ],
            'periode' => $periode ? [
                'id' => $periode->id,
                'nama' => $periode->nama,
                'semester' => $periode->semester?->value,
                'tahun_akademik' => $periode->tahun_akademik,
                'status' => $periode->status?->value,
            ] : null,
            'per_prodi' => $perProdi,
            'per_jurusan' => $perJurusan,
            'per_gedung' => $perGedung,
            'per_ruangan' => $perRuangan,
            'charts' => [
                'bar_gedung' => [
                    'labels' => $perGedung->pluck('nama')->all(),
                    'series' => $perGedung->pluck('slot_terpakai')->all(),
                ],
                'bar_jurusan' => [
                    'labels' => $perJurusan->pluck('nama')->all(),
                    'series' => $perJurusan->pluck('slot_terpakai')->all(),
                ],
                'pie_prodi' => [
                    'labels' => $perProdi->pluck('prodi')->all(),
                    'series' => $perProdi->pluck('slot_terpakai')->all(),
                ],
            ],
            'generated_at' => now()->toIso8601String(),
        ];
    }

    /**
     * Stream CSV ekspor laporan penggunaan.
     */
    public function exportCsv(array $filters): string
    {
        $data = $this->usageData($filters);

        $csv = Writer::createFromString('');
        $csv->setDelimiter(',');

        $csv->insertOne(['Laporan Penggunaan Ruangan - Jadwalin FT']);
        $csv->insertOne(['Periode', $data['periode']['nama'] ?? '-']);
        $csv->insertOne(['Dibuat', now()->timezone('Asia/Jakarta')->format('d-m-Y H:i').' WIB']);
        $csv->insertOne([]);

        $csv->insertOne(['Program Studi', 'Jenjang', 'Jurusan', 'Total Booking', 'Booking Aktif', 'Dibatalkan', 'Slot Terpakai', 'Total Slot', 'Override']);
        foreach ($data['per_prodi'] as $row) {
            $csv->insertOne([
                $row['prodi'],
                $row['jenjang'],
                $row['jurusan'],
                $row['total_booking'],
                $row['booking_aktif'],
                $row['booking_dibatalkan'],
                $row['slot_terpakai'],
                $row['total_slot'],
                $row['total_override'],
            ]);
        }

        $csv->insertOne([]);
        $csv->insertOne(['Gedung', 'Total Booking', 'Slot Terpakai', 'Total Slot Tersedia', 'Utilisasi (%)']);
        foreach ($data['per_gedung'] as $row) {
            $csv->insertOne([
                $row['nama'],
                $row['total_booking'],
                $row['slot_terpakai'],
                $row['total_slot_tersedia'],
                $row['utilisasi_persen'],
            ]);
        }

        $csv->insertOne([]);
        $csv->insertOne(['Ruangan', 'Kode', 'Gedung', 'Jurusan', 'Kapasitas', 'Total Booking', 'Booking Aktif', 'Slot Terpakai']);
        foreach ($data['per_ruangan'] as $row) {
            $csv->insertOne([
                $row['nama'],
                $row['kode'],
                $row['gedung'],
                $row['jurusan'],
                $row['kapasitas'],
                $row['total_booking'],
                $row['booking_aktif'],
                $row['slot_terpakai'],
            ]);
        }

        $csv->insertOne([]);
        $r = $data['ringkasan'];
        $csv->insertOne(['Total Booking', $r['total_booking']]);
        $csv->insertOne(['Booking Aktif', $r['booking_aktif']]);
        $csv->insertOne(['Booking Dibatalkan', $r['booking_dibatalkan']]);
        $csv->insertOne(['Slot Terpakai', $r['slot_terpakai']]);
        $csv->insertOne(['Total Slot Tersedia', $r['total_slot_tersedia']]);
        $csv->insertOne(['Utilisasi (%)', $r['utilisasi_persen']]);
        $csv->insertOne(['Total Override', $r['total_override']]);

        return $csv->toString();
    }

    /**
     * Data untuk ditampilkan di halaman laporan (dengan paginasi tabel prodi).
     */
    public function usagePaginated(Request $request): array
    {
        $filters = $this->validatedFilters($request);
        $data = $this->usageData($filters);

        $perPage = min(50, max(1, (int) $request->input('per_page', 10)));
        $page = max(1, (int) $request->input('page', 1));
        $rows = $data['per_prodi'];

        return [
            'data' => [
                'ringkasan' => $data['ringkasan'],
                'periode' => $data['periode'],
                'per_prodi' => $rows->forPage($page, $perPage)->values()->all(),
                'per_jurusan' => $data['per_jurusan']->all(),
                'per_gedung' => $data['per_gedung']->all(),
                'per_ruangan' => $data['per_ruangan']->all(),
                'charts' => $data['charts'],
                'generated_at' => $data['generated_at'],
            ],
            'meta' => [
                'current_page' => $page,
                'last_page' => max(1, (int) ceil($rows->count() / $perPage)),
                'per_page' => $perPage,
                'total' => $rows->count(),
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function validatedFilters(Request $request): array
    {
        return $request->validate([
            'periode_war_id' => ['nullable', 'integer', 'exists:periode_war,id'],
            'jurusan_id' => ['nullable', 'integer', 'exists:jurusan,id'],
            'prodi_id' => ['nullable', 'integer', 'exists:prodi,id'],
            'gedung_id' => ['nullable', 'integer', 'exists:gedung,id'],
            'ruangan_id' => ['nullable', 'integer', 'exists:ruangan,id'],
            'tanggal_mulai' => ['nullable', 'date'],
            'tanggal_selesai' => ['nullable', 'date'],
            'status' => ['nullable', 'string'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);
    }

    public function csvFilename(): string
    {
        return 'laporan-penggunaan-ruangan-'.now()->timezone('Asia/Jakarta')->format('Ymd-His').'.csv';
    }
}
