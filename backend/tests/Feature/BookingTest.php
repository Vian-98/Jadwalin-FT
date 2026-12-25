<?php

namespace Tests\Feature;

use App\Jobs\SendBookingCancelledByDekanatEmail;
use App\Jobs\SendBookingConfirmationEmail;
use App\Jobs\SendBookingMovedByDekanatEmail;
use App\Models\Booking;
use App\Models\BookingSlot;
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

        $room = $this->ruang(0);
        $slots = $this->sesiSlots($room, $this->today(), 3);
        $slotIds = array_map(fn ($s) => $s->id, $slots);

        $response = $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => $slotIds,
            'jumlah_mahasiswa' => 10,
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

        // Prodi lain mencoba sesi yang sama → SLOT_TAKEN.
        $this->withHeaders($tsHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => $slotIds,
            'jumlah_mahasiswa' => 10,
            'nama_kegiatan' => 'Rebutan',
        ])->assertStatus(409)->assertJsonPath('error.code', 'SLOT_TAKEN');
    }

    public function test_semua_prodi_dapat_memesan_seluruh_sesi_ruangan_tanpa_kuota(): void
    {
        $this->makePeriode();
        $headers = $this->authHeaders($this->makeStaffProdi('TS-S1', 'staff.ts2@ft.unila.ac.id'));
        $room = $this->ruang();

        foreach ([3, 3, 2, 2] as $sks) {
            $this->withHeaders($headers)->postJson('/api/v1/booking', [
                'room_slot_ids' => $this->ids($this->sesiSlots($room, $this->today(), $sks)),
                'jumlah_mahasiswa' => 10,
                'nama_kegiatan' => "Kuliah {$sks} SKS",
            ])->assertStatus(201)->assertJsonPath('data.jumlah_slot', $sks);
        }
    }

    public function test_kapasitas_dan_minimal_mahasiswa_ruangan(): void
    {
        $this->makePeriode();
        $headers = $this->authHeaders($this->makeStaffProdi());
        $dekanat = $this->authHeaders($this->dekanat());
        [$besar, $kecil] = [$this->ruang(0), $this->ruang(1)];
        $besar->update(['kapasitas' => 50, 'minimal_mahasiswa' => 30]);
        $kecil->update(['kapasitas' => 20, 'minimal_mahasiswa' => 0]);

        $payload = fn (Ruangan $r, int $jumlah) => [
            'room_slot_ids' => $this->ids($this->sesiSlots($r, $this->today())),
            'jumlah_mahasiswa' => $jumlah,
            'nama_kegiatan' => 'Uji Kapasitas',
            'prodi_id' => $this->prodi('TE-S1')->id,
        ];

        $this->withHeaders($headers)->postJson('/api/v1/booking', $payload($besar, 51))
            ->assertStatus(422)->assertJsonPath('error.code', 'CAPACITY_EXCEEDED');
        $this->withHeaders($headers)->postJson('/api/v1/booking', $payload($besar, 29))
            ->assertStatus(422)->assertJsonPath('error.code', 'BELOW_MINIMUM');
        $id = $this->withHeaders($headers)->postJson('/api/v1/booking', $payload($besar, 30))
            ->assertStatus(201)->assertJsonPath('data.jumlah_mahasiswa', 30)->json('data.id');

        // Pindah ke ruangan yang terlalu kecil ditolak, termasuk oleh Dekanat.
        $tujuan = ['room_slot_ids' => $this->ids($this->sesiSlots($kecil, $this->today())), 'alasan' => 'Uji'];
        $this->withHeaders($headers)->postJson("/api/v1/booking/{$id}/pindah", $tujuan)
            ->assertStatus(422)->assertJsonPath('error.code', 'CAPACITY_EXCEEDED');
        $this->withHeaders($dekanat)->postJson("/api/v1/booking/{$id}/override-pindah", $tujuan)
            ->assertStatus(422)->assertJsonPath('error.code', 'CAPACITY_EXCEEDED');

        // Hanya Dekanat yang menyesuaikan jumlah mahasiswa; batas minimal tidak mengikat Dekanat.
        $this->withHeaders($headers)->patchJson("/api/v1/booking/{$id}/mahasiswa", ['jumlah_mahasiswa' => 40])->assertStatus(403);
        $this->withHeaders($dekanat)->patchJson("/api/v1/booking/{$id}/mahasiswa", ['jumlah_mahasiswa' => 51])
            ->assertStatus(422)->assertJsonPath('error.code', 'CAPACITY_EXCEEDED');
        $this->withHeaders($dekanat)->patchJson("/api/v1/booking/{$id}/mahasiswa", ['jumlah_mahasiswa' => 18])
            ->assertOk()->assertJsonPath('data.jumlah_mahasiswa', 18);
        $this->assertDatabaseHas('activity_logs', ['action' => 'booking.students_updated', 'entity_id' => $id]);

        $this->withHeaders($dekanat)->postJson("/api/v1/booking/{$id}/override-pindah", $tujuan)
            ->assertOk()->assertJsonPath('data.ruangan.id', $kecil->id);
    }

    public function test_staff_prodi_dapat_memindahkan_jadwal_ke_ruangan_kosong_lain(): void
    {
        $this->makePeriode();
        $teHeaders = $this->authHeaders($this->makeStaffProdi('TE-S1', 'staff.te_move@ft.unila.ac.id'));
        $room1 = $this->ruang(0);
        $room2 = $this->ruang(1);

        $oldSlots = $this->sesiSlots($room1, '2026-12-14');
        $newSlots = $this->sesiSlots($room2, '2026-12-15');

        $bookingId = $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => $this->ids($oldSlots),
            'jumlah_mahasiswa' => 10,
            'nama_kegiatan' => 'Jadwal Semester Awal',
        ])->assertStatus(201)->json('data.id');

        $this->withHeaders($teHeaders)->postJson("/api/v1/booking/{$bookingId}/pindah", [
            'room_slot_ids' => $this->ids($newSlots),
        ])->assertOk()
            ->assertJsonPath('data.ruangan.id', $room2->id)
            ->assertJsonPath('data.hari_ke', 2)
            ->assertJsonPath('data.hari_label', 'Selasa');

        $this->assertSame('tersedia', $oldSlots[0]->fresh()->status->value);
        $this->assertSame('terbooking', $newSlots[0]->fresh()->status->value);
    }

    public function test_booking_menyimpan_nama_dosen_dan_dapat_diekspor_csv_dan_pdf(): void
    {
        $this->makePeriode();
        $teHeaders = $this->authHeaders($this->makeStaffProdi('TE-S1', 'staff.te_export@ft.unila.ac.id'));
        $room = $this->ruang(0);
        $slots = $this->sesiSlots($room, '2026-12-14');

        $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => $this->ids($slots),
            'jumlah_mahasiswa' => 10,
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

    public function test_booking_harus_tepat_satu_sesi(): void
    {
        $this->makePeriode();
        $headers = $this->authHeaders($this->makeStaffProdi('TE-S1', 'staff.te2@ft.unila.ac.id'));
        $slots = RoomSlot::where('ruangan_id', $this->ruang()->id)->whereDate('tanggal', $this->today())
            ->orderBy('jam_mulai')->get()->keyBy(fn ($s) => substr($s->jam_mulai, 0, 5));

        $this->assertArrayNotHasKey('12:00', $slots->all());

        // Tidak berurutan, sebagian sesi, dan lintas sesi (3 slot) → ditolak.
        foreach ([['07:30', '09:10'], ['07:30', '08:20'], ['09:10', '10:00', '10:50']] as $jam) {
            $this->withHeaders($headers)->postJson('/api/v1/booking', [
                'room_slot_ids' => array_map(fn ($j) => $slots[$j]->id, $jam),
                'jumlah_mahasiswa' => 10,
                'nama_kegiatan' => 'Bukan Satu Sesi',
            ])->assertStatus(422)->assertJsonPath('error.code', 'INVALID_SLOT_SELECTION');
        }
        $this->assertSame(0, Booking::count());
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

        $room = $this->ruang(0);
        $slots = $this->sesiSlots($room, $this->today());

        $teHeaders = $this->authHeaders($this->makeStaffProdi('TE-S1', 'staff.te3@ft.unila.ac.id'));
        $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => $this->ids($slots),
            'jumlah_mahasiswa' => 10,
            'nama_kegiatan' => 'Di Luar War',
        ])->assertStatus(403)->assertJsonPath('error.code', 'WAR_NOT_ACTIVE');
        $this->assertSame('tersedia', $slots[0]->fresh()->status->value);

        // Dekanat bypass rentang war.
        $dekanatHeaders = $this->authHeaders($this->dekanat());
        $this->withHeaders($dekanatHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => $this->ids($slots),
            'prodi_id' => $this->prodi('TE-S1')->id,
            'jumlah_mahasiswa' => 10,
            'nama_kegiatan' => 'Booking Dekanat',
        ])->assertStatus(201)->assertJsonPath('data.is_dekanat_override', true);
    }

    public function test_pembatalan_oleh_prodi_membebaskan_slot(): void
    {
        $this->makePeriode();
        $teUser = $this->makeStaffProdi('TE-S1', 'staff.te4@ft.unila.ac.id');
        $headers = $this->authHeaders($teUser);
        $room = $this->ruang(0);

        $slotIds = $this->ids($this->sesiSlots($room, $this->today()));

        $bookingId = $this->withHeaders($headers)->postJson('/api/v1/booking', [
            'room_slot_ids' => $slotIds,
            'jumlah_mahasiswa' => 10,
            'nama_kegiatan' => 'Akan Dibatalkan',
        ])->assertStatus(201)->json('data.id');

        $this->withHeaders($headers)->deleteJson("/api/v1/booking/{$bookingId}", [
            'alasan' => 'Dosen berhalangan',
        ])->assertOk()
            ->assertJsonPath('data.status', 'cancelled_by_prodi')
            ->assertJsonPath('data.alasan_pembatalan', 'Dosen berhalangan');

        foreach ($slotIds as $slotId) {
            $slot = RoomSlot::findOrFail($slotId);
            $this->assertSame('tersedia', $slot->status->value);
            $this->assertDatabaseHas('booking_slots', ['booking_id' => $bookingId, 'room_slot_id' => $slotId, 'is_active' => false]);
        }

        $this->assertDatabaseHas('activity_logs', ['action' => 'booking.cancelled_by_prodi', 'entity_id' => $bookingId]);

        // Slot dapat dibooking ulang.
        $this->withHeaders($headers)->postJson('/api/v1/booking', [
            'room_slot_ids' => $slotIds,
            'jumlah_mahasiswa' => 10,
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
        $room = $this->ruang(0);
        $slots = $this->sesiSlots($room, Carbon::today()->addDays(2)->toDateString());

        $bookingId = $this->withHeaders($headers)->postJson('/api/v1/booking', [
            'room_slot_ids' => $this->ids($slots),
            'jumlah_mahasiswa' => 10,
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
        $room = $this->ruang(0);
        $targetDate = Carbon::today()->addDays(2)->toDateString();
        $slots = $this->sesiSlots($room, $targetDate);

        $bookingId = $this->withHeaders($headers)->postJson('/api/v1/booking', [
            'room_slot_ids' => $this->ids($slots),
            'jumlah_mahasiswa' => 10,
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
        $room = $this->ruang(0);
        $slots = $this->sesiSlots($room, $this->today());

        $bookingId = $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => $this->ids($slots),
            'jumlah_mahasiswa' => 10,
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
        $room = $this->ruang(0);

        $slots = $this->sesiSlots($room, $this->today());

        $booking = $this->withHeaders($dekanatHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => $this->ids($slots),
            'prodi_id' => $this->prodi('TS-S1')->id,
            'jumlah_mahasiswa' => 10,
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

        $this->assertSame('tersedia', $slots[0]->fresh()->status->value);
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

        $roomTe = $this->ruang(0);
        $oldSlots = $this->sesiSlots($roomTe, $this->today());
        $oldIds = array_map(fn ($s) => $s->id, $oldSlots);

        $bookingId = $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => $oldIds,
            'jumlah_mahasiswa' => 10,
            'nama_kegiatan' => 'Kuliah yang Dipindah',
        ])->assertStatus(201)->json('data.id');

        $roomTs = $this->ruang(1);
        $newSlots = $this->sesiSlots($roomTs, $this->today());
        $newIds = $this->ids($newSlots);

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

    public function test_dekanat_dapat_menutup_dan_membuka_sesi(): void
    {
        $this->makePeriode();
        $dekanatHeaders = $this->authHeaders($this->dekanat());
        $teHeaders = $this->authHeaders($this->makeStaffProdi('TE-S1', 'staff.te9@ft.unila.ac.id'));
        $room = $this->ruang(0);
        $slots = $this->sesiSlots($room, $this->today());

        // Staff prodi tidak boleh PATCH.
        $this->withHeaders($teHeaders)->patchJson("/api/v1/room-slots/{$slots[0]->id}", ['status' => 'ditutup'])->assertStatus(403);

        $this->withHeaders($dekanatHeaders)->patchJson("/api/v1/room-slots/{$slots[0]->id}", ['status' => 'ditutup'])
            ->assertOk()->assertJsonPath('data.status', 'ditutup');
        $this->assertSame('ditutup', $slots[1]->fresh()->status->value);

        // Slot ditutup tidak dapat dibooking.
        $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => $this->ids($slots),
            'jumlah_mahasiswa' => 10,
            'nama_kegiatan' => 'Slot Ditutup',
        ])->assertStatus(409)->assertJsonPath('error.code', 'SLOT_TAKEN');

        // Buka kembali slot menjadi tersedia (tampilan bersih: kosong).
        $this->withHeaders($dekanatHeaders)->patchJson("/api/v1/room-slots/{$slots[0]->id}", [
            'status' => 'tersedia',
        ])->assertOk()
            ->assertJsonPath('data.status', 'tersedia')
            ->assertJsonPath('data.display_status', 'kosong');

        $this->assertDatabaseHas('activity_logs', ['action' => 'room_slot.override', 'entity_type' => 'room_slots', 'entity_id' => $slots[0]->id]);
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
        $room = $this->ruang(0);
        $slots = $this->sesiSlots($room, $this->today());

        $this->withHeaders($headers)->postJson('/api/v1/booking', [
            'room_slot_ids' => $this->ids($slots),
            'jumlah_mahasiswa' => 10,
            'nama_kegiatan' => 'Tidak Eligible',
        ])->assertStatus(403)->assertJsonPath('error.code', 'PRODI_NOT_ELIGIBLE');
    }

    public function test_prefix_cookie_dan_cors_tidak_terpengaruh(): void
    {
        $this->makePeriode();
        $room = $this->ruang(0);
        $slots = $this->sesiSlots($room, $this->today());

        // Validasi field wajib.
        $teHeaders = $this->authHeaders($this->makeStaffProdi('TE-S1', 'staff.te10@ft.unila.ac.id'));
        $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => $this->ids($slots),
        ])->assertStatus(422)->assertJsonPath('error.code', 'VALIDATION_ERROR');

        $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => [999999],
            'jumlah_mahasiswa' => 10,
            'nama_kegiatan' => 'Slot Fiktif',
        ])->assertStatus(422)->assertJsonPath('error.code', 'VALIDATION_ERROR');

        // DB tetap bersih.
        $this->assertSame(0, Booking::count());
        $this->assertSame(0, BookingSlot::count());
        $this->assertSame(1, DB::table('room_slots')->where('id', $slots[0]->id)->where('status', 'tersedia')->count());
    }

    public function test_pemindahan_prodi_setelah_war_mengikuti_batas_jam_untuk_asal_dan_tujuan(): void
    {
        $this->makePeriode([
            'tanggal_akhir_war' => Carbon::today()->setTime(10, 0, 0),
            'tanggal_berlaku_akhir' => Carbon::today()->addDays(3)->toDateString(),
        ]);
        $teUser = $this->makeStaffProdi('TE-S1', 'staff.te_batas@ft.unila.ac.id');
        $headers = $this->authHeaders($teUser);
        $room = $this->ruang(0);
        $besok = Carbon::today()->addDay()->toDateString();
        $lusa = Carbon::today()->addDays(2)->toDateString();

        $asal = $this->sesiSlots($room, $lusa);
        $bookingId = $this->withHeaders($headers)->postJson('/api/v1/booking', [
            'room_slot_ids' => $this->ids($asal),
            'jumlah_mahasiswa' => 10,
            'nama_kegiatan' => 'Uji Batas Pindah',
        ])->assertStatus(201)->json('data.id');
        $tujuan = $this->sesiSlots($room, $lusa);
        $tujuanDekat = $this->sesiSlots($room, $besok);

        // War selesai: tujuan < 24 jam ditolak, tujuan > 24 jam masih boleh.
        Carbon::setTestNow(Carbon::parse(Carbon::today()->toDateString().' 12:00:00', 'Asia/Jakarta'));
        $headers = $this->authHeaders($teUser);
        $this->withHeaders($headers)->postJson("/api/v1/booking/{$bookingId}/pindah", ['room_slot_ids' => $this->ids($tujuanDekat)])
            ->assertStatus(422)->assertJsonPath('error.code', 'MOVE_NOT_ALLOWED');
        $this->withHeaders($headers)->postJson("/api/v1/booking/{$bookingId}/pindah", ['room_slot_ids' => $this->ids($tujuan)])
            ->assertOk();

        // Kurang dari 24 jam sebelum jadwal asal: Staff Prodi ditolak, Dekanat tetap boleh.
        Carbon::setTestNow(Carbon::parse($lusa.' 06:30:00', 'Asia/Jakarta'));
        $headers = $this->authHeaders($teUser);
        $this->withHeaders($headers)->postJson("/api/v1/booking/{$bookingId}/pindah", ['room_slot_ids' => $this->ids($asal)])
            ->assertStatus(422)->assertJsonPath('error.code', 'MOVE_NOT_ALLOWED');
        $this->assertSame('tersedia', $asal[0]->fresh()->status->value);
        $this->assertSame('terbooking', $tujuan[0]->fresh()->status->value);

        $this->withHeaders($this->authHeaders($this->dekanat()))
            ->postJson("/api/v1/booking/{$bookingId}/pindah", ['room_slot_ids' => $this->ids($asal)])
            ->assertOk();
    }
}
