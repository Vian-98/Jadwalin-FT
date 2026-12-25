<?php

namespace Tests\Feature;

use App\Models\PeriodeWar;
use App\Models\RoomSlot;
use App\Services\SlotGeneratorService;
use Tests\ApiTestCase;

class SlotGeneratorTest extends ApiTestCase
{
    public function test_aktivasi_periode_membangkitkan_empat_sesi_tetap(): void
    {
        $headers = $this->authHeaders($this->dekanat());

        $create = $this->withHeaders($headers)->postJson('/api/v1/periode-war', [
            'nama' => 'War Ganjil 2026/2027',
            'semester' => 'Ganjil',
            'tahun_akademik' => '2026/2027',
            'tanggal_mulai_war' => '2026-12-17 00:00:00',
            'tanggal_akhir_war' => '2026-12-21 23:59:59',
            'tanggal_berlaku_mulai' => '2026-12-18',
            'tanggal_berlaku_akhir' => '2026-12-20',
            'hari_operasional' => [1, 2, 3, 4, 5, 6],
        ])->assertStatus(201)
            ->assertJsonPath('data.status', 'draft');

        $id = $create->json('data.id');

        // Model 1 Semester: 6 hari operasional kanonik (Senin–Sabtu) × 55 ruangan × 10 SKS = 3300 slot.
        $this->withHeaders($headers)->getJson("/api/v1/periode-war/{$id}/preview")
            ->assertOk()
            ->assertJsonPath('data.jumlah_hari', 6)
            ->assertJsonPath('data.jumlah_ruangan', 55)
            ->assertJsonPath('data.sesi_per_hari', 4)
            ->assertJsonPath('data.sks_per_hari', 10)
            ->assertJsonPath('data.total_sesi', 1320);

        $this->withHeaders($headers)->postJson("/api/v1/periode-war/{$id}/aktifkan")
            ->assertOk()
            ->assertJsonPath('data.status', 'aktif');

        $this->assertSame(3300, RoomSlot::where('periode_war_id', $id)->count());
        $this->assertSame(0, RoomSlot::where('periode_war_id', $id)->where('hari_ke', 0)->count());

        // Isoma 12.00–13.00 kosong; sesi berurutan 3-2 SKS pagi dan siang.
        $jam = RoomSlot::where('periode_war_id', $id)
            ->where('ruangan_id', $this->ruang()->id)->whereDate('tanggal', '2026-12-18')
            ->orderBy('jam_mulai')->get()
            ->map(fn ($s) => substr($s->jam_mulai, 0, 5).'-'.substr($s->jam_selesai, 0, 5))->all();
        $this->assertSame([
            '07:30-08:20', '08:20-09:10', '09:10-10:00', '10:00-10:50', '10:50-11:40',
            '13:00-13:50', '13:50-14:40', '14:40-15:30', '15:30-16:20', '16:20-17:10',
        ], $jam);

        // Tidak boleh ada dua periode aktif.
        $draft = PeriodeWar::create([
            'nama' => 'Periode Lain', 'semester' => 'Genap', 'tahun_akademik' => '2026/2027',
            'tanggal_mulai_war' => '2026-12-18 00:00:00', 'tanggal_akhir_war' => '2026-12-19 23:59:59',
            'tanggal_berlaku_mulai' => '2026-12-18', 'tanggal_berlaku_akhir' => '2026-12-19',
            'status' => 'draft', 'created_by' => $this->dekanat()->id,
        ]);
        $this->withHeaders($headers)->postJson("/api/v1/periode-war/{$draft->id}/aktifkan")
            ->assertStatus(409)->assertJsonPath('error.code', 'ACTIVE_PERIODE_EXISTS');

        // Tutup periode → staff prodi tidak bisa booking.
        $this->withHeaders($headers)->postJson("/api/v1/periode-war/{$id}/tutup")
            ->assertOk()->assertJsonPath('data.status', 'tutup');
    }

    public function test_generate_idempotent_tidak_menggandakan_slot(): void
    {
        $periode = $this->makePeriode([], false);
        $service = app(SlotGeneratorService::class);

        $first = $service->generate($periode);
        $second = $service->generate($periode);

        $this->assertSame($first, $second);
        $this->assertSame($first, RoomSlot::where('periode_war_id', $periode->id)->count());
    }

    public function test_staff_prodi_tidak_dapat_mengelola_periode_war(): void
    {
        $headers = $this->authHeaders($this->makeStaffProdi());
        $periode = $this->makePeriode([], false);

        $this->withHeaders($headers)->postJson('/api/v1/periode-war', [])->assertStatus(403);
        $this->withHeaders($headers)->postJson("/api/v1/periode-war/{$periode->id}/aktifkan")->assertStatus(403);
        $this->withHeaders($headers)->putJson("/api/v1/periode-war/{$periode->id}", [])->assertStatus(403);
        $this->withHeaders($headers)->getJson('/api/v1/periode-war')->assertOk();
    }

    public function test_validasi_tanggal_periode_war(): void
    {
        $headers = $this->authHeaders($this->dekanat());

        $this->withHeaders($headers)->postJson('/api/v1/periode-war', [
            'nama' => 'Invalid',
            'semester' => 'Ganjil',
            'tahun_akademik' => '2026/2027',
            'tanggal_mulai_war' => '2026-12-20 00:00:00',
            'tanggal_akhir_war' => '2026-12-19 00:00:00',
            'tanggal_berlaku_mulai' => '2026-12-20',
            'tanggal_berlaku_akhir' => '2026-12-18',
        ])->assertStatus(422)->assertJsonPath('error.code', 'VALIDATION_ERROR');
    }
}
