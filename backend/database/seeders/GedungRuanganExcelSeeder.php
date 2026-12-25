<?php

namespace Database\Seeders;

use App\Models\Gedung;
use App\Models\Jurusan;
use App\Models\Ruangan;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use PhpOffice\PhpSpreadsheet\IOFactory;

class GedungRuanganExcelSeeder extends Seeder
{
    private const EXCLUDED_CODES = ['H21', 'H22', 'H23'];

    /**
     * Sebelum deduplikasi 59 baris; H21–H23 dikecualikan (3) dan duplikat TG.A.3.1 (1) dibuang
     * sesuai keputusan pemilik produk → total 55 ruangan unik.
     */
    private const EXPECTED_PER_JURUSAN = [
        'Teknik Kimia' => 7,
        'Teknik Mesin' => 7,
        'Arsitektur' => 6,
        'Teknik Sipil' => 14,
        'Teknik Elektro' => 5,
        'Teknik Geodesi dan Geomatika' => 6,
        'Teknik Geofisika' => 10,
    ];

    public function run(): void
    {
        // Hanya untuk instalasi baru: seeder dijalankan setiap container start, jadi data
        // yang sudah dikelola Dekanat tidak boleh ditimpa atau dimunculkan kembali.
        if (Ruangan::exists()) {
            return;
        }

        DB::transaction(fn () => $this->seedData());
    }

    private function seedData(): void
    {
        $path = database_path('seeders/data/Pendataan_Kelas_7_Jurusan_Fakultas_Teknik.xlsm');
        if (! is_file($path)) {
            $path = base_path('../Pendataan_Kelas_7_Jurusan_Fakultas_Teknik.xlsm');
        }
        if (! is_file($path)) {
            throw new \RuntimeException('File sumber data ruangan tidak ditemukan.');
        }

        $spreadsheet = IOFactory::load($path);
        $sheet = $spreadsheet->getSheetByName('Pendataan Kelas') ?? $spreadsheet->getActiveSheet();
        $rows = $sheet->rangeToArray('A8:Q66', null, true, false, false);

        $jurusanByName = $this->buildJurusanMap();
        $gedungMap = [];
        $seenCodes = [];
        $counts = [];
        $skipped = [];

        foreach ($rows as $index => $row) {
            $row = array_pad($row, 17, null);
            $data = array_combine(range('A', 'Q'), array_slice($row, 0, 17));

            $jurusanExcel = trim((string) ($data['B'] ?? ''));
            $namaRuang = trim((string) ($data['C'] ?? ''));
            if ($jurusanExcel === '' || $namaRuang === '') {
                continue;
            }

            $jurusanNama = $this->mapJurusanName($jurusanExcel);
            if (! isset($jurusanByName[$jurusanNama])) {
                $skipped[] = "{$namaRuang}: jurusan '{$jurusanExcel}' tidak dikenali";

                continue;
            }

            // Kode ruangan menggunakan nama kelas/ruang pada kolom C.
            $kode = $namaRuang;
            if (in_array($kode, self::EXCLUDED_CODES, true)) {
                $skipped[] = "{$kode}: dikecualikan (tidak valid)";

                continue;
            }
            if (isset($seenCodes[$kode])) {
                $skipped[] = "{$kode}: duplikat pada baris ".($index + 8);

                continue;
            }
            $seenCodes[$kode] = true;

            [$gedungNama, $lantai] = $this->parseGedungLantai((string) ($data['D'] ?? ''), $kode);
            $kodeGedung = $this->gedungKode($gedungNama);

            if (! isset($gedungMap[$kodeGedung])) {
                $gedungMap[$kodeGedung] = Gedung::updateOrCreate(['kode' => $kodeGedung], [
                    'nama' => $gedungNama,
                    'kode' => $kodeGedung,
                    'jurusan_id' => $this->gedungOwnerJurusanId($gedungNama, $jurusanByName),
                ]);
            }

            $catatan = trim((string) ($data['P'] ?? ''));
            if ($catatan === '' || $catatan === '-') {
                $catatan = null;
            }

            Ruangan::updateOrCreate(['kode' => $kode], [
                'nama' => $namaRuang,
                'kode' => $kode,
                'gedung_id' => $gedungMap[$kodeGedung]->id,
                'jurusan_id' => $jurusanByName[$jurusanNama]->id,
                'lantai' => $lantai,
                'kapasitas' => (int) round((float) ($data['E'] ?? 0)),
                'fasilitas' => [
                    'tv' => (int) round((float) ($data['F'] ?? 0)),
                    'papan_tulis' => (int) round((float) ($data['G'] ?? 0)),
                    'ac' => (int) round((float) ($data['H'] ?? 0)),
                    'proyektor' => (int) round((float) ($data['I'] ?? 0)),
                    'gorden_layar' => strtolower(trim((string) ($data['J'] ?? ''))) === 'ada',
                    'kursi_mahasiswa' => (int) round((float) ($data['K'] ?? 0)),
                    'meja_dosen' => (int) round((float) ($data['L'] ?? 0)),
                    'kipas_angin' => (int) round((float) ($data['M'] ?? 0)),
                    'jaringan_internet' => strtolower(trim((string) ($data['N'] ?? ''))) === 'ada',
                ],
                'kondisi' => $this->mapKondisi((string) ($data['O'] ?? 'Baik')),
                'is_active' => true,
                'catatan' => $catatan,
            ]);

            $counts[$jurusanNama] = ($counts[$jurusanNama] ?? 0) + 1;
        }

        $spreadsheet->disconnectWorksheets();

        foreach ($skipped as $note) {
            Log::info("[Seeder Ruangan] Dilewati: {$note}");
        }

        ksort($counts);
        $expected = self::EXPECTED_PER_JURUSAN;
        ksort($expected);

        if ($counts !== $expected) {
            throw new \RuntimeException(
                'Jumlah ruangan per jurusan tidak sesuai. Aktual: '.json_encode($counts).' Expected: '.json_encode($expected)
            );
        }

        Log::info('[Seeder Ruangan] Total ruangan valid: '.array_sum($counts).' ('.json_encode($counts).')');
    }

    private function buildJurusanMap(): array
    {
        $map = [];
        foreach (Jurusan::all() as $jurusan) {
            $map[$jurusan->nama] = $jurusan;
        }

        return $map;
    }

    private function mapJurusanName(string $excelName): string
    {
        return match ($excelName) {
            'Teknik Geodesi' => 'Teknik Geodesi dan Geomatika',
            default => $excelName,
        };
    }

    /**
     * @return array{0: string, 1: string}
     */
    private function parseGedungLantai(string $raw, string $kode): array
    {
        $raw = trim($raw);

        if (preg_match('~^(.*?)/Lantai\s*(.+)$~i', $raw, $m)) {
            return [trim($m[1]), trim($m[2])];
        }

        if (preg_match('~^Ruang Baja\s*(\d+)$~i', $raw, $m)) {
            return ['Ruang Baja', '1'];
        }

        return [$raw !== '' ? $raw : 'Gedung Lainnya', '-'];
    }

    private function gedungKode(string $nama): string
    {
        $map = [
            'Gedung L' => 'L',
            'Gedung H' => 'H',
            'Gedung B' => 'B',
            'Gedung E' => 'E',
            'Ruang Baja' => 'BAJA',
            'Gedung G' => 'G',
            'Gedung TG' => 'TG',
        ];

        return $map[$nama] ?? strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $nama));
    }

    private function gedungOwnerJurusanId(string $gedungNama, array $jurusanByName): ?int
    {
        $owner = match ($gedungNama) {
            'Gedung L' => 'Teknik Kimia',
            'Gedung B' => 'Arsitektur',
            'Gedung E', 'Ruang Baja' => 'Teknik Sipil',
            'Gedung TG' => 'Teknik Geofisika',
            // Gedung H dipakai bersama Teknik Mesin & Teknik Elektro; Gedung G dipakai Geodesi & Geofisika.
            // Kepemilikan ruangan tetap ditentukan oleh ruangan.jurusan_id.
            default => null,
        };

        return $owner ? $jurusanByName[$owner]->id : null;
    }

    private function mapKondisi(string $raw): string
    {
        $value = strtolower(trim($raw));

        return match (true) {
            str_contains($value, 'berat') => 'rusak_berat',
            str_contains($value, 'ringan') => 'rusak_ringan',
            default => 'baik',
        };
    }
}
