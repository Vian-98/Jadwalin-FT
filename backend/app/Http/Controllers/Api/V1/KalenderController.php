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
use App\Models\RoomQuotaOverride;
use App\Models\RoomSlot;
use App\Models\Ruangan;
use App\Services\ActivityLogService;
use App\Services\BookingQuotaValidator;
use App\Services\BookingService;
use App\Services\SlotGeneratorService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;

class KalenderController extends Controller
{
    public function __construct(
        private readonly SlotGeneratorService $slotGenerator,
        private readonly ActivityLogService $activityLog,
        private readonly BookingService $bookingService,
        private readonly BookingQuotaValidator $quotaValidator,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'periode_war_id' => ['nullable', 'integer', 'exists:periode_war,id'],
            'hari_ke' => ['nullable', 'integer', 'min:0', 'max:6'],
            'tanggal' => ['nullable', 'date'],
            'gedung_id' => ['nullable', 'integer'],
            'jurusan_id' => ['nullable', 'integer'],
            'ruangan_id' => ['nullable', 'integer'],
            'kapasitas_min' => ['nullable', 'integer'],
            'sesi' => ['nullable', Rule::in(['semua', 'pagi', 'siang', 'sore'])],
        ]);

        $periode = $this->resolvePeriode($request->integer('periode_war_id') ?: null);
        if (! $periode) {
            return ApiResponse::success([
                'periode' => null,
                'hari_ke' => 1,
                'hari_label' => 'Senin',
                'hari_operasional_list' => [],
                'max_start_time' => '17:00',
                'tanggal' => $request->input('tanggal'),
                'sesi' => $request->input('sesi', 'semua'),
                'times' => [],
                'rooms' => [],
                'slots' => [],
                'room_quotas' => (object) [],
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

        $roomsQuery = Ruangan::with(['gedung', 'jurusan'])->where('is_active', true);
        if ($request->filled('gedung_id')) {
            $roomsQuery->where('gedung_id', $request->integer('gedung_id'));
        }
        if ($request->filled('jurusan_id')) {
            $roomsQuery->where('jurusan_id', $request->integer('jurusan_id'));
        }
        if ($request->filled('ruangan_id')) {
            $roomsQuery->where('id', $request->integer('ruangan_id'));
        }
        if ($request->filled('kapasitas_min')) {
            $roomsQuery->where('kapasitas', '>=', $request->integer('kapasitas_min'));
        }
        $rooms = $roomsQuery->orderBy('gedung_id')->orderBy('nama')->get();

        $slotsQuery = RoomSlot::query()
            ->where('periode_war_id', $periode->id)
            ->where('hari_ke', $hariKe)
            ->whereIn('ruangan_id', $rooms->pluck('id'))
            ->with(['activeBookingSlot.booking.prodi']);

        $this->applySesiFilter($slotsQuery, $sesi);

        $slots = $slotsQuery
            ->orderBy('ruangan_id')
            ->orderBy('jam_mulai')
            ->get();

        $allTimes = collect($this->slotGenerator->slotTimes($periode));
        $filteredTimes = $allTimes->filter(fn ($t) => $this->timeMatchesSesi(substr($t['jam_mulai'], 0, 5), $sesi))
            ->map(fn ($t) => [
                'jam_mulai' => substr($t['jam_mulai'], 0, 5),
                'jam_selesai' => substr($t['jam_selesai'], 0, 5),
                'label' => substr($t['jam_mulai'], 0, 5).'–'.substr($t['jam_selesai'], 0, 5),
                'can_start' => substr($t['jam_mulai'], 0, 5) < '17:00',
            ])->values()->all();

        $roomQuotas = $this->quotaValidator->batchRoomDayQuotas($periode, $rooms, $tanggal);

        $hariOperasional = array_map('intval', $periode->hari_operasional ?? []);
        $isHariOperasional = in_array($hariKe, $hariOperasional, true);

        return ApiResponse::success([
            'periode' => new PeriodeWarResource($periode),
            'hari_ke' => $hariKe,
            'hari_label' => SlotGeneratorService::HARI_LABELS[$hariKe] ?? 'Senin',
            'hari_operasional_list' => $hariOperasionalList,
            'max_start_time' => '17:00',
            'tanggal' => $tanggal,
            'sesi' => $sesi,
            'is_hari_operasional' => $isHariOperasional,
            'times' => $filteredTimes,
            'rooms' => RuanganResource::collection($rooms)->resolve($request),
            'slots' => RoomSlotResource::collection($slots)->resolve($request),
            'room_quotas' => $roomQuotas === [] ? (object) [] : $roomQuotas,
        ]);
    }

    /**
     * Mode "Cari Cepat (Quick War)": temukan ruangan kosong & lolos validator kuota untuk durasi berurutan.
     */
    public function quickSearch(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'periode_war_id' => ['nullable', 'integer', 'exists:periode_war,id'],
            'hari_ke' => ['nullable', 'integer', 'min:0', 'max:6'],
            'tanggal' => ['nullable', 'date'],
            'jam_mulai' => ['required', 'date_format:H:i'],
            'jumlah_slot' => ['nullable', 'integer', 'min:1', 'max:6'],
            'kapasitas_min' => ['nullable', 'integer', 'min:1'],
            'jurusan_id' => ['nullable', 'integer'],
            'gedung_id' => ['nullable', 'integer'],
        ]);

        $periode = $this->resolvePeriode($request->integer('periode_war_id') ?: null);
        if (! $periode) {
            return ApiResponse::success([
                'periode' => null,
                'results' => [],
            ], 'Belum ada periode war aktif.');
        }

        if (isset($validated['hari_ke'])) {
            $hariKe = (int) $validated['hari_ke'];
            $tanggal = $this->slotGenerator->canonicalDateForDay($periode, $hariKe);
        } elseif (! empty($validated['tanggal'])) {
            $hariKe = Carbon::parse($validated['tanggal'])->dayOfWeek;
            $tanggal = $this->slotGenerator->canonicalDateForDay($periode, $hariKe);
        } else {
            $hariKe = 1;
            $tanggal = $this->slotGenerator->canonicalDateForDay($periode, 1);
        }

        $jamMulaiTarget = $validated['jam_mulai'].':00';
        $jumlahSlot = (int) ($validated['jumlah_slot'] ?? 1);

        // Aturan jam masuk maksimal: kelas tidak boleh dimulai pada atau setelah 17:00 WIB
        if ($jamMulaiTarget >= BookingService::MAX_START_TIME) {
            return ApiResponse::success([
                'periode' => new PeriodeWarResource($periode),
                'hari_ke' => $hariKe,
                'hari_label' => SlotGeneratorService::HARI_LABELS[$hariKe] ?? 'Senin',
                'tanggal' => $tanggal,
                'jam_mulai' => $validated['jam_mulai'],
                'jam_selesai' => null,
                'jumlah_slot' => $jumlahSlot,
                'results' => [],
            ], 'Jam masuk kelas tidak boleh pada atau setelah pukul 17.00 WIB.');
        }

        $allTimes = $this->slotGenerator->slotTimes($periode);
        $startIndex = null;
        foreach ($allTimes as $idx => $t) {
            if ($t['jam_mulai'] === $jamMulaiTarget) {
                $startIndex = $idx;
                break;
            }
        }

        if ($startIndex === null || $startIndex + $jumlahSlot > count($allTimes)) {
            return ApiResponse::success([
                'periode' => new PeriodeWarResource($periode),
                'tanggal' => $tanggal,
                'jam_mulai' => $validated['jam_mulai'],
                'jam_selesai' => null,
                'jumlah_slot' => $jumlahSlot,
                'results' => [],
            ], 'Rentang jam melebihi jam operasional.');
        }

        $neededTimes = array_slice($allTimes, $startIndex, $jumlahSlot);
        $neededJamMulai = array_column($neededTimes, 'jam_mulai');
        $jamSelesaiTarget = substr($neededTimes[$jumlahSlot - 1]['jam_selesai'], 0, 5);

        $roomsQuery = Ruangan::with(['gedung', 'jurusan'])->where('is_active', true);
        if (! empty($validated['kapasitas_min'])) {
            $roomsQuery->where('kapasitas', '>=', (int) $validated['kapasitas_min']);
        }
        if (! empty($validated['jurusan_id'])) {
            $roomsQuery->where('jurusan_id', (int) $validated['jurusan_id']);
        }
        if (! empty($validated['gedung_id'])) {
            $roomsQuery->where('gedung_id', (int) $validated['gedung_id']);
        }
        $rooms = $roomsQuery->orderBy('kapasitas')->orderBy('nama')->get();

        $slots = RoomSlot::where('periode_war_id', $periode->id)
            ->where('hari_ke', $hariKe)
            ->whereIn('ruangan_id', $rooms->pluck('id'))
            ->whereIn('jam_mulai', $neededJamMulai)
            ->where('status', StatusSlot::Tersedia->value)
            ->orderBy('jam_mulai')
            ->get()
            ->groupBy('ruangan_id');

        $quotas = $this->quotaValidator->batchRoomDayQuotas($periode, $rooms, $tanggal);
        $user = $request->user();
        $isDekanat = $user?->isDekanat() ?? false;
        $userJurusanId = $user?->prodi?->jurusan_id ? (int) $user->prodi->jurusan_id : null;

        $results = [];
        foreach ($rooms as $room) {
            $roomSlots = $slots->get($room->id);
            if (! $roomSlots || $roomSlots->count() !== $jumlahSlot) {
                continue;
            }

            $quota = $quotas[$room->id] ?? null;
            $isOwnerRoom = $userJurusanId !== null && (int) $room->jurusan_id === $userJurusanId;
            $eligible = true;
            $ineligibleReason = null;

            if (! $isDekanat && ! $isOwnerRoom && $quota && ! $quota['is_open_overflow']) {
                if ($quota['used_external'] + $jumlahSlot > $quota['max_external']) {
                    $eligible = false;
                    $sisa = max(0, $quota['max_external'] - $quota['used_external']);
                    $ineligibleReason = $sisa === 0
                        ? 'Kuota 50% prodi luar sudah penuh'
                        : "Sisa kuota prodi luar tinggal {$sisa} slot";
                }
            }

            $results[] = [
                'ruangan' => (new RuanganResource($room))->resolve($request),
                'slot_ids' => $roomSlots->pluck('id')->map(fn ($id) => (int) $id)->values()->all(),
                'tanggal' => $tanggal,
                'jam_mulai' => $validated['jam_mulai'],
                'jam_selesai' => $jamSelesaiTarget,
                'jumlah_slot' => $jumlahSlot,
                'is_owner_room' => $isOwnerRoom,
                'eligible' => $eligible,
                'ineligible_reason' => $ineligibleReason,
                'quota' => $quota,
            ];
        }

        // Urutkan: eligible dulu, lalu ruangan jurusan sendiri dulu, lalu kapasitas
        usort($results, function ($a, $b) {
            if ($a['eligible'] !== $b['eligible']) {
                return $a['eligible'] ? -1 : 1;
            }
            if ($a['is_owner_room'] !== $b['is_owner_room']) {
                return $a['is_owner_room'] ? -1 : 1;
            }

            return ($a['ruangan']['kapasitas'] ?? 0) <=> ($b['ruangan']['kapasitas'] ?? 0);
        });

        return ApiResponse::success([
            'periode' => new PeriodeWarResource($periode),
            'hari_ke' => $hariKe,
            'hari_label' => SlotGeneratorService::HARI_LABELS[$hariKe] ?? 'Senin',
            'tanggal' => $tanggal,
            'jam_mulai' => $validated['jam_mulai'],
            'jam_selesai' => $jamSelesaiTarget,
            'jumlah_slot' => $jumlahSlot,
            'results' => $results,
        ]);
    }

    /**
     * Dekanat: Buka/tutup akses penuh (overflow > 50%) untuk prodi luar pada ruangan tertentu.
     */
    public function toggleRoomOverflow(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'periode_war_id' => ['nullable', 'integer', 'exists:periode_war,id'],
            'tanggal' => ['nullable', 'date'],
            'is_open_overflow' => ['required', 'boolean'],
            'alasan' => ['required', 'string', 'max:500'],
        ]);

        $ruangan = Ruangan::with('jurusan')->findOrFail($id);
        $periode = $this->resolvePeriode($validated['periode_war_id'] ?? null);
        if (! $periode) {
            throw new ApiException('PERIODE_NOT_FOUND', 'Belum ada periode war aktif.', null, 404);
        }

        $tanggal = isset($validated['tanggal'])
            ? Carbon::parse($validated['tanggal'])->toDateString()
            : null;

        $overrideQuery = RoomQuotaOverride::where('periode_war_id', $periode->id)
            ->where('ruangan_id', $ruangan->id);

        if ($tanggal === null) {
            $overrideQuery->whereNull('tanggal');
        } else {
            $overrideQuery->whereDate('tanggal', $tanggal);
        }

        $override = $overrideQuery->first();
        if ($override) {
            $override->update([
                'is_open_overflow' => (bool) $validated['is_open_overflow'],
                'alasan' => trim($validated['alasan']),
                'created_by' => $request->user()->id,
            ]);
        } else {
            $override = RoomQuotaOverride::create([
                'periode_war_id' => $periode->id,
                'ruangan_id' => $ruangan->id,
                'tanggal' => $tanggal,
                'is_open_overflow' => (bool) $validated['is_open_overflow'],
                'alasan' => trim($validated['alasan']),
                'created_by' => $request->user()->id,
            ]);
        }

        $this->bookingService->bumpPublicScheduleVersion();
        $this->activityLog->log('room_quota.overflow_updated', 'room_quota_overrides', $override->id, [
            'periode_war_id' => $periode->id,
            'ruangan_id' => $ruangan->id,
            'ruangan_nama' => $ruangan->nama,
            'tanggal' => $tanggal,
            'is_open_overflow' => $override->is_open_overflow,
            'alasan' => $override->alasan,
        ]);

        $quota = $tanggal
            ? $this->quotaValidator->getRoomDayQuota($periode, $ruangan, $tanggal)
            : null;

        $pesan = $override->is_open_overflow
            ? "Ruangan {$ruangan->nama} berhasil dibuka penuh untuk prodi luar."
            : "Batas kuota 50% ruangan {$ruangan->nama} dikembalikan ke mode normal.";

        return ApiResponse::success([
            'override' => $override,
            'quota' => $quota,
        ], $pesan);
    }

    public function ruanganSlots(Request $request, int $id): JsonResponse
    {
        $request->validate([
            'periode_war_id' => ['nullable', 'integer', 'exists:periode_war,id'],
            'tanggal_mulai' => ['nullable', 'date'],
            'tanggal_selesai' => ['nullable', 'date'],
        ]);

        $ruangan = Ruangan::with(['gedung', 'jurusan'])->findOrFail($id);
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

        if ($slot->status === StatusSlot::Terbooking) {
            throw new ApiException('SLOT_BOOKED', 'Slot yang sudah terbooking tidak dapat diubah manual. Batalkan atau pindahkan booking terlebih dahulu.', null, 409);
        }

        $data = $request->validated();
        if ($data === []) {
            throw new ApiException('NO_CHANGES', 'Tidak ada perubahan yang dikirim.', null, 422);
        }

        $before = [
            'status' => $slot->status?->value,
        ];
        $slot->update([
            'status' => $data['status'] ?? $slot->status?->value,
            'reserved_for_jurusan_id' => null,
        ]);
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

    private function applySesiFilter($query, string $sesi): void
    {
        match ($sesi) {
            'pagi' => $query->where('jam_mulai', '<', '12:30:00'),
            'siang' => $query->where('jam_mulai', '>=', '12:30:00')->where('jam_mulai', '<', '16:40:00'),
            'sore' => $query->where('jam_mulai', '>=', '16:40:00'),
            default => null,
        };
    }

    private function timeMatchesSesi(string $jamMulai, string $sesi): bool
    {
        return match ($sesi) {
            'pagi' => $jamMulai < '12:30',
            'siang' => $jamMulai >= '12:30' && $jamMulai < '16:40',
            'sore' => $jamMulai >= '16:40',
            default => true,
        };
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
