<?php

namespace App\Services;

use App\Models\PeriodeWar;
use App\Models\RoomSlot;
use App\Models\Ruangan;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class SlotGeneratorService
{
    public const HARI_LABELS = [
        1 => 'Senin',
        2 => 'Selasa',
        3 => 'Rabu',
        4 => 'Kamis',
        5 => 'Jumat',
        6 => 'Sabtu',
        0 => 'Minggu',
    ];

    /**
     * Bangun daftar jam slot (50 menit, tanpa jeda) dari jam mulai s.d. jam akhir operasional.
     *
     * @return array<int, array{jam_mulai: string, jam_selesai: string}>
     */
    public function slotTimes(PeriodeWar $periode): array
    {
        $start = $this->toMinutes((string) $periode->jam_mulai_operasional);
        $end = $this->toMinutes((string) $periode->jam_akhir_operasional);
        $duration = max(1, (int) $periode->durasi_slot_menit);

        $times = [];
        for ($m = $start; $m + $duration <= $end; $m += $duration) {
            $times[] = [
                'jam_mulai' => $this->fromMinutes($m),
                'jam_selesai' => $this->fromMinutes($m + $duration),
            ];
        }

        return $times;
    }

    /**
     * Kembalikan peta hari operasional kanonik untuk 1 semester (1 hari = 1 tanggal kanonik pada minggu pertama periode).
     *
     * @return array<int, string> map [hari_ke (1..6) => 'YYYY-MM-DD']
     */
    public function canonicalDayDates(PeriodeWar $periode): array
    {
        $hariOperasional = array_map('intval', $periode->hari_operasional ?? [1, 2, 3, 4, 5, 6]);
        // Normalize ISO day: Senin=1..Sabtu=6 (0=Minggu jika diaktifkan)
        $baseMonday = Carbon::parse($periode->tanggal_berlaku_mulai)->startOfWeek(Carbon::MONDAY);

        $map = [];
        foreach ([1, 2, 3, 4, 5, 6, 0] as $day) {
            if (! in_array($day, $hariOperasional, true)) {
                continue;
            }
            $offset = $day === 0 ? 6 : $day - 1;
            $map[$day] = $baseMonday->copy()->addDays($offset)->toDateString();
        }

        return $map;
    }

    /**
     * Tanggal kanonik untuk hari_ke tertentu (1=Senin .. 6=Sabtu).
     */
    public function canonicalDateForDay(PeriodeWar $periode, int $hariKe): string
    {
        $map = $this->canonicalDayDates($periode);
        if (isset($map[$hariKe])) {
            return $map[$hariKe];
        }

        $baseMonday = Carbon::parse($periode->tanggal_berlaku_mulai)->startOfWeek(Carbon::MONDAY);
        $offset = $hariKe === 0 ? 6 : max(0, $hariKe - 1);

        return $baseMonday->copy()->addDays($offset)->toDateString();
    }

    /**
     * Pola reserved (dipertahankan untuk kompatibilitas unit test helper).
     *
     * @return array<int, int>
     */
    public function reservedPattern(int $total, int $reservedCount): array
    {
        $reservedCount = max(0, min($total, $reservedCount));
        $pattern = [];
        for ($i = 0; $i < $total; $i++) {
            $pattern[$i] = intdiv(($i + 1) * $reservedCount, $total) > intdiv($i * $reservedCount, $total) ? 1 : 0;
        }

        return $pattern;
    }

    /**
     * Generate 1 set jadwal mingguan kanonik (Senin–Sabtu) untuk 1 semester penuh.
     * Setiap booking berlaku tetap selama 1 semester (1 semester = 1 kali WAR).
     */
    public function generate(PeriodeWar $periode): int
    {
        return DB::transaction(function () use ($periode) {
            RoomSlot::where('periode_war_id', $periode->id)->delete();

            $times = $this->slotTimes($periode);
            $totalPerHari = count($times);
            $rooms = Ruangan::where('is_active', true)->orderBy('id')->get(['id', 'jurusan_id']);
            $dayDateMap = $this->canonicalDayDates($periode);

            if ($rooms->isEmpty() || $totalPerHari === 0 || $dayDateMap === []) {
                return 0;
            }

            $now = now();
            $rows = [];
            $total = 0;

            foreach ($dayDateMap as $hariKe => $tanggalKanonik) {
                foreach ($rooms as $room) {
                    foreach ($times as $time) {
                        $rows[] = [
                            'ruangan_id' => $room->id,
                            'periode_war_id' => $periode->id,
                            'hari_ke' => $hariKe,
                            'tanggal' => $tanggalKanonik,
                            'jam_mulai' => $time['jam_mulai'],
                            'jam_selesai' => $time['jam_selesai'],
                            'reserved_for_jurusan_id' => null,
                            'status' => 'tersedia',
                            'created_at' => $now,
                            'updated_at' => $now,
                        ];

                        if (count($rows) >= 1000) {
                            RoomSlot::insert($rows);
                            $total += count($rows);
                            $rows = [];
                        }
                    }
                }
            }

            if ($rows !== []) {
                RoomSlot::insert($rows);
                $total += count($rows);
            }

            return $total;
        });
    }

    /**
     * Perkiraan jumlah slot mingguan tetap untuk 1 semester.
     */
    public function preview(PeriodeWar $periode): array
    {
        $times = $this->slotTimes($periode);
        $rooms = Ruangan::where('is_active', true)->count();
        $jumlahHari = count($this->canonicalDayDates($periode));
        $slotPerHari = count($times);
        $persentaseLock = max(0, min(100, (int) $periode->persentase_lock));

        return [
            'jumlah_hari' => $jumlahHari,
            'jumlah_ruangan' => $rooms,
            'slot_per_hari' => $slotPerHari,
            'total_slot' => $jumlahHari * $rooms * $slotPerHari,
            'slot_reserved_per_ruangan_per_hari' => intdiv($slotPerHari * $persentaseLock, 100),
            'kuota_maks_luar_per_ruangan_per_hari' => intdiv($slotPerHari * (100 - $persentaseLock), 100),
        ];
    }

    private function toMinutes(string $time): int
    {
        [$h, $m] = array_map('intval', explode(':', $time));

        return $h * 60 + $m;
    }

    private function fromMinutes(int $minutes): string
    {
        return sprintf('%02d:%02d:00', intdiv($minutes, 60), $minutes % 60);
    }
}
