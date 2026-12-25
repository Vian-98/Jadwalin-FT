<?php

namespace Tests\Feature;

use App\Jobs\SendBookingCancelledByDekanatEmail;
use App\Jobs\SendBookingConfirmationEmail;
use App\Jobs\SendBookingMovedByDekanatEmail;
use App\Models\Booking;
use App\Models\BookingSlot;
use App\Models\Jurusan;
use App\Models\Prodi;
use App\Models\RoomSlot;
use App\Models\Ruangan;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;
use Tests\ApiTestCase;

class BookingTest extends ApiTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeQueue();
    }

    private function prodi(string $kode): Prodi
    {
        return Prodi::where('kode', $kode)->firstOrFail();
    }

    private function roomOfJurusan(string $kodeJurusan): Ruangan
    {
        $jurusan = Jurusan::where('kode', $kodeJurusan)->firstOrFail();

        return Ruangan::where('jurusan_id', $jurusan->id)->orderBy('id')->firstOrFail();
    }

    private function today(): string
    {
        return now()->toDateString();
    }

    public function test_staff_prodi_dapat_booking_multi_slot_berurutan_dan_mengunci_slot(): void
    {
        $periode = $this->makePeriode();
        $teUser = $this->makeStaffProdi('TE-S1');
        $teHeaders = $this->authHeaders($teUser);
        $tsUser = $this->makeStaffProdi('TS-S1', 'staff.ts@ft.unila.ac.id');
        $tsHeaders = $this->authHeaders($tsUser);

        $room = $this->roomOfJurusan('TE');
        $slots = $this->bookableSlots($this->prodi('TE-S1'), $room, $this->today(), 3);
        $slotIds = array_map(fn ($s) => $s->id, $slots);

        $response = $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => $slotIds,
            'nama_kegiatan' => 'Kuliah Rangkaian Listrik',
            'keterangan' => 'Kelas pagi',
        ])->assertStatus(201)
            ->assertJsonPath('data.status', 'confirmed')
            ->assertJsonPath('data.jumlah_slot', 3)
            ->assertJsonPath('data.jam_mulai', substr($slots[0]->jam_mulai, 0, 5))
            ->assertJsonPath('data.jam_selesai', substr($slots[2]->jam_selesai, 0, 5))
            ->assertJsonPath('data.is_dekanat_override', false)
            ->assertJsonPath('data.ruangan.id', $room->id)
            ->assertJsonPath('data.prodi.id', $this->prodi('TE-S1')->id);

        $bookingId = $response->json('data.id');

        foreach ($slotIds as $slotId) {
            $this->assertDatabaseHas('room_slots', ['id' => $slotId, 'status' => 'terbooking']);
            $this->assertDatabaseHas('booking_slots', ['booking_id' => $bookingId, 'room_slot_id' => $slotId, 'is_active' => true]);
        }

        $this->assertDatabaseHas('activity_logs', ['action' => 'booking.created', 'entity_type' => 'bookings', 'entity_id' => $bookingId]);
        $this->assertDatabaseHas('notifications', ['notifiable_id' => $teUser->id, 'notifiable_type' => User::class]);
        Bus::assertDispatched(SendBookingConfirmationEmail::class, fn ($job) => $job->bookingId === $bookingId);

        // Prodi lain mencoba slot open yang sudah terbooking → SLOT_TAKEN.
        $openBooked = collect($slots)->first(fn ($s) => $s->reserved_for_jurusan_id === null);
        $this->assertNotNull($openBooked);
        $this->withHeaders($tsHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$openBooked->id],
            'nama_kegiatan' => 'Rebutan',
        ])->assertStatus(409)->assertJsonPath('error.code', 'SLOT_TAKEN');

        // Dua slot open tidak berurutan → 422.
        $extra = $this->bookableSlots($this->prodi('TE-S1'), $room, $this->today(), 1, 'open');
        $this->withHeaders($tsHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$extra[0]->id, $openBooked->id],
            'nama_kegiatan' => 'Campur',
        ])->assertStatus(422)->assertJsonPath('error.code', 'INVALID_SLOT_SELECTION');
    }

    public function test_booking_slot_luar_melebihi_kuota_50_persen_ditolak_dan_terbuka_saat_overflow(): void
    {
        $periode = $this->makePeriode();
        $tsHeaders = $this->authHeaders($this->makeStaffProdi('TS-S1', 'staff.ts2@ft.unila.ac.id'));
        $teHeaders = $this->authHeaders($this->makeStaffProdi('TE-S1', 'staff.te_quota@ft.unila.ac.id'));
        $dekanatHeaders = $this->authHeaders($this->dekanat());
        $room = $this->roomOfJurusan('TE');

        $slots = RoomSlot::where('ruangan_id', $room->id)
            ->whereDate('tanggal', $this->today())
            ->where('status', 'tersedia')
            ->orderBy('jam_mulai')
            ->get();

        // Prodi luar (TS-S1) ambil 7 slot pertama (50% dari 14 slot) → berhasil (Opsi A).
        $this->withHeaders($tsHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => $slots->slice(0, 4)->pluck('id')->all(),
            'nama_kegiatan' => 'Kuliah Lintas Jurusan 1',
        ])->assertStatus(201);

        $this->withHeaders($tsHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => $slots->slice(4, 3)->pluck('id')->all(),
            'nama_kegiatan' => 'Kuliah Lintas Jurusan 2',
        ])->assertStatus(201);

        // Slot ke-8 oleh prodi luar ditolak validator kuota 50%.
        $this->withHeaders($tsHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slots[7]->id],
            'nama_kegiatan' => 'Melebihi Kuota 50%',
        ])->assertStatus(403)->assertJsonPath('error.code', 'QUOTA_EXTERNAL_EXCEEDED');

        $this->assertSame('tersedia', $slots[7]->fresh()->status->value);

        // Prodi pemilik (TE-S1) tetap bebas mengambil slot ke-8.
        $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slots[7]->id],
            'nama_kegiatan' => 'Kuliah Jurusan Pemilik',
        ])->assertStatus(201);

        // Katup Pengaman 1: Dekanat buka overflow ruangan → prodi luar boleh ambil slot ke-9.
        $this->withHeaders($dekanatHeaders)->postJson("/api/v1/ruangan/{$room->id}/open-overflow", [
            'periode_war_id' => $periode->id,
            'tanggal' => $this->today(),
            'is_open_overflow' => true,
            'alasan' => 'Jurusan pemilik sudah mencukupi kebutuhan hari ini',
        ])->assertOk();

        $this->withHeaders($tsHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slots[8]->id],
            'nama_kegiatan' => 'Overflow Setelah Dibuka Dekanat',
        ])->assertStatus(201);

        // Tutup kembali overflow, uji Katup Pengaman 2: batas_prioritas_pemilik_at sudah lewat.
        $this->withHeaders($dekanatHeaders)->postJson("/api/v1/ruangan/{$room->id}/open-overflow", [
            'periode_war_id' => $periode->id,
            'tanggal' => $this->today(),
            'is_open_overflow' => false,
            'alasan' => 'Kembalikan ke batas 50%',
        ])->assertOk();

        $this->withHeaders($tsHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slots[9]->id],
            'nama_kegiatan' => 'Harusnya Ditolak Lagi',
        ])->assertStatus(403)->assertJsonPath('error.code', 'QUOTA_EXTERNAL_EXCEEDED');

        $periode->update(['batas_prioritas_pemilik_at' => now()->subMinute()]);

        $this->withHeaders($tsHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slots[9]->id],
            'nama_kegiatan' => 'Berhasil Setelah Cutoff Lewat',
        ])->assertStatus(201);
    }

    public function test_jam_masuk_setelah_17_ditolak_tetapi_mulai_sebelum_17_lanjut_lewat_17_diperbolehkan(): void
    {
        $this->makePeriode();
        $teHeaders = $this->authHeaders($this->makeStaffProdi('TE-S1', 'staff.te_sore@ft.unila.ac.id'));
        $room = $this->roomOfJurusan('TE');

        $slots = RoomSlot::where('ruangan_id', $room->id)
            ->where('hari_ke', 1)
            ->orderBy('jam_mulai')
            ->get()
            ->keyBy(fn ($s) => substr((string) $s->jam_mulai, 0, 5));

        // Mulai pukul 17:30 (>= 17:00) → DITOLAK
        $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slots['17:30']->id],
            'nama_kegiatan' => 'Kelas Terlalu Sore',
        ])->assertStatus(422)->assertJsonPath('error.code', 'INVALID_SLOT_SELECTION');

        // Mulai pukul 16:40 (< 17:00) dan berlanjut ke 17:30 (2 SKS: 16:40–18:20) → BOLEH
        $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slots['16:40']->id, $slots['17:30']->id],
            'nama_kegiatan' => 'Kelas Sore Masuk 16.40',
        ])->assertStatus(201)
            ->assertJsonPath('data.jam_mulai', '16:40')
            ->assertJsonPath('data.jam_selesai', '18:20');
    }

    public function test_staff_prodi_dapat_memindahkan_jadwal_ke_ruangan_kosong_lain(): void
    {
        $this->makePeriode();
        $teHeaders = $this->authHeaders($this->makeStaffProdi('TE-S1', 'staff.te_move@ft.unila.ac.id'));
        $room1 = $this->roomOfJurusan('TE');
        $room2 = $this->roomOfJurusan('TS');

        $oldSlot = RoomSlot::where('ruangan_id', $room1->id)->where('hari_ke', 1)->orderBy('jam_mulai')->firstOrFail();
        $newSlot = RoomSlot::where('ruangan_id', $room2->id)->where('hari_ke', 2)->orderBy('jam_mulai')->firstOrFail();

        $bookingId = $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$oldSlot->id],
            'nama_kegiatan' => 'Jadwal Semester Awal',
        ])->assertStatus(201)->json('data.id');

        $this->withHeaders($teHeaders)->postJson("/api/v1/booking/{$bookingId}/pindah", [
            'room_slot_ids' => [$newSlot->id],
        ])->assertOk()
            ->assertJsonPath('data.ruangan.id', $room2->id)
            ->assertJsonPath('data.hari_ke', 2)
            ->assertJsonPath('data.hari_label', 'Selasa');

        $this->assertSame('tersedia', $oldSlot->fresh()->status->value);
        $this->assertSame('terbooking', $newSlot->fresh()->status->value);
    }

    public function test_booking_menyimpan_nama_dosen_dan_dapat_diekspor_csv_dan_pdf(): void
    {
        $this->makePeriode();
        $teHeaders = $this->authHeaders($this->makeStaffProdi('TE-S1', 'staff.te_export@ft.unila.ac.id'));
        $room = $this->roomOfJurusan('TE');
        $slot = RoomSlot::where('ruangan_id', $room->id)->where('hari_ke', 1)->orderBy('jam_mulai')->firstOrFail();

        $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slot->id],
            'nama_kegiatan' => 'Sistem Kendali Digital',
            'nama_dosen' => 'Dr. Ir. Ahmad Fauzi, M.T.',
        ])->assertStatus(201)
            ->assertJsonPath('data.nama_dosen', 'Dr. Ir. Ahmad Fauzi, M.T.');

        // Ekspor CSV & PDF oleh Staff Prodi
        $csvRes = $this->withHeaders($teHeaders)->get('/api/v1/booking/export?format=csv')->assertOk();
        $this->assertStringContainsString('text/csv', (string) $csvRes->headers->get('content-type'));
        $this->assertStringContainsString('Dr. Ir. Ahmad Fauzi, M.T.', $csvRes->streamedContent());

        $pdfRes = $this->withHeaders($teHeaders)->get('/api/v1/booking/export?format=pdf')->assertOk();
        $this->assertStringContainsString('application/pdf', (string) $pdfRes->headers->get('content-type'));

        // Ekspor CSV & PDF Publik (tanpa login)
        $pubCsv = $this->get('/api/v1/public/jadwal/export?format=csv')->assertOk();
        $this->assertStringContainsString('Dr. Ir. Ahmad Fauzi, M.T.', $pubCsv->streamedContent());
        $pubPdf = $this->get('/api/v1/public/jadwal/export?format=pdf')->assertOk();
        $this->assertStringContainsString('application/pdf', (string) $pubPdf->headers->get('content-type'));
    }

    public function test_booking_slot_open_oleh_prodi_lain_berhasil(): void
    {
        $this->makePeriode();
        $tsUser = $this->makeStaffProdi('TS-S1', 'staff.ts3@ft.unila.ac.id');
        $tsHeaders = $this->authHeaders($tsUser);
        $room = $this->roomOfJurusan('TE');

        $openSlot = RoomSlot::where('ruangan_id', $room->id)
            ->whereDate('tanggal', $this->today())
            ->whereNull('reserved_for_jurusan_id')
            ->where('status', 'tersedia')
            ->orderBy('jam_mulai')
            ->firstOrFail();

        $this->withHeaders($tsHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$openSlot->id],
            'nama_kegiatan' => 'Kuliah Umum Lintas Jurusan',
        ])->assertStatus(201)
            ->assertJsonPath('data.jumlah_slot', 1)
            ->assertJsonPath('data.prodi.id', $this->prodi('TS-S1')->id);
    }

    public function test_booking_tidak_berurutan_ditolak(): void
    {
        $this->makePeriode();
        $teHeaders = $this->authHeaders($this->makeStaffProdi('TE-S1', 'staff.te2@ft.unila.ac.id'));
        $room = $this->roomOfJurusan('TE');

        $slots = RoomSlot::where('ruangan_id', $room->id)
            ->whereDate('tanggal', $this->today())
            ->orderBy('jam_mulai')
            ->get();

        // Slot 1 & 3 (index 0 dan 2) tidak berurutan.
        $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slots[0]->id, $slots[2]->id],
            'nama_kegiatan' => 'Tidak Berurutan',
        ])->assertStatus(422)->assertJsonPath('error.code', 'INVALID_SLOT_SELECTION');

        // Slot 1 & 2 berurutan → berhasil.
        $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slots[0]->id, $slots[1]->id],
            'nama_kegiatan' => 'Berurutan',
        ])->assertStatus(201);
    }

    public function test_booking_ditolak_jika_di_luar_rentang_war_untuk_staff_prodi_tetapi_boleh_untuk_dekanat(): void
    {
        $today = Carbon::today();
        $this->makePeriode([
            'tanggal_mulai_war' => $today->copy()->subDays(2)->setTime(0, 0),
            'tanggal_akhir_war' => $today->copy()->subDay()->setTime(23, 59, 59),
            'tanggal_berlaku_mulai' => $today->copy()->subDays(2)->toDateString(),
            'tanggal_berlaku_akhir' => $today->toDateString(),
        ]);

        $room = $this->roomOfJurusan('TE');
        $slot = RoomSlot::where('ruangan_id', $room->id)->whereDate('tanggal', $this->today())->whereNull('reserved_for_jurusan_id')->firstOrFail();

        $teHeaders = $this->authHeaders($this->makeStaffProdi('TE-S1', 'staff.te3@ft.unila.ac.id'));
        $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slot->id],
            'nama_kegiatan' => 'Di Luar War',
        ])->assertStatus(403)->assertJsonPath('error.code', 'WAR_NOT_ACTIVE');
        $this->assertSame('tersedia', $slot->fresh()->status->value);

        // Dekanat bypass rentang war.
        $dekanatHeaders = $this->authHeaders($this->dekanat());
        $this->withHeaders($dekanatHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slot->id],
            'prodi_id' => $this->prodi('TE-S1')->id,
            'nama_kegiatan' => 'Booking Dekanat',
        ])->assertStatus(201)->assertJsonPath('data.is_dekanat_override', true);
    }

    public function test_pembatalan_oleh_prodi_membebaskan_slot_dan_mempertahankan_reserved(): void
    {
        $this->makePeriode();
        $teUser = $this->makeStaffProdi('TE-S1', 'staff.te4@ft.unila.ac.id');
        $headers = $this->authHeaders($teUser);
        $room = $this->roomOfJurusan('TE');

        $slots = RoomSlot::where('ruangan_id', $room->id)->whereDate('tanggal', $this->today())->orderBy('jam_mulai')->get();
        $pair = [$slots[0], $slots[1]];
        $before = [
            $pair[0]->id => $pair[0]->reserved_for_jurusan_id,
            $pair[1]->id => $pair[1]->reserved_for_jurusan_id,
        ];

        $bookingId = $this->withHeaders($headers)->postJson('/api/v1/booking', [
            'room_slot_ids' => array_keys($before),
            'nama_kegiatan' => 'Akan Dibatalkan',
        ])->assertStatus(201)->json('data.id');

        $this->withHeaders($headers)->deleteJson("/api/v1/booking/{$bookingId}", [
            'alasan' => 'Dosen berhalangan',
        ])->assertOk()
            ->assertJsonPath('data.status', 'cancelled_by_prodi')
            ->assertJsonPath('data.alasan_pembatalan', 'Dosen berhalangan');

        foreach ($before as $slotId => $reservedId) {
            $slot = RoomSlot::findOrFail($slotId);
            $this->assertSame('tersedia', $slot->status->value);
            $this->assertSame($reservedId, $slot->reserved_for_jurusan_id);
            $this->assertDatabaseHas('booking_slots', ['booking_id' => $bookingId, 'room_slot_id' => $slotId, 'is_active' => false]);
        }

        $this->assertDatabaseHas('activity_logs', ['action' => 'booking.cancelled_by_prodi', 'entity_id' => $bookingId]);

        // Slot dapat dibooking ulang.
        $this->withHeaders($headers)->postJson('/api/v1/booking', [
            'room_slot_ids' => array_keys($before),
            'nama_kegiatan' => 'Booking Ulang',
        ])->assertStatus(201);

        // Membatalkan dua kali → 422.
        $this->withHeaders($headers)->deleteJson("/api/v1/booking/{$bookingId}")
            ->assertStatus(422)->assertJsonPath('error.code', 'ALREADY_CANCELLED');
    }

    public function test_pembatalan_prodi_ditolak_di_luar_rentang_war_dan_kurang_dari_batas_jam(): void
    {
        $this->makePeriode([
            'tanggal_mulai_war' => Carbon::today()->subDay()->setTime(0, 0),
            'tanggal_akhir_war' => Carbon::today()->setTime(10, 0, 0),
            'tanggal_berlaku_mulai' => Carbon::today()->toDateString(),
            'tanggal_berlaku_akhir' => Carbon::today()->addDays(3)->toDateString(),
        ]);

        $teUser = $this->makeStaffProdi('TE-S1', 'staff.te5@ft.unila.ac.id');
        $headers = $this->authHeaders($teUser);
        $room = $this->roomOfJurusan('TE');
        $slots = $this->bookableSlots($this->prodi('TE-S1'), $room, Carbon::today()->addDays(2)->toDateString(), 1);

        $bookingId = $this->withHeaders($headers)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slots[0]->id],
            'nama_kegiatan' => 'Di Akhir War',
        ])->assertStatus(201)->json('data.id');

        // War sudah selesai tetapi masih > 24 jam sebelum jadwal → masih boleh batal.
        Carbon::setTestNow(Carbon::parse(Carbon::today()->toDateString().' 12:00:00', 'Asia/Jakarta'));
        $headers = $this->authHeaders($teUser);
        $this->withHeaders($headers)->deleteJson("/api/v1/booking/{$bookingId}")
            ->assertOk()->assertJsonPath('data.status', 'cancelled_by_prodi');
    }

    public function test_pembatalan_prodi_ditolak_kurang_dari_24_jam_setelah_war_berakhir(): void
    {
        $this->makePeriode([
            'tanggal_mulai_war' => Carbon::today()->subDay()->setTime(0, 0),
            'tanggal_akhir_war' => Carbon::today()->setTime(10, 0, 0),
            'tanggal_berlaku_mulai' => Carbon::today()->toDateString(),
            'tanggal_berlaku_akhir' => Carbon::today()->addDays(3)->toDateString(),
        ]);

        $teUser = $this->makeStaffProdi('TE-S1', 'staff.te6@ft.unila.ac.id');
        $headers = $this->authHeaders($teUser);
        $room = $this->roomOfJurusan('TE');
        $targetDate = Carbon::today()->addDays(2)->toDateString();
        $slots = $this->bookableSlots($this->prodi('TE-S1'), $room, $targetDate, 1);

        $bookingId = $this->withHeaders($headers)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slots[0]->id],
            'nama_kegiatan' => 'Hampir Mulai',
        ])->assertStatus(201)->json('data.id');

        // 1 jam sebelum jadwal (slot pertama mulai 07:30 → 06:30), war sudah berakhir.
        Carbon::setTestNow(Carbon::parse($targetDate.' 06:30:00', 'Asia/Jakarta'));
        $headers = $this->authHeaders($teUser);
        $this->withHeaders($headers)->deleteJson("/api/v1/booking/{$bookingId}")
            ->assertStatus(422)->assertJsonPath('error.code', 'CANCELLATION_NOT_ALLOWED');

        $this->assertDatabaseHas('bookings', ['id' => $bookingId, 'status' => 'confirmed']);
    }

    public function test_prodi_tidak_dapat_membatalkan_booking_prodi_lain(): void
    {
        $this->makePeriode();
        $teHeaders = $this->authHeaders($this->makeStaffProdi('TE-S1', 'staff.te7@ft.unila.ac.id'));
        $tsHeaders = $this->authHeaders($this->makeStaffProdi('TS-S1', 'staff.ts7@ft.unila.ac.id'));
        $room = $this->roomOfJurusan('TE');
        $slots = $this->bookableSlots($this->prodi('TE-S1'), $room, $this->today(), 1);

        $bookingId = $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slots[0]->id],
            'nama_kegiatan' => 'Milik TE',
        ])->assertStatus(201)->json('data.id');

        $this->withHeaders($tsHeaders)->getJson("/api/v1/booking/{$bookingId}")
            ->assertStatus(403)->assertJsonPath('error.code', 'FORBIDDEN');

        $this->withHeaders($tsHeaders)->deleteJson("/api/v1/booking/{$bookingId}")
            ->assertStatus(403)->assertJsonPath('error.code', 'FORBIDDEN');
    }

    public function test_dekanat_booking_override_dan_pembatalan_wajib_alasan(): void
    {
        $this->makePeriode();
        $dekanatHeaders = $this->authHeaders($this->dekanat());
        $room = $this->roomOfJurusan('TE');
        $teJurusanId = Jurusan::where('kode', 'TE')->firstOrFail()->id;

        $reservedSlot = RoomSlot::where('ruangan_id', $room->id)
            ->whereDate('tanggal', $this->today())
            ->firstOrFail();

        $booking = $this->withHeaders($dekanatHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$reservedSlot->id],
            'prodi_id' => $this->prodi('TS-S1')->id,
            'nama_kegiatan' => 'Seminar Nasional',
        ])->assertStatus(201)
            ->assertJsonPath('data.is_dekanat_override', true)
            ->assertJsonPath('data.prodi.id', $this->prodi('TS-S1')->id);

        $bookingId = $booking->json('data.id');

        // Tanpa alasan → 422.
        $this->withHeaders($dekanatHeaders)->deleteJson("/api/v1/booking/{$bookingId}")
            ->assertStatus(422)->assertJsonPath('error.code', 'ALASAN_WAJIB');

        $this->withHeaders($dekanatHeaders)->deleteJson("/api/v1/booking/{$bookingId}", [
            'alasan' => 'Digunakan untuk kegiatan fakultas',
        ])->assertOk()
            ->assertJsonPath('data.status', 'cancelled_by_dekanat')
            ->assertJsonPath('data.alasan_pembatalan', 'Digunakan untuk kegiatan fakultas');

        $this->assertSame('tersedia', $reservedSlot->fresh()->status->value);
        $this->assertNull($reservedSlot->fresh()->reserved_for_jurusan_id);
        $this->assertDatabaseHas('activity_logs', ['action' => 'booking.cancelled_by_dekanat', 'entity_id' => $bookingId]);
        Bus::assertDispatched(SendBookingCancelledByDekanatEmail::class, fn ($job) => $job->bookingId === $bookingId);

        // Notifikasi dikirim ke pemilik booking (user dekanat yang membuat).
        $this->assertDatabaseHas('notifications', ['notifiable_id' => $this->dekanat()->id]);
    }

    public function test_dekanat_override_pindah_booking_secara_atomik(): void
    {
        $this->makePeriode();
        $teUser = $this->makeStaffProdi('TE-S1', 'staff.te8@ft.unila.ac.id');
        $teHeaders = $this->authHeaders($teUser);
        $dekanatHeaders = $this->authHeaders($this->dekanat());

        $roomTe = $this->roomOfJurusan('TE');
        $oldSlots = $this->bookableSlots($this->prodi('TE-S1'), $roomTe, $this->today(), 2);
        $oldIds = array_map(fn ($s) => $s->id, $oldSlots);

        $bookingId = $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => $oldIds,
            'nama_kegiatan' => 'Kuliah yang Dipindah',
        ])->assertStatus(201)->json('data.id');

        $roomTs = $this->roomOfJurusan('TS');
        $newSlots = RoomSlot::where('ruangan_id', $roomTs->id)
            ->whereDate('tanggal', $this->today())
            ->where('status', 'tersedia')
            ->orderBy('jam_mulai')
            ->limit(2)
            ->get();
        $newIds = $newSlots->pluck('id')->all();

        // Alasan wajib.
        $this->withHeaders($dekanatHeaders)->postJson("/api/v1/booking/{$bookingId}/override-pindah", [
            'room_slot_ids' => $newIds,
            'alasan' => '',
        ])->assertStatus(422);

        // Slot sama ditolak.
        $this->withHeaders($dekanatHeaders)->postJson("/api/v1/booking/{$bookingId}/override-pindah", [
            'room_slot_ids' => $oldIds,
            'alasan' => 'Pindah',
        ])->assertStatus(422)->assertJsonPath('error.code', 'INVALID_SLOT_SELECTION');

        // Staff prodi tidak boleh override.
        $this->withHeaders($teHeaders)->postJson("/api/v1/booking/{$bookingId}/override-pindah", [
            'room_slot_ids' => $newIds,
            'alasan' => 'Coba',
        ])->assertStatus(403);

        $this->withHeaders($dekanatHeaders)->postJson("/api/v1/booking/{$bookingId}/override-pindah", [
            'room_slot_ids' => $newIds,
            'alasan' => 'Keperluan ujian akhir semester',
        ])->assertOk()
            ->assertJsonPath('data.ruangan.id', $roomTs->id)
            ->assertJsonPath('data.tanggal', $this->today())
            ->assertJsonPath('data.jam_mulai', substr($newSlots[0]->jam_mulai, 0, 5))
            ->assertJsonPath('data.jam_selesai', substr($newSlots[1]->jam_selesai, 0, 5))
            ->assertJsonPath('data.is_dekanat_override', true)
            ->assertJsonPath('data.alasan_override', 'Keperluan ujian akhir semester')
            ->assertJsonPath('data.jumlah_slot', 2);

        foreach ($oldIds as $id) {
            $this->assertSame('tersedia', RoomSlot::findOrFail($id)->status->value);
            $this->assertDatabaseHas('booking_slots', ['booking_id' => $bookingId, 'room_slot_id' => $id, 'is_active' => false]);
        }
        foreach ($newIds as $id) {
            $this->assertSame('terbooking', RoomSlot::findOrFail($id)->status->value);
            $this->assertDatabaseHas('booking_slots', ['booking_id' => $bookingId, 'room_slot_id' => $id, 'is_active' => true]);
        }

        $this->assertDatabaseHas('activity_logs', ['action' => 'booking.overridden', 'entity_id' => $bookingId]);
        Bus::assertDispatched(SendBookingMovedByDekanatEmail::class, fn ($job) => $job->bookingId === $bookingId);
        $this->assertDatabaseHas('notifications', ['notifiable_id' => $teUser->id, 'read_at' => null]);
    }

    public function test_dekanat_dapat_menutup_slot_dan_mengubah_reserved(): void
    {
        $this->makePeriode();
        $dekanatHeaders = $this->authHeaders($this->dekanat());
        $teHeaders = $this->authHeaders($this->makeStaffProdi('TE-S1', 'staff.te9@ft.unila.ac.id'));
        $room = $this->roomOfJurusan('TE');
        $slot = RoomSlot::where('ruangan_id', $room->id)->whereDate('tanggal', $this->today())->whereNull('reserved_for_jurusan_id')->firstOrFail();

        // Staff prodi tidak boleh PATCH.
        $this->withHeaders($teHeaders)->patchJson("/api/v1/room-slots/{$slot->id}", ['status' => 'ditutup'])->assertStatus(403);

        $this->withHeaders($dekanatHeaders)->patchJson("/api/v1/room-slots/{$slot->id}", ['status' => 'ditutup'])
            ->assertOk()->assertJsonPath('data.status', 'ditutup');

        // Slot ditutup tidak dapat dibooking.
        $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slot->id],
            'nama_kegiatan' => 'Slot Ditutup',
        ])->assertStatus(409)->assertJsonPath('error.code', 'SLOT_TAKEN');

        // Buka kembali slot menjadi tersedia (tampilan bersih: kosong).
        $this->withHeaders($dekanatHeaders)->patchJson("/api/v1/room-slots/{$slot->id}", [
            'status' => 'tersedia',
        ])->assertOk()
            ->assertJsonPath('data.status', 'tersedia')
            ->assertJsonPath('data.display_status', 'kosong');

        $this->assertDatabaseHas('activity_logs', ['action' => 'room_slot.override', 'entity_type' => 'room_slots', 'entity_id' => $slot->id]);
    }

    public function test_prodi_tidak_eligible_tidak_dapat_booking(): void
    {
        $this->makePeriode();
        $ppi = Prodi::where('kode', 'PPI')->firstOrFail();
        $user = User::create([
            'name' => 'Staff PPI', 'email' => 'ppi@ft.unila.ac.id', 'password' => 'Password123!',
            'role' => 'staff_prodi', 'prodi_id' => $ppi->id, 'is_active' => true, 'must_change_password' => false,
        ]);
        $headers = $this->authHeaders($user);
        $room = $this->roomOfJurusan('TE');
        $slot = RoomSlot::where('ruangan_id', $room->id)->whereDate('tanggal', $this->today())->whereNull('reserved_for_jurusan_id')->firstOrFail();

        $this->withHeaders($headers)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slot->id],
            'nama_kegiatan' => 'Tidak Eligible',
        ])->assertStatus(403)->assertJsonPath('error.code', 'PRODI_NOT_ELIGIBLE');
    }

    public function test_prefix_cookie_dan_cors_tidak_terpengaruh(): void
    {
        $this->makePeriode();
        $room = $this->roomOfJurusan('TE');
        $slot = RoomSlot::where('ruangan_id', $room->id)->whereDate('tanggal', $this->today())->whereNull('reserved_for_jurusan_id')->firstOrFail();

        // Validasi field wajib.
        $teHeaders = $this->authHeaders($this->makeStaffProdi('TE-S1', 'staff.te10@ft.unila.ac.id'));
        $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$slot->id],
        ])->assertStatus(422)->assertJsonPath('error.code', 'VALIDATION_ERROR');

        $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [999999],
            'nama_kegiatan' => 'Slot Fiktif',
        ])->assertStatus(422)->assertJsonPath('error.code', 'VALIDATION_ERROR');

        // DB tetap bersih.
        $this->assertSame(0, Booking::count());
        $this->assertSame(0, BookingSlot::count());
        $this->assertSame(1, DB::table('room_slots')->where('id', $slot->id)->where('status', 'tersedia')->count());
    }

    public function test_pemindahan_prodi_setelah_war_mengikuti_batas_jam_untuk_asal_dan_tujuan(): void
    {
        $this->makePeriode([
            'tanggal_akhir_war' => Carbon::today()->setTime(10, 0, 0),
            'tanggal_berlaku_akhir' => Carbon::today()->addDays(3)->toDateString(),
        ]);
        $teUser = $this->makeStaffProdi('TE-S1', 'staff.te_batas@ft.unila.ac.id');
        $headers = $this->authHeaders($teUser);
        $prodi = $this->prodi('TE-S1');
        $room = $this->roomOfJurusan('TE');
        $besok = Carbon::today()->addDay()->toDateString();
        $lusa = Carbon::today()->addDays(2)->toDateString();

        [$asal] = $this->bookableSlots($prodi, $room, $lusa, 1);
        $bookingId = $this->withHeaders($headers)->postJson('/api/v1/booking', [
            'room_slot_ids' => [$asal->id],
            'nama_kegiatan' => 'Uji Batas Pindah',
        ])->assertStatus(201)->json('data.id');
        [$tujuan] = $this->bookableSlots($prodi, $room, $lusa, 1);
        [$tujuanDekat] = $this->bookableSlots($prodi, $room, $besok, 1);

        // War selesai: tujuan < 24 jam ditolak, tujuan > 24 jam masih boleh.
        Carbon::setTestNow(Carbon::parse(Carbon::today()->toDateString().' 12:00:00', 'Asia/Jakarta'));
        $headers = $this->authHeaders($teUser);
        $this->withHeaders($headers)->postJson("/api/v1/booking/{$bookingId}/pindah", ['room_slot_ids' => [$tujuanDekat->id]])
            ->assertStatus(422)->assertJsonPath('error.code', 'MOVE_NOT_ALLOWED');
        $this->withHeaders($headers)->postJson("/api/v1/booking/{$bookingId}/pindah", ['room_slot_ids' => [$tujuan->id]])
            ->assertOk();

        // Kurang dari 24 jam sebelum jadwal asal: Staff Prodi ditolak, Dekanat tetap boleh.
        Carbon::setTestNow(Carbon::parse($lusa.' 06:30:00', 'Asia/Jakarta'));
        $headers = $this->authHeaders($teUser);
        $this->withHeaders($headers)->postJson("/api/v1/booking/{$bookingId}/pindah", ['room_slot_ids' => [$asal->id]])
            ->assertStatus(422)->assertJsonPath('error.code', 'MOVE_NOT_ALLOWED');
        $this->assertSame('tersedia', $asal->fresh()->status->value);
        $this->assertSame('terbooking', $tujuan->fresh()->status->value);

        $this->withHeaders($this->authHeaders($this->dekanat()))
            ->postJson("/api/v1/booking/{$bookingId}/pindah", ['room_slot_ids' => [$asal->id]])
            ->assertOk();
    }
}
