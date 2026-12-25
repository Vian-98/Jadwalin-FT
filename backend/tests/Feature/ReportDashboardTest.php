<?php

namespace Tests\Feature;

use App\Models\Prodi;
use Illuminate\Support\Facades\Bus;
use Tests\ApiTestCase;

class ReportDashboardTest extends ApiTestCase
{
    private function seedBooking(): void
    {
        Bus::fake();
        $this->makePeriode();
        $teHeaders = $this->authHeaders($this->makeStaffProdi('TE-S1'));
        $room = $this->ruang();
        $slots = $this->sesiSlots($room, now()->toDateString());

        $this->withHeaders($teHeaders)->postJson('/api/v1/booking', [
            'room_slot_ids' => array_map(fn ($s) => $s->id, $slots),
            'jumlah_mahasiswa' => 10,
            'nama_kegiatan' => 'Kuliah Laporan',
        ])->assertStatus(201);
    }

    public function test_dashboard_prodi_dan_dekanat(): void
    {
        $this->seedBooking();
        $teHeaders = $this->authHeaders(\App\Models\User::where('role', 'staff_prodi')->firstOrFail());
        $dekanatHeaders = $this->authHeaders($this->dekanat());

        $this->withHeaders($teHeaders)->getJson('/api/v1/dashboard/prodi')
            ->assertOk()
            ->assertJsonPath('data.prodi.kode', 'TE-S1')
            ->assertJsonPath('data.stats.total_booking_aktif', 1)
            ->assertJsonPath('data.stats.jadwal_hari_ini', 1)
            ->assertJsonPath('data.stats.total_slot_terpakai', 2)
            ->assertJsonPath('data.war.status', 'aktif')
            ->assertJsonPath('data.war.dalam_rentang_war', true)
            ->assertJsonCount(1, 'data.jadwal_hari_ini')
            ->assertJsonPath('data.jadwal_hari_ini.0.nama_kegiatan', 'Kuliah Laporan');

        $this->assertGreaterThan(0, $this->withHeaders($teHeaders)->getJson('/api/v1/dashboard/prodi')->json('data.war.detik_tersisa'));

        // Staff prodi tidak dapat mengakses dashboard dekanat.
        $this->withHeaders($teHeaders)->getJson('/api/v1/dashboard/dekanat')->assertStatus(403);

        $dekanat = $this->withHeaders($dekanatHeaders)->getJson('/api/v1/dashboard/dekanat')
            ->assertOk()
            ->assertJsonPath('data.stats.total_booking', 1)
            ->assertJsonPath('data.stats.booking_aktif', 1)
            ->assertJsonPath('data.stats.total_ruangan', 55)
            ->assertJsonPath('data.stats.total_slot_terpakai', 2);

        $this->assertCount(7, $dekanat->json('data.per_jurusan'));
        $this->assertNotEmpty($dekanat->json('data.top_ruangan'));
        $this->assertNotEmpty($dekanat->json('data.utilisasi_gedung'));
        $teRow = collect($dekanat->json('data.per_jurusan'))->firstWhere('nama', 'Teknik Elektro');
        $this->assertSame(1, $teRow['booking_aktif']);
        $this->assertSame(2, $teRow['slot_terpakai']);
    }

    public function test_dashboard_dekanat_tidak_dapat_diakses_staff_prodi(): void
    {
        $headers = $this->authHeaders($this->makeStaffProdi());
        $this->withHeaders($headers)->getJson('/api/v1/dashboard/dekanat')->assertStatus(403);
        $this->withHeaders($headers)->getJson('/api/v1/laporan/penggunaan')->assertStatus(403);
        $this->withHeaders($headers)->getJson('/api/v1/laporan/penggunaan/export?format=csv')->assertStatus(403);
        $this->withHeaders($headers)->getJson('/api/v1/laporan/log-aktivitas')->assertStatus(403);
    }

    public function test_laporan_penggunaan_dan_chart(): void
    {
        $this->seedBooking();
        $headers = $this->authHeaders($this->dekanat());

        $response = $this->withHeaders($headers)->getJson('/api/v1/laporan/penggunaan')
            ->assertOk()
            ->assertJsonPath('data.ringkasan.total_booking', 1)
            ->assertJsonPath('data.ringkasan.booking_aktif', 1)
            ->assertJsonPath('data.ringkasan.slot_terpakai', 2)
            ->assertJsonPath('data.ringkasan.total_slot_tersedia', 3850)
            ->assertJsonStructure([
                'data' => [
                    'ringkasan', 'periode', 'per_prodi', 'per_jurusan', 'per_gedung', 'per_ruangan',
                    'charts' => ['bar_gedung' => ['labels', 'series'], 'bar_jurusan', 'pie_prodi'],
                ],
                'meta' => ['current_page', 'last_page', 'per_page', 'total'],
            ]);

        $this->assertSame(1, $response->json('meta.total'));
        $this->assertSame('Teknik Elektro', $response->json('data.per_prodi.0.prodi'));
        $this->assertSame(2, $response->json('data.per_prodi.0.slot_terpakai'));
        // Grafik memuat semua prodi, tidak terpotong halaman tabel
        $this->assertSame(
            $response->json('data.ringkasan.slot_terpakai'),
            array_sum($response->json('data.charts.pie_prodi.series')),
        );
        $this->assertCount(count($response->json('data.charts.pie_prodi.labels')), $response->json('data.charts.pie_prodi.booking'));

        // Filter prodi lain → kosong.
        $this->withHeaders($headers)->getJson('/api/v1/laporan/penggunaan?prodi_id='.Prodi::where('kode', 'TS-S1')->first()->id)
            ->assertOk()
            ->assertJsonPath('data.ringkasan.total_booking', 0);
    }

    public function test_export_csv_dan_pdf(): void
    {
        $this->seedBooking();
        $headers = $this->authHeaders($this->dekanat());

        $csv = $this->withHeaders($headers)->get('/api/v1/laporan/penggunaan/export?format=csv')
            ->assertOk()
            ->assertHeader('Content-Type', 'text/csv; charset=UTF-8');
        $content = $csv->getContent();
        $this->assertStringContainsString('Laporan Penggunaan Ruangan', $content);
        $this->assertStringContainsString('Program Studi', $content);
        $this->assertStringContainsString('Teknik Elektro', $content);
        $this->assertStringContainsString('Gedung', $content);

        $pdf = $this->withHeaders($headers)->get('/api/v1/laporan/penggunaan/export?format=pdf')->assertOk();
        $this->assertStringStartsWith('%PDF', $pdf->getContent());
        $this->assertStringContainsString('application/pdf', $pdf->headers->get('Content-Type'));

        $this->withHeaders($headers)->getJson('/api/v1/laporan/penggunaan/export?format=xlsx')
            ->assertStatus(422)->assertJsonPath('error.code', 'INVALID_FORMAT');
    }

    public function test_log_aktivitas_paginasi_dan_filter_tanpa_endpoint_delete(): void
    {
        $this->seedBooking();
        $headers = $this->authHeaders($this->dekanat());

        $this->withHeaders($headers)->getJson('/api/v1/laporan/log-aktivitas?action=booking.created')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.action', 'booking.created')
            ->assertJsonPath('data.0.user_name', 'Staff Teknik Elektro');

        // Tanpa filter: termasuk jejak login.
        $all = $this->withHeaders($headers)->getJson('/api/v1/laporan/log-aktivitas')->assertOk();
        $this->assertGreaterThanOrEqual(3, $all->json('meta.total'));

        $this->withHeaders($headers)->getJson('/api/v1/laporan/log-aktivitas?action=booking.created')
            ->assertOk()->assertJsonPath('meta.total', 1);

        $this->withHeaders($headers)->getJson('/api/v1/laporan/log-aktivitas?action=booking.cancelled_by_prodi')
            ->assertOk()->assertJsonPath('meta.total', 0);

        $logins = $this->withHeaders($headers)->getJson('/api/v1/laporan/log-aktivitas?action=auth.*')
            ->assertOk();
        $this->assertGreaterThanOrEqual(2, $logins->json('meta.total'));

        $this->withHeaders($headers)->getJson('/api/v1/laporan/log-aktivitas?date_from='.now()->addDay()->toDateString())
            ->assertOk()->assertJsonPath('meta.total', 0);

        // Tidak ada endpoint DELETE untuk activity log.
        $logId = \App\Models\ActivityLog::first()->id;
        $this->withHeaders($headers)->deleteJson("/api/v1/laporan/log-aktivitas/{$logId}")->assertStatus(404);
        $this->withHeaders($headers)->deleteJson("/api/v1/laporan/log-aktivitas")->assertStatus(405);
    }

    public function test_notifikasi_marking_read(): void
    {
        $this->seedBooking();
        $teUser = \App\Models\User::where('role', 'staff_prodi')->firstOrFail();
        $headers = $this->authHeaders($teUser);

        $list = $this->withHeaders($headers)->getJson('/api/v1/notifications')
            ->assertOk()
            ->assertJsonPath('data.unread_count', 1);
        $notificationId = $list->json('data.items.0.id');
        $this->assertNotEmpty($notificationId);

        $this->withHeaders($headers)->postJson("/api/v1/notifications/{$notificationId}/read")
            ->assertOk()->assertJsonPath('data.unread_count', 0);

        $this->withHeaders($headers)->postJson('/api/v1/notifications/read-all')
            ->assertOk()->assertJsonPath('data.unread_count', 0);

        // Notifikasi user lain tidak bisa diakses.
        $otherHeaders = $this->authHeaders($this->dekanat());
        $this->withHeaders($otherHeaders)->postJson("/api/v1/notifications/{$notificationId}/read")
            ->assertStatus(404);
    }
}
