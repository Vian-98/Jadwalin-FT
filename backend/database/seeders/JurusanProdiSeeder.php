<?php

namespace Database\Seeders;

use App\Models\Jurusan;
use App\Models\Prodi;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class JurusanProdiSeeder extends Seeder
{
    public function run(): void
    {
        // Hanya untuk instalasi baru: seeder dijalankan setiap container start, jadi data
        // yang sudah dikelola Dekanat tidak boleh ditimpa atau dimunculkan kembali.
        if (Jurusan::exists() || Prodi::exists()) {
            return;
        }

        DB::transaction(fn () => $this->seedData());
    }

    private function seedData(): void
    {
        $jurusanData = [
            ['kode' => 'TE', 'nama' => 'Teknik Elektro', 'nama_singkat' => 'Teknik Elektro', 'gedung_utama' => 'Gedung H'],
            ['kode' => 'TS', 'nama' => 'Teknik Sipil', 'nama_singkat' => 'Teknik Sipil', 'gedung_utama' => 'Gedung E + Ruang Baja'],
            ['kode' => 'TM', 'nama' => 'Teknik Mesin', 'nama_singkat' => 'Teknik Mesin', 'gedung_utama' => 'Gedung H'],
            ['kode' => 'GD', 'nama' => 'Teknik Geodesi dan Geomatika', 'nama_singkat' => 'Teknik Geodesi', 'gedung_utama' => 'Gedung G'],
            ['kode' => 'GF', 'nama' => 'Teknik Geofisika', 'nama_singkat' => 'Teknik Geofisika', 'gedung_utama' => 'Gedung TG + G'],
            ['kode' => 'TK', 'nama' => 'Teknik Kimia', 'nama_singkat' => 'Teknik Kimia', 'gedung_utama' => 'Gedung L'],
            ['kode' => 'AR', 'nama' => 'Arsitektur', 'nama_singkat' => 'Arsitektur', 'gedung_utama' => 'Gedung B'],
        ];

        $jurusanMap = [];
        foreach ($jurusanData as $item) {
            $jurusanMap[$item['nama']] = Jurusan::updateOrCreate(['kode' => $item['kode']], $item);
        }

        // 18 prodi war-eligible sesuai tabel PRD v1.3 + PPI tingkat fakultas (tidak ikut war).
        $prodiData = [
            ['kode' => 'TE-S1', 'nama' => 'Teknik Elektro', 'jenjang' => 'S1', 'jurusan' => 'Teknik Elektro'],
            ['kode' => 'TI-S1', 'nama' => 'Teknik Informatika', 'jenjang' => 'S1', 'jurusan' => 'Teknik Elektro'],
            ['kode' => 'TE-S2', 'nama' => 'Teknik Elektro', 'jenjang' => 'S2', 'jurusan' => 'Teknik Elektro'],

            ['kode' => 'TS-D3', 'nama' => 'Teknik Sipil', 'jenjang' => 'D3', 'jurusan' => 'Teknik Sipil'],
            ['kode' => 'TS-S1', 'nama' => 'Teknik Sipil', 'jenjang' => 'S1', 'jurusan' => 'Teknik Sipil'],
            ['kode' => 'TL-S1', 'nama' => 'Teknik Lingkungan', 'jenjang' => 'S1', 'jurusan' => 'Teknik Sipil'],
            ['kode' => 'TS-S2', 'nama' => 'Teknik Sipil', 'jenjang' => 'S2', 'jurusan' => 'Teknik Sipil'],
            ['kode' => 'TS-S3', 'nama' => 'Teknik Sipil (Ilmu Teknik)', 'jenjang' => 'S3', 'jurusan' => 'Teknik Sipil'],

            ['kode' => 'TM-D3', 'nama' => 'Teknik Mesin', 'jenjang' => 'D3', 'jurusan' => 'Teknik Mesin'],
            ['kode' => 'TRO-D4', 'nama' => 'Teknologi Rekayasa Otomotif', 'jenjang' => 'D4', 'jurusan' => 'Teknik Mesin'],
            ['kode' => 'TM-S1', 'nama' => 'Teknik Mesin', 'jenjang' => 'S1', 'jurusan' => 'Teknik Mesin'],
            ['kode' => 'TM-S2', 'nama' => 'Teknik Mesin', 'jenjang' => 'S2', 'jurusan' => 'Teknik Mesin'],

            ['kode' => 'SP-D3', 'nama' => 'Teknik Survey dan Pemetaan', 'jenjang' => 'D3', 'jurusan' => 'Teknik Geodesi dan Geomatika'],
            ['kode' => 'GD-S1', 'nama' => 'Teknik Geodesi', 'jenjang' => 'S1', 'jurusan' => 'Teknik Geodesi dan Geomatika'],

            ['kode' => 'GF-S1', 'nama' => 'Teknik Geofisika', 'jenjang' => 'S1', 'jurusan' => 'Teknik Geofisika'],
            ['kode' => 'TG-S1', 'nama' => 'Teknik Geologi', 'jenjang' => 'S1', 'jurusan' => 'Teknik Geofisika'],

            ['kode' => 'TK-S1', 'nama' => 'Teknik Kimia', 'jenjang' => 'S1', 'jurusan' => 'Teknik Kimia'],
            ['kode' => 'AR-S1', 'nama' => 'Arsitektur', 'jenjang' => 'S1', 'jurusan' => 'Arsitektur'],

            ['kode' => 'PPI', 'nama' => 'Program Profesi Insinyur (PPI)', 'jenjang' => 'Profesi', 'jurusan' => null],
        ];

        foreach ($prodiData as $item) {
            Prodi::updateOrCreate(['kode' => $item['kode']], [
                'nama' => $item['nama'],
                'jenjang' => $item['jenjang'],
                'kode' => $item['kode'],
                'jurusan_id' => $item['jurusan'] ? $jurusanMap[$item['jurusan']]->id : null,
                'is_war_eligible' => $item['jurusan'] !== null,
            ]);
        }
    }
}
