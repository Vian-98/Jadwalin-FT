<?php

namespace Tests\Feature;

use App\Models\PeriodeWar;
use App\Models\RoomSlot;
use App\Models\Ruangan;
use App\Services\SlotGeneratorService;
use Tests\ApiTestCase;

class SlotGeneratorTest extends ApiTestCase
{
    public function test_aktivasi_periode_membangkitkan_slot_dan_lock_50_persen(): void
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
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.persentase_lock', 50)
            ->assertJsonPath('data.durasi_slot_menit', 50);

        $id = $create->json('data.id');

        // Model 1 Semester: 6 hari operasional kanonik (Senin–Sabtu) × 55 ruangan × 14 slot = 4620 slot.
        $this->withHeaders($headers)->getJson("/api/v1/periode-war/{$id}/preview")
            ->assertOk()
            ->assertJsonPath('data.jumlah_hari', 6)
            ->assertJsonPath('data.jumlah_ruangan', 55)
            ->assertJsonPath('data.slot_per_hari', 14)
            ->assertJsonPath('data.total_slot', 4620)
            ->assertJsonPath('data.slot_reserved_per_ruangan_per_hari', 7);

        $this->withHeaders($headers)->postJson("/api/v1/periode-war/{$id}/aktifkan")
            ->assertOk()
            ->assertJsonPath('data.status', 'aktif');

        $this->assertSame(4620, RoomSlot::where('periode_war_id', $id)->count());
        $this->assertSame(0, RoomSlot::where('periode_war_id', $id)->where('hari_ke', 0)->count());

        $perHariRuangan = RoomSlot::where('periode_war_id', $id)
            ->selectRaw('ruangan_id, hari_ke, COUNT(*) AS total, COUNT(reserved_for_jurusan_id) AS reserved')
            ->groupBy('ruangan_id', 'hari_ke')
            ->get();

        $this->assertCount(330, $perHariRuangan); // 55 ruangan × 6 hari operasional
        foreach ($perHariRuangan as $row) {
            $this->assertSame(14, (int) $row->total);
            // Model baru: tidak ada pre-marking jam kaku; semua slot bersih kosong (reserved = 0)
            $this->assertSame(0, (int) $row->reserved);
        }

        $slot = RoomSlot::where('periode_war_id', $id)->firstOrFail();
        $room = Ruangan::findOrFail($slot->ruangan_id);
        $this->assertNull($slot->reserved_for_jurusan_id);
        $this->assertSame('tersedia', $slot->status->value);

        // Slot times: 07:30–08:20 ... slot ke-14 berakhir 19:10.
        $slots = RoomSlot::where('periode_war_id', $id)
            ->where('ruangan_id', $room->id)->whereDate('tanggal', '2026-12-18')
            ->orderBy('jam_mulai')->get();
        $this->assertSame('07:30:00', $slots->first()->jam_mulai);
        $this->assertSame('08:20:00', $slots->first()->jam_selesai);
        $this->assertSame('19:10:00', $slots->last()->jam_selesai);
        $this->assertCount(14, $slots);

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

    public function test_pola_reserved_tersebar_merata(): void
    {
        $service = app(SlotGeneratorService::class);

        $pattern = $service->reservedPattern(14, 7);
        $this->assertSame(7, array_sum($pattern));
        $this->assertCount(14, $pattern);

        // Tidak ada dua slot reserved berurutan berturut-turut untuk pola 7/14.
        for ($i = 1; $i < 14; $i++) {
            $this->assertFalse($pattern[$i] === 1 && $pattern[$i - 1] === 1, "Pola tidak merata di index {$i}");
        }

        $this->assertSame(0, array_sum($service->reservedPattern(14, 0)));
        $this->assertSame(14, array_sum($service->reservedPattern(14, 14)));
        $this->assertSame(3, array_sum($service->reservedPattern(14, 3)));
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
