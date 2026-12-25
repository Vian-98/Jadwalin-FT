<?php

namespace Tests\Feature;

use App\Models\Prodi;
use App\Models\RoomSlot;
use App\Models\Ruangan;
use Illuminate\Support\Facades\Cache;
use Tests\ApiTestCase;

class KalenderPublicTest extends ApiTestCase
{
    private function buatBookingTe(): array
    {
        $periode = $this->makePeriode();
        $teUser = $this->makeStaffProdi('TE-S1');
        $teHeaders = $this->authHeaders($teUser);
        $room = $this->ruang();
        $slots = $this->sesiSlots($room, now()->toDateString());

        $booking = $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => array_map(fn ($s) => $s->id, $slots),
            'jumlah_mahasiswa' => 10,
            'nama_kegiatan' => 'Kuliah Rahasia Teknik Elektro',
            'keterangan' => 'Catatan internal',
        ])->assertStatus(201);

        return [$periode, $teUser, $teHeaders, $room, $slots, $booking->json('data')];
    }

    public function test_kalender_menampilkan_perspektif_berbeda_per_role_dan_masking(): void
    {
        [$periode, $teUser, $teHeaders, $room, $slots, $booking] = $this->buatBookingTe();
        $tsUser = $this->makeStaffProdi('TS-S1', 'staff.ts@ft.unila.ac.id');
        $tsHeaders = $this->authHeaders($tsUser);
        $dekanatHeaders = $this->authHeaders($this->dekanat());
        $today = now()->toDateString();

        // Staff TE (pemilik booking)
        $teKalender = $this->withHeaders($teHeaders)
            ->getJson("/api/v1/kalender?periode_war_id={$periode->id}&tanggal={$today}&ruangan_id={$room->id}")
            ->assertOk()
            ->assertJsonPath('data.periode.id', $periode->id)
            ->assertJsonPath('data.is_hari_operasional', true)
            ->assertJsonCount(4, 'data.times')
            ->assertJsonCount(4, 'data.slots');

        $teSlots = collect($teKalender->json('data.slots'));
        $teBooked = $teSlots->firstWhere('id', $slots[0]->id);
        $this->assertSame('terbooking', $teBooked['status']);
        $this->assertSame('terisi', $teBooked['display_status']);
        $this->assertFalse($teBooked['is_masked']);
        $this->assertSame('Kuliah Rahasia Teknik Elektro', $teBooked['label']);
        $this->assertSame($booking['id'], $teBooked['booking']['booking_id']);
        $this->assertTrue($teBooked['booking']['milik_sendiri']);

        $emptySlot = $teSlots->first(fn ($s) => $s['status'] === 'tersedia');
        $this->assertNotNull($emptySlot);
        $this->assertSame('kosong', $emptySlot['display_status']);
        $this->assertSame('Kosong', $emptySlot['label']);
        $this->assertCount($emptySlot['sks'], $emptySlot['slot_ids']);
        $this->assertTrue($emptySlot['can_book']);

        // Staff TS (prodi lain) → booking dimasking & slot kosong tetap tampil 'kosong'.
        $tsKalender = $this->withHeaders($tsHeaders)
            ->getJson("/api/v1/kalender?periode_war_id={$periode->id}&tanggal={$today}&ruangan_id={$room->id}")
            ->assertOk();
        $tsSlots = collect($tsKalender->json('data.slots'));

        $tsBooked = $tsSlots->firstWhere('id', $slots[0]->id);
        $this->assertSame('terbooking', $tsBooked['status']);
        $this->assertSame('terisi', $tsBooked['display_status']);
        $this->assertTrue($tsBooked['is_masked']);
        $this->assertNull($tsBooked['booking']);
        $this->assertSame('Terisi', $tsBooked['label']);
        $this->assertStringNotContainsString('Kuliah Rahasia Teknik Elektro', $tsKalender->getContent());
        $this->assertStringNotContainsString('Catatan internal', $tsKalender->getContent());

        $tsEmpty = $tsSlots->firstWhere('id', $emptySlot['id']);
        $this->assertSame('kosong', $tsEmpty['display_status']);
        $this->assertTrue($tsEmpty['can_book']);

        // Filter sesi pagi hanya mengembalikan 2 sesi
        $pagiKalender = $this->withHeaders($tsHeaders)
            ->getJson("/api/v1/kalender?periode_war_id={$periode->id}&tanggal={$today}&ruangan_id={$room->id}&sesi=pagi")
            ->assertOk()
            ->assertJsonCount(2, 'data.times')
            ->assertJsonCount(2, 'data.slots');
        $this->assertSame('pagi', $pagiKalender->json('data.sesi'));

        // Filter jumlah mahasiswa: ruangan terlalu kecil atau di bawah batas minimal tidak ditampilkan.
        $room->update(['kapasitas' => 50, 'minimal_mahasiswa' => 30]);
        foreach ([29 => 0, 30 => 1, 50 => 1, 51 => 0] as $jumlah => $hasil) {
            $this->withHeaders($tsHeaders)
                ->getJson("/api/v1/kalender?periode_war_id={$periode->id}&ruangan_id={$room->id}&jumlah_mahasiswa={$jumlah}")
                ->assertOk()->assertJsonCount($hasil, 'data.rooms');
        }

        // Dekanat melihat semua tanpa masking.
        $dekanatKalender = $this->withHeaders($dekanatHeaders)
            ->getJson("/api/v1/kalender?periode_war_id={$periode->id}&tanggal={$today}&ruangan_id={$room->id}")
            ->assertOk();
        $dekanatBooked = collect($dekanatKalender->json('data.slots'))->firstWhere('id', $slots[0]->id);
        $this->assertFalse($dekanatBooked['is_masked']);
        $this->assertSame('Kuliah Rahasia Teknik Elektro', $dekanatBooked['booking']['nama_kegiatan']);
        $this->assertSame($booking['id'], $dekanatBooked['booking']['booking_id']);
        $this->assertStringNotContainsString($teUser->email, $dekanatKalender->getContent());
    }

    public function test_filter_kalender_dan_slot_ditutup(): void
    {
        $periode = $this->makePeriode();
        $headers = $this->authHeaders($this->dekanat());
        $today = now()->toDateString();
        $room = Ruangan::orderBy('id')->firstOrFail();
        $slot = RoomSlot::where('ruangan_id', $room->id)->whereDate('tanggal', $today)->firstOrFail();
        $slot->update(['status' => 'ditutup']);

        $kalender = $this->withHeaders($headers)
            ->getJson("/api/v1/kalender?periode_war_id={$periode->id}&tanggal={$today}&gedung_id={$room->gedung_id}")
            ->assertOk();

        $this->assertSame(1, count(array_unique(array_column($kalender->json('data.rooms'), 'gedung_id'))));
        $found = collect($kalender->json('data.slots'))->firstWhere('id', $slot->id);
        $this->assertSame('ditutup', $found['display_status']);

        $detail = $this->withHeaders($headers)
            ->getJson("/api/v1/ruangan/{$room->id}/slots?periode_war_id={$periode->id}&tanggal_mulai={$today}&tanggal_selesai={$today}")
            ->assertOk()
            ->assertJsonPath('data.ruangan.id', $room->id);
        $this->assertCount(10, $detail->json('data.slots'));

        // Filter tanpa hasil.
        $this->withHeaders($headers)
            ->getJson("/api/v1/kalender?periode_war_id={$periode->id}&tanggal={$today}&jumlah_mahasiswa=99999")
            ->assertOk()
            ->assertJsonCount(0, 'data.rooms')
            ->assertJsonCount(0, 'data.slots');
    }

    public function test_public_endpoints_tanpa_auth_dan_hanya_booking_aktif(): void
    {
        [$periode, $teUser, $teHeaders] = $this->buatBookingTe();
        Cache::flush();

        $this->getJson('/api/v1/public/periode-aktif')
            ->assertOk()
            ->assertJsonPath('data.id', $periode->id)
            ->assertJsonPath('data.status', 'aktif')
            ->assertJsonPath('data.jumlah_ruangan', 55)
            ->assertJsonPath('data.sesi_per_hari', 4);

        $this->getJson('/api/v1/public/filter-options')
            ->assertOk()
            ->assertJsonCount(55, 'data.ruangan')
            ->assertJsonCount(7, 'data.gedung')
            ->assertJsonCount(7, 'data.jurusan')
            ->assertJsonCount(18, 'data.prodi')
            ->assertJsonStructure(['data' => ['ruangan' => [['lantai', 'kapasitas', 'minimal_mahasiswa', 'fasilitas', 'kondisi']]]]);

        $jadwal = $this->getJson('/api/v1/public/jadwal')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.nama_kegiatan', 'Kuliah Rahasia Teknik Elektro')
            ->assertJsonPath('data.0.prodi.nama', 'Teknik Elektro')
            ->assertJsonPath('data.0.prodi.jenjang', 'S1');

        $payload = $jadwal->getContent();
        $this->assertStringNotContainsString('staff.te@ft.unila.ac.id', $payload);
        $this->assertStringNotContainsString('user_id', $payload);
        $this->assertStringNotContainsString('keterangan', $payload);
        $this->assertArrayNotHasKey('user', $jadwal->json('data.0'));

        // Filter prodi lain → kosong.
        $tsProdiId = Prodi::where('kode', 'TS-S1')->first()->id;
        $this->getJson("/api/v1/public/jadwal?prodi_id={$tsProdiId}")
            ->assertOk()->assertJsonPath('meta.total', 0);

        // Setelah dibatalkan, jadwal publik kosong.
        $booking = \App\Models\Booking::firstOrFail();
        $tsHeaders = $this->authHeaders($this->makeStaffProdi('TS-S1', 'staff.ts.pub@ft.unila.ac.id'));
        $this->withHeaders($tsHeaders)->deleteJson("/api/v1/booking/{$booking->id}")->assertForbidden();

        $this->withHeaders($teHeaders)->deleteJson("/api/v1/booking/{$booking->id}")->assertOk();

        $this->getJson('/api/v1/public/jadwal')->assertOk()->assertJsonPath('meta.total', 0);
    }

    public function test_public_jadwal_mengembalikan_kosong_tanpa_periode_aktif(): void
    {
        $this->getJson('/api/v1/public/periode-aktif')->assertOk()->assertJsonPath('data', null);
        $this->getJson('/api/v1/public/jadwal')->assertOk()->assertJsonPath('data', []);
    }
}
