<?php

namespace App\Services;

use App\Enums\StatusBooking;
use App\Enums\StatusSlot;
use App\Exceptions\QuotaExternalExceededException;
use App\Models\Booking;
use App\Models\PeriodeWar;
use App\Models\Prodi;
use App\Models\RoomQuotaOverride;
use App\Models\RoomSlot;
use App\Models\Ruangan;
use Illuminate\Support\Collection;

class BookingQuotaValidator
{
    /**
     * Hitung ringkasan kuota 50% (Kombo Opsi A + Katup Pembuka Sisa) untuk 1 ruangan pada 1 tanggal.
     *
     * @return array{
     *   total_slot: int,
     *   persentase_lock: int,
     *   max_external: int,
     *   used_external: int,
     *   used_owner: int,
     *   remaining_external: int,
     *   is_cutoff_passed: bool,
     *   is_manual_override: bool,
     *   is_open_overflow: bool,
     *   is_external_full: bool
     * }
     */
    public function getRoomDayQuota(
        PeriodeWar $periode,
        Ruangan $ruangan,
        string $tanggal,
        ?int $totalOperationalSlots = null,
        ?int $usedExternalSlots = null,
        ?int $usedOwnerSlots = null,
        ?bool $isManualOverride = null,
    ): array {
        $totalSlot = $totalOperationalSlots ?? RoomSlot::where('periode_war_id', $periode->id)
            ->where('ruangan_id', $ruangan->id)
            ->whereDate('tanggal', $tanggal)
            ->where('status', '!=', StatusSlot::Ditutup->value)
            ->count();

        if ($usedExternalSlots === null || $usedOwnerSlots === null) {
            $counts = Booking::where('periode_war_id', $periode->id)
                ->where('ruangan_id', $ruangan->id)
                ->whereDate('tanggal', $tanggal)
                ->where('status', StatusBooking::Confirmed->value)
                ->selectRaw('
                    COALESCE(SUM(CASE WHEN is_external_jurusan THEN jumlah_slot ELSE 0 END), 0) AS used_external,
                    COALESCE(SUM(CASE WHEN NOT is_external_jurusan THEN jumlah_slot ELSE 0 END), 0) AS used_owner
                ')
                ->first();

            $usedExternalSlots = (int) ($counts->used_external ?? 0);
            $usedOwnerSlots = (int) ($counts->used_owner ?? 0);
        }

        if ($isManualOverride === null) {
            $isManualOverride = RoomQuotaOverride::where('periode_war_id', $periode->id)
                ->where('ruangan_id', $ruangan->id)
                ->where('is_open_overflow', true)
                ->where(function ($q) use ($tanggal) {
                    $q->whereNull('tanggal')->orWhereDate('tanggal', $tanggal);
                })
                ->exists();
        }

        $persentaseLock = max(0, min(100, (int) $periode->persentase_lock));
        $maxExternal = intdiv($totalSlot * (100 - $persentaseLock), 100);
        $isCutoffPassed = $periode->isPriorityCutoffPassed();
        $isOpenOverflow = $isCutoffPassed || $isManualOverride;

        $totalEmpty = max(0, $totalSlot - $usedExternalSlots - $usedOwnerSlots);
        $remainingExternal = $isOpenOverflow
            ? $totalEmpty
            : min($totalEmpty, max(0, $maxExternal - $usedExternalSlots));

        $isExternalFull = ! $isOpenOverflow && $usedExternalSlots >= $maxExternal;

        return [
            'total_slot' => $totalSlot,
            'persentase_lock' => $persentaseLock,
            'max_external' => $maxExternal,
            'used_external' => $usedExternalSlots,
            'used_owner' => $usedOwnerSlots,
            'remaining_external' => $remainingExternal,
            'is_cutoff_passed' => $isCutoffPassed,
            'is_manual_override' => $isManualOverride,
            'is_open_overflow' => $isOpenOverflow,
            'is_external_full' => $isExternalFull,
        ];
    }

    /**
     * Hitung kuota secara batch (2 query agregasi) untuk daftar ruangan pada satu tanggal.
     *
     * @param  Collection<int, Ruangan>  $rooms
     * @return array<int, array<string, mixed>>
     */
    public function batchRoomDayQuotas(PeriodeWar $periode, Collection $rooms, string $tanggal): array
    {
        $roomIds = $rooms->pluck('id')->all();
        if ($roomIds === []) {
            return [];
        }

        $slotTotals = RoomSlot::where('periode_war_id', $periode->id)
            ->whereDate('tanggal', $tanggal)
            ->whereIn('ruangan_id', $roomIds)
            ->where('status', '!=', StatusSlot::Ditutup->value)
            ->selectRaw('ruangan_id, COUNT(*) AS total_slot')
            ->groupBy('ruangan_id')
            ->pluck('total_slot', 'ruangan_id')
            ->map(fn ($v) => (int) $v)
            ->all();

        $bookingTotals = Booking::where('periode_war_id', $periode->id)
            ->whereDate('tanggal', $tanggal)
            ->whereIn('ruangan_id', $roomIds)
            ->where('status', StatusBooking::Confirmed->value)
            ->selectRaw('
                ruangan_id,
                COALESCE(SUM(CASE WHEN is_external_jurusan THEN jumlah_slot ELSE 0 END), 0) AS used_external,
                COALESCE(SUM(CASE WHEN NOT is_external_jurusan THEN jumlah_slot ELSE 0 END), 0) AS used_owner
            ')
            ->groupBy('ruangan_id')
            ->get()
            ->keyBy('ruangan_id');

        $overrides = RoomQuotaOverride::where('periode_war_id', $periode->id)
            ->whereIn('ruangan_id', $roomIds)
            ->where('is_open_overflow', true)
            ->where(function ($q) use ($tanggal) {
                $q->whereNull('tanggal')->orWhereDate('tanggal', $tanggal);
            })
            ->pluck('ruangan_id')
            ->unique()
            ->flip()
            ->all();

        $result = [];
        foreach ($rooms as $room) {
            $bt = $bookingTotals->get($room->id);
            $result[$room->id] = $this->getRoomDayQuota(
                $periode,
                $room,
                $tanggal,
                $slotTotals[$room->id] ?? 0,
                $bt ? (int) $bt->used_external : 0,
                $bt ? (int) $bt->used_owner : 0,
                isset($overrides[$room->id]),
            );
        }

        return $result;
    }

    /**
     * Validasi atomik (dipanggil di dalam DB::transaction setelah Ruangan::lockForUpdate).
     */
    public function assertExternalQuotaAllowed(
        PeriodeWar $periode,
        Ruangan $ruangan,
        Prodi $prodi,
        string $tanggal,
        int $requestedSlots,
    ): void {
        if ((int) $prodi->jurusan_id === (int) $ruangan->jurusan_id) {
            return;
        }

        $quota = $this->getRoomDayQuota($periode, $ruangan, $tanggal);
        if ($quota['is_open_overflow']) {
            return;
        }

        if ($quota['used_external'] + $requestedSlots > $quota['max_external']) {
            $ownerName = $ruangan->jurusan?->nama_singkat ?? $ruangan->jurusan?->nama ?? 'jurusan pemilik';
            $sisa = max(0, $quota['max_external'] - $quota['used_external']);
            $pesan = $sisa === 0
                ? "Batas kuota prodi luar ({$quota['max_external']} slot) untuk ruangan {$ruangan->nama} pada tanggal ini sudah penuh. Sisa slot dicadangkan untuk {$ownerName}."
                : "Permintaan {$requestedSlots} slot melebihi sisa kuota prodi luar ({$sisa} slot tersisa dari maks {$quota['max_external']} slot) untuk ruangan {$ruangan->nama}.";

            throw new QuotaExternalExceededException($pesan, [
                'ruangan_id' => $ruangan->id,
                'ruangan_nama' => $ruangan->nama,
                'owner_jurusan' => $ownerName,
                'used_external' => $quota['used_external'],
                'max_external' => $quota['max_external'],
                'remaining_external' => $sisa,
                'requested_slots' => $requestedSlots,
            ]);
        }
    }
}
