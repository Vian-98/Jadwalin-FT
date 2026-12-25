<?php

namespace Tests\Feature;

use App\Models\Gedung;
use App\Models\Jurusan;
use App\Models\Prodi;
use App\Models\Ruangan;
use Illuminate\Support\Facades\DB;
use Tests\ApiTestCase;

class MasterDataTest extends ApiTestCase
{
    public function test_seed_menghasilkan_data_master_sesuai_kesepakatan(): void
    {
        $this->assertSame(7, Jurusan::count());
        $this->assertSame(19, Prodi::count());
        $this->assertSame(18, Prodi::where('is_war_eligible', true)->count());
        $this->assertSame(55, Ruangan::count());
        $this->assertSame(7, Gedung::count());

        $perJurusan = Ruangan::selectRaw('jurusan_id, COUNT(*) AS jumlah')->groupBy('jurusan_id')->pluck('jumlah', 'jurusan_id');
        $byName = [];
        foreach ($perJurusan as $jurusanId => $jumlah) {
            $byName[Jurusan::find($jurusanId)->nama] = (int) $jumlah;
        }
        ksort($byName);

        $this->assertSame([
            'Arsitektur' => 6,
            'Teknik Elektro' => 5,
            'Teknik Geodesi dan Geomatika' => 6,
            'Teknik Geofisika' => 10,
            'Teknik Kimia' => 7,
            'Teknik Mesin' => 7,
            'Teknik Sipil' => 14,
        ], $byName);

        // Duplikat TG.A.3.1 hanya satu, H21/H22/H23 tidak ada.
        $this->assertSame(1, Ruangan::where('kode', 'TG.A.3.1')->count());
        $this->assertSame(0, Ruangan::whereIn('kode', ['H21', 'H22', 'H23'])->count());
        $this->assertSame(1, Prodi::where('kode', 'PPI')->where('is_war_eligible', false)->whereNull('jurusan_id')->count());
    }

    public function test_staff_prodi_hanya_bisa_membaca_master_data(): void
    {
        $headers = $this->authHeaders($this->makeStaffProdi());

        $this->withHeaders($headers)->getJson('/api/v1/jurusan')->assertOk();
        $this->withHeaders($headers)->getJson('/api/v1/prodi')->assertOk();
        $this->withHeaders($headers)->getJson('/api/v1/gedung')->assertOk();
        $this->withHeaders($headers)->getJson('/api/v1/ruangan')->assertOk();

        $this->withHeaders($headers)->postJson('/api/v1/jurusan', [
            'nama' => 'Jurusan Baru', 'nama_singkat' => 'Baru', 'kode' => 'BR',
        ])->assertStatus(403)->assertJsonPath('error.code', 'FORBIDDEN');

        $this->withHeaders($headers)->postJson('/api/v1/gedung', [
            'nama' => 'Gedung Baru', 'kode' => 'X',
        ])->assertStatus(403);

        $jurusanId = Jurusan::first()->id;
        $this->withHeaders($headers)->deleteJson("/api/v1/jurusan/{$jurusanId}")->assertStatus(403);
    }

    public function test_dekanat_dapat_crud_master_dan_menolak_hapus_data_terkait(): void
    {
        $headers = $this->authHeaders($this->dekanat());

        // Jurusan
        $create = $this->withHeaders($headers)->postJson('/api/v1/jurusan', [
            'nama' => 'Teknik Biomedis', 'nama_singkat' => 'Biomedis', 'kode' => 'TB', 'gedung_utama' => 'Gedung Baru',
        ])->assertStatus(201);
        $jurusanId = $create->json('data.id');

        $this->withHeaders($headers)->putJson("/api/v1/jurusan/{$jurusanId}", [
            'nama' => 'Teknik Biomedis Terapan', 'nama_singkat' => 'Biomedis', 'kode' => 'TB', 'gedung_utama' => 'Gedung Baru',
        ])->assertOk()->assertJsonPath('data.nama', 'Teknik Biomedis Terapan');

        $this->withHeaders($headers)->deleteJson("/api/v1/jurusan/{$jurusanId}")->assertOk();
        $this->assertDatabaseMissing('jurusan', ['id' => $jurusanId]);

        // Jurusan yang masih dipakai tidak bisa dihapus.
        $existing = Jurusan::where('kode', 'TE')->firstOrFail();
        $this->withHeaders($headers)->deleteJson("/api/v1/jurusan/{$existing->id}")
            ->assertStatus(409)->assertJsonPath('error.code', 'DATA_IN_USE');

        // Gedung
        $gedung = $this->withHeaders($headers)->postJson('/api/v1/gedung', [
            'nama' => 'Gedung Z', 'kode' => 'Z', 'jurusan_id' => null,
        ])->assertStatus(201);
        $gedungId = $gedung->json('data.id');

        // Ruangan
        $ruangan = $this->withHeaders($headers)->postJson('/api/v1/ruangan', [
            'nama' => 'Ruang Z.1', 'kode' => 'Z.1.1', 'gedung_id' => $gedungId, 'jurusan_id' => $existing->id,
            'lantai' => '1', 'kapasitas' => 40, 'kondisi' => 'baik',
            'fasilitas' => ['ac' => 2, 'proyektor' => 1, 'jaringan_internet' => true],
        ])->assertStatus(201)
            ->assertJsonPath('data.fasilitas.ac', 2)
            ->assertJsonPath('data.fasilitas.gorden_layar', false);

        $ruanganId = $ruangan->json('data.id');

        // Gedung dengan ruangan tidak bisa dihapus.
        $this->withHeaders($headers)->deleteJson("/api/v1/gedung/{$gedungId}")
            ->assertStatus(409)->assertJsonPath('error.code', 'DATA_IN_USE');

        $this->withHeaders($headers)->getJson('/api/v1/ruangan?search=Z.1&gedung_id='.$gedungId.'&kondisi=baik&kapasitas_min=30')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.kode', 'Z.1.1');

        $this->withHeaders($headers)->deleteJson("/api/v1/ruangan/{$ruanganId}")->assertOk();
        $this->withHeaders($headers)->deleteJson("/api/v1/gedung/{$gedungId}")->assertOk();
    }

    public function test_prodi_crud_dan_flag_war_eligible(): void
    {
        $headers = $this->authHeaders($this->dekanat());
        $jurusan = Jurusan::where('kode', 'TM')->firstOrFail();

        $create = $this->withHeaders($headers)->postJson('/api/v1/prodi', [
            'nama' => 'Teknik Perkapalan', 'jenjang' => 'S1', 'kode' => 'TP-S1', 'jurusan_id' => $jurusan->id,
        ])->assertStatus(201)->assertJsonPath('data.is_war_eligible', true);
        $id = $create->json('data.id');

        $this->withHeaders($headers)->putJson("/api/v1/prodi/{$id}", [
            'nama' => 'Teknik Perkapalan', 'jenjang' => 'S1', 'kode' => 'TP-S1', 'jurusan_id' => $jurusan->id, 'is_war_eligible' => false,
        ])->assertOk()->assertJsonPath('data.is_war_eligible', false);

        $this->withHeaders($headers)->deleteJson("/api/v1/prodi/{$id}")->assertOk();
    }

    public function test_ruangan_terkait_slot_tidak_dapat_dihapus_dan_bisa_dinonaktifkan(): void
    {
        $this->makePeriode();
        $headers = $this->authHeaders($this->dekanat());
        $ruangan = Ruangan::where('jurusan_id', Jurusan::where('kode', 'TE')->first()->id)->firstOrFail();

        $this->assertGreaterThan(0, DB::table('room_slots')->where('ruangan_id', $ruangan->id)->count());

        $this->withHeaders($headers)->deleteJson("/api/v1/ruangan/{$ruangan->id}")
            ->assertStatus(409)->assertJsonPath('error.code', 'DATA_IN_USE');

        $this->withHeaders($headers)->putJson("/api/v1/ruangan/{$ruangan->id}", [
            'nama' => $ruangan->nama,
            'kode' => $ruangan->kode,
            'gedung_id' => $ruangan->gedung_id,
            'jurusan_id' => $ruangan->jurusan_id,
            'lantai' => $ruangan->lantai,
            'kapasitas' => $ruangan->kapasitas,
            'kondisi' => $ruangan->kondisi->value,
            'is_active' => false,
        ])->assertOk()->assertJsonPath('data.is_active', false);
    }

    public function test_seed_ulang_tidak_menimpa_perubahan_data_master(): void
    {
        $jurusan = \App\Models\Jurusan::where('kode', 'TE')->firstOrFail();
        $jurusan->update(['nama' => 'Teknik Elektro dan Informatika']);
        [$diubah, $dihapus] = \App\Models\Ruangan::orderBy('id')->limit(2)->get()->all();
        $diubah->update(['kapasitas' => 777, 'is_active' => false]);
        $dihapus->delete();

        $this->seed();

        $this->assertSame('Teknik Elektro dan Informatika', $jurusan->fresh()->nama);
        $this->assertSame(777, $diubah->fresh()->kapasitas);
        $this->assertFalse($diubah->fresh()->is_active);
        $this->assertDatabaseMissing('ruangan', ['kode' => $dihapus->kode]);
    }
}
