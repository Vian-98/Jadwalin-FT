<?php

namespace Tests\Feature;

use App\Models\Jurusan;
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
        $room = Ruangan::where('jurusan_id', Jurusan::where('kode', 'TE')->first()->id)->orderBy('id')->firstOrFail();
        $slots = $this->bookableSlots(Prodi::where('kode', 'TE-S1')->firstOrFail(), $room, now()->toDateString(), 2);

        $booking = $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => array_map(fn ($s) => $s->id, $slots),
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
            ->assertJsonCount(14, 'data.times');

        $teSlots = collect($teKalender->json('data.slots'));
        $teBooked = $teSlots->firstWhere('id', $slots[0]->id);
        $this->assertSame('terbooking', $teBooked['status']);
        $this->assertSame('terisi', $teBooked['display_status']);
        $this->assertFalse($teBooked['is_masked']);
        $this->assertSame('Kuliah Rahasia Teknik Elektro', $teBooked['label']);
        $this->assertSame($booking['id'], $teBooked['booking']['booking_id']);
        $this->assertTrue($teBooked['booking']['milik_sendiri']);

        // Slot kosong tampil bersih 'kosong' tanpa pre-marking jurusan; info kuota ada di room_quotas.
        $emptySlot = $teSlots->first(fn ($s) => $s['status'] === 'tersedia');
        $this->assertNotNull($emptySlot);
        $this->assertSame('kosong', $emptySlot['display_status']);
        $this->assertSame('Kosong', $emptySlot['label']);
        $this->assertNull($emptySlot['reserved_for_jurusan_id']);
        $this->assertTrue($emptySlot['can_book']);
        $this->assertSame(7, $teKalender->json("data.room_quotas.{$room->id}.max_external"));
        $this->assertSame(0, $teKalender->json("data.room_quotas.{$room->id}.used_external"));
        $this->assertSame(2, $teKalender->json("data.room_quotas.{$room->id}.used_owner"));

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

        // Filter sesi pagi hanya mengembalikan slot < 12:30 (6 slot)
        $pagiKalender = $this->withHeaders($tsHeaders)
            ->getJson("/api/v1/kalender?periode_war_id={$periode->id}&tanggal={$today}&ruangan_id={$room->id}&sesi=pagi")
            ->assertOk()
            ->assertJsonCount(6, 'data.times')
            ->assertJsonCount(6, 'data.slots');
        $this->assertSame('pagi', $pagiKalender->json('data.sesi'));

        // Quick War Search untuk jam kosong (2 SKS)
        $quickSearch = $this->withHeaders($tsHeaders)
            ->getJson("/api/v1/kalender/quick-search?periode_war_id={$periode->id}&tanggal={$today}&jam_mulai=10:00&jumlah_slot=2&ruangan_id={$room->id}")
            ->assertOk();
        $foundQuick = collect($quickSearch->json('data.results'))->firstWhere('ruangan.id', $room->id);
        $this->assertNotNull($foundQuick);
        $this->assertTrue($foundQuick['eligible']);
        $this->assertCount(2, $foundQuick['slot_ids']);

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
        $this->assertCount(14, $detail->json('data.slots'));

        // Filter tanpa hasil.
        $this->withHeaders($headers)
            ->getJson("/api/v1/kalender?periode_war_id={$periode->id}&tanggal={$today}&kapasitas_min=99999")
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
            ->assertJsonPath('data.slot_per_hari', 14);

        $this->getJson('/api/v1/public/filter-options')
            ->assertOk()
            ->assertJsonCount(55, 'data.ruangan')
            ->assertJsonCount(7, 'data.gedung')
            ->assertJsonCount(7, 'data.jurusan')
            ->assertJsonCount(18, 'data.prodi');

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
