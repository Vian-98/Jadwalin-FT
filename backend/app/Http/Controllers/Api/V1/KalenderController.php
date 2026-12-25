<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\StatusPeriodeWar;
use App\Enums\StatusSlot;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\RoomSlotUpdateRequest;
use App\Http\Resources\PeriodeWarResource;
use App\Http\Resources\RoomSlotResource;
use App\Http\Resources\RuanganResource;
use App\Models\PeriodeWar;
use App\Models\RoomSlot;
use App\Models\Ruangan;
use App\Services\ActivityLogService;
use App\Services\BookingService;
use App\Services\SlotGeneratorService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class KalenderController extends Controller
{
    public function __construct(
        private readonly SlotGeneratorService $slotGenerator,
        private readonly ActivityLogService $activityLog,
        private readonly BookingService $bookingService,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'periode_war_id' => ['nullable', 'integer', 'exists:periode_war,id'],
            'hari_ke' => ['nullable', 'integer', 'min:0', 'max:6'],
            'tanggal' => ['nullable', 'date'],
            'gedung_id' => ['nullable', 'integer'],
            'ruangan_id' => ['nullable', 'integer'],
            'jumlah_mahasiswa' => ['nullable', 'integer', 'min:1'],
            'sesi' => ['nullable', Rule::in(['semua', 'pagi', 'siang'])],
        ]);

        $periode = $this->resolvePeriode($request->integer('periode_war_id') ?: null);
        if (! $periode) {
            return ApiResponse::success([
                'periode' => null,
                'hari_ke' => 1,
                'hari_label' => 'Senin',
                'hari_operasional_list' => [],
                'tanggal' => $request->input('tanggal'),
                'sesi' => $request->input('sesi', 'semua'),
                'times' => [],
                'rooms' => [],
                'slots' => [],
                'is_hari_operasional' => false,
            ], 'Belum ada periode war.');
        }

        $dayMap = $this->slotGenerator->canonicalDayDates($periode);
        $hariOperasionalList = [];
        foreach ($dayMap as $h => $tgl) {
            $hariOperasionalList[] = [
                'hari_ke' => $h,
                'label' => SlotGeneratorService::HARI_LABELS[$h] ?? 'Senin',
                'tanggal' => $tgl,
            ];
        }

        if ($request->filled('hari_ke')) {
            $hariKe = $request->integer('hari_ke');
            $tanggal = $this->slotGenerator->canonicalDateForDay($periode, $hariKe);
        } elseif ($request->filled('tanggal')) {
            $parsed = Carbon::parse((string) $request->input('tanggal'));
            $hariKe = $parsed->dayOfWeek; // 0=Minggu, 1=Senin..6=Sabtu
            $tanggal = $this->slotGenerator->canonicalDateForDay($periode, $hariKe);
        } else {
            $hariKe = array_key_first($dayMap) ?? 1;
            $tanggal = $dayMap[$hariKe] ?? $this->defaultTanggal($periode);
        }

        $sesi = (string) $request->input('sesi', 'semua');

        $roomsQuery = Ruangan::with('gedung')->where('is_active', true);
        if ($request->filled('gedung_id')) {
            $roomsQuery->where('gedung_id', $request->integer('gedung_id'));
        }
        if ($request->filled('ruangan_id')) {
            $roomsQuery->where('id', $request->integer('ruangan_id'));
        }
        if ($request->filled('jumlah_mahasiswa')) {
            $jumlah = $request->integer('jumlah_mahasiswa');
            $roomsQuery->where('kapasitas', '>=', $jumlah)->where('minimal_mahasiswa', '<=', $jumlah);
        }
        $rooms = $roomsQuery->orderBy('gedung_id')->orderBy('lantai')->orderBy('nama')->get();

        $sesiList = array_values(array_filter(
            SlotGeneratorService::SESI,
            fn ($s) => $sesi === 'semua' || $s['kategori'] === $sesi,
        ));

        $slots = RoomSlot::query()
            ->where('periode_war_id', $periode->id)
            ->where('hari_ke', $hariKe)
            ->whereIn('ruangan_id', $rooms->pluck('id'))
            ->with(['activeBookingSlot.booking.prodi'])
            ->orderBy('ruangan_id')
            ->orderBy('jam_mulai')
            ->get()
            ->filter(fn (RoomSlot $s) => in_array(SlotGeneratorService::sesiUntuk($s->jam_mulai, $s->jam_selesai), $sesiList, true));

        $hariOperasional = array_map('intval', $periode->hari_operasional ?? []);
        $isHariOperasional = in_array($hariKe, $hariOperasional, true);

        return ApiResponse::success([
            'periode' => new PeriodeWarResource($periode),
            'hari_ke' => $hariKe,
            'hari_label' => SlotGeneratorService::HARI_LABELS[$hariKe] ?? 'Senin',
            'hari_operasional_list' => $hariOperasionalList,
            'tanggal' => $tanggal,
            'sesi' => $sesi,
            'is_hari_operasional' => $isHariOperasional,
            'times' => $sesiList,
            'rooms' => RuanganResource::collection($rooms)->resolve($request),
            'slots' => $this->sesiCells($slots, $request),
        ]);
    }

    /**
     * Gabungkan slot 50 menit menjadi satu sel per ruangan per sesi.
     */
    private function sesiCells(Collection $slots, Request $request): array
    {
        return $slots
            ->groupBy(fn (RoomSlot $s) => $s->ruangan_id.'|'.SlotGeneratorService::sesiUntuk($s->jam_mulai, $s->jam_selesai)['jam_mulai'])
            ->map(function (Collection $group) use ($request) {
                $sesi = SlotGeneratorService::sesiUntuk($group->first()->jam_mulai, $group->first()->jam_selesai);
                $wakil = $group->firstWhere('status', StatusSlot::Terbooking)
                    ?? $group->firstWhere('status', StatusSlot::Ditutup)
                    ?? $group->first();
                $sel = (new RoomSlotResource($wakil))->resolve($request);

                return array_merge($sel, [
                    'id' => $group->first()->id,
                    'slot_ids' => $group->pluck('id')->values()->all(),
                    'jam_mulai' => $sesi['jam_mulai'],
                    'jam_selesai' => $sesi['jam_selesai'],
                    'sks' => $sesi['sks'],
                    // Periode lama (pola 14 slot) tidak memuat sesi siang secara utuh.
                    'can_book' => $sel['can_book'] && $group->count() === $sesi['sks'],
                ]);
            })
            ->values()
            ->all();
    }

    public function ruanganSlots(Request $request, int $id): JsonResponse
    {
        $request->validate([
            'periode_war_id' => ['nullable', 'integer', 'exists:periode_war,id'],
            'tanggal_mulai' => ['nullable', 'date'],
            'tanggal_selesai' => ['nullable', 'date'],
        ]);

        $ruangan = Ruangan::with('gedung')->findOrFail($id);
        $periode = $this->resolvePeriode($request->integer('periode_war_id') ?: null);

        $mulai = $request->filled('tanggal_mulai')
            ? Carbon::parse((string) $request->input('tanggal_mulai'))->toDateString()
            : ($periode ? $this->defaultTanggal($periode) : now()->toDateString());
        $selesai = $request->filled('tanggal_selesai')
            ? Carbon::parse((string) $request->input('tanggal_selesai'))->toDateString()
            : Carbon::parse($mulai)->addDays(6)->toDateString();

        $slots = collect();
        if ($periode) {
            $slots = RoomSlot::query()
                ->where('periode_war_id', $periode->id)
                ->where('ruangan_id', $ruangan->id)
                ->whereBetween('tanggal', [$mulai, $selesai])
                ->with(['activeBookingSlot.booking.prodi'])
                ->orderBy('tanggal')
                ->orderBy('jam_mulai')
                ->get();
        }

        return ApiResponse::success([
            'periode' => $periode ? new PeriodeWarResource($periode) : null,
            'ruangan' => new RuanganResource($ruangan),
            'tanggal_mulai' => $mulai,
            'tanggal_selesai' => $selesai,
            'slots' => RoomSlotResource::collection($slots)->resolve($request),
        ]);
    }

    public function updateSlot(RoomSlotUpdateRequest $request, int $id): JsonResponse
    {
        $slot = RoomSlot::with('ruangan')->findOrFail($id);

        // Buka/tutup berlaku untuk seluruh sesi yang memuat slot ini.
        $sesi = SlotGeneratorService::sesiUntuk($slot->jam_mulai, $slot->jam_selesai);
        $status = $request->validated('status');
        $before = ['status' => $slot->status?->value];

        DB::transaction(function () use ($slot, $sesi, $status) {
            $slots = RoomSlot::where('periode_war_id', $slot->periode_war_id)
                ->where('ruangan_id', $slot->ruangan_id)
                ->where('hari_ke', $slot->hari_ke)
                ->when(
                    $sesi,
                    fn ($q) => $q->where('jam_mulai', '>=', $sesi['jam_mulai'].':00')->where('jam_selesai', '<=', $sesi['jam_selesai'].':00'),
                    fn ($q) => $q->whereKey($slot->id),
                )
                ->orderBy('id')->lockForUpdate()->get();

            if ($slots->contains('status', StatusSlot::Terbooking)) {
                throw new ApiException('SLOT_BOOKED', 'Sesi yang sudah terbooking tidak dapat diubah manual. Batalkan atau pindahkan booking terlebih dahulu.', null, 409);
            }
            RoomSlot::whereKey($slots->modelKeys())->update(['status' => $status]);
        });
        $slot->refresh();

        $this->bookingService->bumpPublicScheduleVersion();
        $this->activityLog->log('room_slot.override', 'room_slots', $slot->id, [
            'before' => $before,
            'after' => [
                'status' => $slot->status?->value,
            ],
            'ruangan_id' => $slot->ruangan_id,
            'tanggal' => $slot->tanggal?->toDateString(),
            'jam_mulai' => $slot->jam_mulai,
        ]);

        return ApiResponse::success(new RoomSlotResource($slot), 'Slot berhasil diperbarui.');
    }

    private function resolvePeriode(?int $periodeId): ?PeriodeWar
    {
        if ($periodeId) {
            return PeriodeWar::find($periodeId);
        }

        return PeriodeWar::where('status', StatusPeriodeWar::Aktif->value)->latest('id')->first()
            ?? PeriodeWar::latest('id')->first();
    }

    private function defaultTanggal(PeriodeWar $periode): string
    {
        $today = now()->toDateString();
        $mulai = $periode->tanggal_berlaku_mulai->toDateString();
        $akhir = $periode->tanggal_berlaku_akhir->toDateString();

        if ($today >= $mulai && $today <= $akhir) {
            return $today;
        }

        return $mulai;
    }
}
