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

    public const MENIT_PER_SKS = 50;

    /**
     * Sesi kuliah tetap per hari. Satu booking = tepat satu sesi; 12.00-13.00 adalah isoma.
     */
    public const SESI = [
        ['kategori' => 'pagi', 'jam_mulai' => '07:30', 'jam_selesai' => '10:00', 'sks' => 3],
        ['kategori' => 'pagi', 'jam_mulai' => '10:00', 'jam_selesai' => '11:40', 'sks' => 2],
        ['kategori' => 'siang', 'jam_mulai' => '13:00', 'jam_selesai' => '15:30', 'sks' => 3],
        ['kategori' => 'siang', 'jam_mulai' => '15:30', 'jam_selesai' => '17:10', 'sks' => 2],
    ];

    /**
     * Sesi yang memuat rentang jam tertentu, atau null bila di luar sesi (mis. isoma).
     */
    public static function sesiUntuk(string $jamMulai, string $jamSelesai): ?array
    {
        foreach (self::SESI as $sesi) {
            if (substr($jamMulai, 0, 5) >= $sesi['jam_mulai'] && substr($jamSelesai, 0, 5) <= $sesi['jam_selesai']) {
                return $sesi;
            }
        }

        return null;
    }

    /**
     * Slot dasar 50 menit (1 SKS) penyusun setiap sesi.
     *
     * @return array<int, array{jam_mulai: string, jam_selesai: string}>
     */
    public function slotTimes(): array
    {
        $times = [];
        foreach (self::SESI as $sesi) {
            $mulai = $this->toMinutes($sesi['jam_mulai']);
            for ($i = 0; $i < $sesi['sks']; $i++) {
                $times[] = [
                    'jam_mulai' => $this->fromMinutes($mulai + $i * self::MENIT_PER_SKS),
                    'jam_selesai' => $this->fromMinutes($mulai + ($i + 1) * self::MENIT_PER_SKS),
                ];
            }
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
     * Generate 1 set jadwal mingguan kanonik (Senin–Sabtu) untuk 1 semester penuh.
     * Setiap booking berlaku tetap selama 1 semester (1 semester = 1 kali WAR).
     */
    public function generate(PeriodeWar $periode): int
    {
        return DB::transaction(function () use ($periode) {
            RoomSlot::where('periode_war_id', $periode->id)->delete();

            $times = $this->slotTimes();
            $totalPerHari = count($times);
            $rooms = Ruangan::where('is_active', true)->orderBy('id')->get(['id']);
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
        $rooms = Ruangan::where('is_active', true)->count();
        $jumlahHari = count($this->canonicalDayDates($periode));
        $sesiPerHari = count(self::SESI);

        return [
            'jumlah_hari' => $jumlahHari,
            'jumlah_ruangan' => $rooms,
            'sesi_per_hari' => $sesiPerHari,
            'sks_per_hari' => array_sum(array_column(self::SESI, 'sks')),
            'total_sesi' => $jumlahHari * $rooms * $sesiPerHari,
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
