<?php

namespace Tests;

use App\Enums\StatusPeriodeWar;
use App\Jobs\SendBookingCancelledByDekanatEmail;
use App\Jobs\SendBookingConfirmationEmail;
use App\Jobs\SendBookingMovedByDekanatEmail;
use App\Jobs\SendPasswordResetEmail;
use App\Jobs\SendTemporaryPasswordEmail;
use App\Models\Gedung;
use App\Models\Jurusan;
use App\Models\PeriodeWar;
use App\Models\Prodi;
use App\Models\RoomSlot;
use App\Models\Ruangan;
use App\Models\User;
use App\Services\SlotGeneratorService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

abstract class ApiTestCase extends TestCase
{
    use RefreshDatabase;

    protected bool $seed = true;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow(Carbon::parse('2026-12-18 09:00:00', 'Asia/Jakarta'));
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    /**
     * RequestGuard menyimpan user yang sudah di-resolve antar request dalam satu test.
     * Reset guard setiap kali header (termasuk Authorization) berubah.
     */
    public function withHeaders(array $headers)
    {
        $this->app['auth']->forgetGuards();

        return parent::withHeaders($headers);
    }

    protected function dekanat(): User
    {
        return User::where('email', config('jadwalin.dekanat.email'))->firstOrFail();
    }

    protected function makeStaffProdi(string $kodeProdi = 'TE-S1', string $email = 'staff.te@ft.unila.ac.id', string $password = 'Password123!'): User
    {
        $prodi = Prodi::where('kode', $kodeProdi)->firstOrFail();

        $user = User::create([
            'name' => 'Staff '.$prodi->nama,
            'email' => $email,
            'password' => Hash::make($password),
            'role' => 'staff_prodi',
            'prodi_id' => $prodi->id,
            'is_active' => true,
            'must_change_password' => false,
        ]);
        $user->syncRoles(['staff_prodi']);

        return $user;
    }

    protected function loginToken(string $email, string $password): array
    {
        $response = $this->postJson('/api/v1/auth/login', [
            'email' => $email,
            'password' => $password,
        ]);

        return [$response, $response->json('data.access_token')];
    }

    protected function authHeaders(User $user, string $password = 'Password123!'): array
    {
        if ($user->email === config('jadwalin.dekanat.email')) {
            $password = config('jadwalin.dekanat.password');
        }
        [$response, $token] = $this->loginToken($user->email, $password);
        $response->assertOk();

        return ['Authorization' => 'Bearer '.$token];
    }

    protected function makePeriode(array $overrides = [], bool $activate = true): PeriodeWar
    {
        $today = Carbon::today();

        $periode = PeriodeWar::create(array_merge([
            'nama' => 'War Booking Semester Ganjil 2026/2027',
            'semester' => 'Ganjil',
            'tahun_akademik' => '2026/2027',
            'tanggal_mulai_war' => $today->copy()->subDay()->setTime(0, 0),
            'tanggal_akhir_war' => $today->copy()->addDays(2)->setTime(23, 59, 59),
            'tanggal_berlaku_mulai' => $today->copy()->toDateString(),
            'tanggal_berlaku_akhir' => $today->copy()->addDays(2)->toDateString(),
            'persentase_lock' => 50,
            'jam_mulai_operasional' => '07:30',
            'jam_akhir_operasional' => '19:10',
            'durasi_slot_menit' => 50,
            'hari_operasional' => [0, 1, 2, 3, 4, 5, 6],
            'batas_batal_jam' => 24,
            'status' => $activate ? 'aktif' : 'draft',
            'created_by' => $this->dekanat()->id,
        ], $overrides));

        if ($activate) {
            app(SlotGeneratorService::class)->generate($periode);
        }

        return $periode;
    }

    /**
     * Ambil slot pada ruangan & tanggal tertentu yang dapat dipesan oleh user.
     *
     * @return array<int, RoomSlot>
     */
    protected function bookableSlots(Prodi $prodi, Ruangan $ruangan, string $tanggal, int $count, string $prefer = 'any'): array
    {
        $query = RoomSlot::where('ruangan_id', $ruangan->id)
            ->whereDate('tanggal', $tanggal)
            ->where('status', 'tersedia')
            ->orderBy('jam_mulai');

        $slots = $query->get();

        $eligible = $slots->filter(function (RoomSlot $slot) use ($prodi, $prefer) {
            $reserved = $slot->reserved_for_jurusan_id;
            $isOpen = $reserved === null;
            $isOwn = $reserved !== null && (int) $reserved === (int) $prodi->jurusan_id;

            if ($prefer === 'open') {
                return $isOpen;
            }
            if ($prefer === 'reserved') {
                return $isOwn;
            }

            return $isOpen || $isOwn;
        })->values();

        // Cari deretan berurutan (contiguous).
        for ($i = 0; $i + $count <= $eligible->count(); $i++) {
            $chunk = $eligible->slice($i, $count)->values();
            $ok = true;
            for ($j = 1; $j < $chunk->count(); $j++) {
                if ($chunk[$j]->jam_mulai !== $chunk[$j - 1]->jam_selesai) {
                    $ok = false;
                    break;
                }
            }
            if ($ok) {
                return $chunk->all();
            }
        }

        $this->fail("Tidak menemukan {$count} slot berurutan untuk prodi {$prodi->kode} di ruangan {$ruangan->kode} pada {$tanggal} (prefer: {$prefer}).");
    }

    protected function fakeQueue(): void
    {
        Bus::fake([
            SendTemporaryPasswordEmail::class,
            SendPasswordResetEmail::class,
            SendBookingConfirmationEmail::class,
            SendBookingCancelledByDekanatEmail::class,
            SendBookingMovedByDekanatEmail::class,
        ]);
    }

    protected function jurusanByNama(string $nama): Jurusan
    {
        return Jurusan::where('nama', $nama)->firstOrFail();
    }

    protected function gedungByKode(string $kode): Gedung
    {
        return Gedung::where('kode', $kode)->firstOrFail();
    }
}
