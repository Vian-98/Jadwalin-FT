<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\StatusBooking;
use App\Enums\StatusPeriodeWar;
use App\Http\Controllers\Controller;
use App\Http\Resources\BookingResource;
use App\Http\Resources\PeriodeWarResource;
use App\Models\Booking;
use App\Models\Jurusan;
use App\Models\PeriodeWar;
use App\Models\Ruangan;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    public function prodi(Request $request): JsonResponse
    {
        $user = $request->user();
        $prodi = $user->prodi?->load('jurusan');
        $active = PeriodeWar::where('status', StatusPeriodeWar::Aktif->value)->latest('id')->first();

        $base = Booking::query()->where('prodi_id', $user->prodi_id);
        if ($active) {
            $base->where('periode_war_id', $active->id);
        }
        $aktif = (clone $base)->where('status', StatusBooking::Confirmed->value);

        $relations = ['ruangan.gedung', 'prodi.jurusan', 'user', 'cancelledBy', 'periodeWar', 'slots'];
        $today = now()->toDateString();

        $stats = [
            'total_booking_aktif' => (clone $aktif)->count(),
            'jadwal_hari_ini' => (clone $aktif)->whereDate('tanggal', $today)->count(),
            'jadwal_mendatang' => (clone $aktif)
                ->where(function ($q) use ($today) {
                    $q->whereDate('tanggal', '>', $today)
                        ->orWhere(function ($q2) use ($today) {
                            $q2->whereDate('tanggal', $today)->where('jam_selesai', '>=', now()->format('H:i:s'));
                        });
                })->count(),
            'total_slot_terpakai' => (int) (clone $aktif)->sum('jumlah_slot'),
        ];

        $jadwalHariIni = (clone $aktif)->with($relations)->whereDate('tanggal', $today)->orderBy('jam_mulai')->get();
        $bookingAktif = (clone $aktif)->with($relations)->orderBy('tanggal')->orderBy('jam_mulai')->limit(5)->get();

        $war = $this->warInfo($active);

        return ApiResponse::success([
            'prodi' => $prodi ? [
                'id' => $prodi->id,
                'nama' => $prodi->nama,
                'jenjang' => $prodi->jenjang?->value,
                'kode' => $prodi->kode,
                'jurusan' => $prodi->jurusan ? [
                    'id' => $prodi->jurusan->id,
                    'nama' => $prodi->jurusan->nama,
                    'nama_singkat' => $prodi->jurusan->nama_singkat,
                ] : null,
            ] : null,
            'stats' => $stats,
            'war' => $war,
            'periode_aktif' => $active ? new PeriodeWarResource($active) : null,
            'jadwal_hari_ini' => BookingResource::collection($jadwalHariIni)->resolve($request),
            'booking_aktif' => BookingResource::collection($bookingAktif)->resolve($request),
            'server_time' => now()->toIso8601String(),
        ], 'OK');
    }

    public function dekanat(Request $request): JsonResponse
    {
        $active = PeriodeWar::where('status', StatusPeriodeWar::Aktif->value)->latest('id')->first();

        $base = Booking::query();
        if ($active) {
            $base->where('periode_war_id', $active->id);
        }

        $stats = [
            'total_booking' => (clone $base)->count(),
            'booking_aktif' => (clone $base)->where('status', StatusBooking::Confirmed->value)->count(),
            'total_booking_dibatalkan' => (clone $base)->whereIn('status', [StatusBooking::CancelledByProdi->value, StatusBooking::CancelledByDekanat->value])->count(),
            'total_override' => (clone $base)->where('is_dekanat_override', true)->count(),
            'total_ruangan' => Ruangan::where('is_active', true)->count(),
            'total_slot_terpakai' => (int) (clone $base)->where('status', StatusBooking::Confirmed->value)->sum('jumlah_slot'),
        ];

        $perJurusan = Jurusan::orderBy('nama')->get()->map(function (Jurusan $jurusan) use ($base) {
            $q = (clone $base)->whereHas('prodi', fn ($x) => $x->where('jurusan_id', $jurusan->id));

            return [
                'jurusan_id' => $jurusan->id,
                'nama' => $jurusan->nama,
                'nama_singkat' => $jurusan->nama_singkat,
                'total_booking' => (clone $q)->count(),
                'booking_aktif' => (clone $q)->where('status', StatusBooking::Confirmed->value)->count(),
                'slot_terpakai' => (int) (clone $q)->where('status', StatusBooking::Confirmed->value)->sum('jumlah_slot'),
            ];
        })->values();

        $topRuangan = (clone $base)->where('status', StatusBooking::Confirmed->value)
            ->select('ruangan_id', DB::raw('COUNT(*) AS total_booking'), DB::raw('SUM(jumlah_slot) AS total_slot'))
            ->with('ruangan.gedung')
            ->groupBy('ruangan_id')
            ->orderByDesc('total_booking')
            ->limit(5)
            ->get()
            ->map(fn ($row) => [
                'ruangan_id' => $row->ruangan_id,
                'nama' => $row->ruangan?->nama,
                'kode' => $row->ruangan?->kode,
                'gedung' => $row->ruangan?->gedung?->nama,
                'total_booking' => (int) $row->total_booking,
                'total_slot' => (int) $row->total_slot,
            ])->values();

        $utilisasiGedung = [];
        if ($active) {
            $utilisasiGedung = DB::table('room_slots')
                ->join('ruangan', 'ruangan.id', '=', 'room_slots.ruangan_id')
                ->join('gedung', 'gedung.id', '=', 'ruangan.gedung_id')
                ->where('room_slots.periode_war_id', $active->id)
                ->groupBy('gedung.id', 'gedung.nama')
                ->selectRaw("gedung.id AS gedung_id, gedung.nama AS nama, COUNT(*) AS total_slot, SUM(CASE WHEN room_slots.status = 'terbooking' THEN 1 ELSE 0 END) AS terbooking")
                ->orderBy('gedung.nama')
                ->get()
                ->map(fn ($row) => [
                    'gedung_id' => $row->gedung_id,
                    'nama' => $row->nama,
                    'total_slot' => (int) $row->total_slot,
                    'terbooking' => (int) $row->terbooking,
                    'utilisasi_persen' => $row->total_slot > 0 ? round($row->terbooking / $row->total_slot * 100, 1) : 0.0,
                ])->all();
        }

        $anomali = Booking::with(['ruangan.gedung', 'prodi', 'user'])
            ->where(function ($q) {
                $q->where('is_dekanat_override', true)
                    ->orWhere('status', StatusBooking::CancelledByDekanat->value);
            })
            ->latest('updated_at')
            ->limit(5)
            ->get()
            ->map(fn (Booking $b) => [
                'id' => $b->id,
                'nama_kegiatan' => $b->nama_kegiatan,
                'ruangan' => $b->ruangan?->nama,
                'prodi' => $b->prodi?->nama,
                'tanggal' => $b->tanggal?->toDateString(),
                'status' => $b->status?->value,
                'is_dekanat_override' => $b->is_dekanat_override,
                'alasan' => $b->alasan_override ?? $b->alasan_pembatalan,
                'updated_at' => $b->updated_at?->toIso8601String(),
            ]);

        return ApiResponse::success([
            'stats' => $stats,
            'war' => $this->warInfo($active),
            'periode_aktif' => $active ? new PeriodeWarResource($active) : null,
            'per_jurusan' => $perJurusan,
            'top_ruangan' => $topRuangan,
            'utilisasi_gedung' => $utilisasiGedung,
            'anomali_terbaru' => $anomali,
            'server_time' => now()->toIso8601String(),
        ], 'OK');
    }

    private function warInfo(?PeriodeWar $active): array
    {
        if (! $active) {
            return [
                'status' => 'tidak_ada',
                'nama_periode' => null,
                'dalam_rentang_war' => false,
                'detik_tersisa' => 0,
                'hari_tersisa' => 0,
            ];
        }

        $now = now();
        if ($now->lt($active->tanggal_mulai_war)) {
            $status = 'belum_mulai';
            $seconds = (int) ceil($now->diffInSeconds($active->tanggal_mulai_war, false));
        } elseif ($now->gt($active->tanggal_akhir_war)) {
            $status = 'selesai';
            $seconds = 0;
        } else {
            $status = 'aktif';
            $seconds = max(0, (int) floor($now->diffInSeconds($active->tanggal_akhir_war, false)));
        }

        return [
            'status' => $status,
            'nama_periode' => $active->nama,
            'semester' => $active->semester?->value,
            'tahun_akademik' => $active->tahun_akademik,
            'tanggal_mulai_war' => $active->tanggal_mulai_war->toIso8601String(),
            'tanggal_akhir_war' => $active->tanggal_akhir_war->toIso8601String(),
            'dalam_rentang_war' => $status === 'aktif',
            'detik_tersisa' => $seconds,
            'hari_tersisa' => $seconds > 0 ? (int) ceil($seconds / 86400) : 0,
        ];
    }
}
