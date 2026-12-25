<?php

namespace App\Services;

use App\Enums\StatusBooking;
use App\Enums\StatusSlot;
use App\Exceptions\ApiException;
use App\Exceptions\BookingNotCancellableException;
use App\Exceptions\InvalidSlotSelectionException;
use App\Exceptions\SlotNotAvailableException;
use App\Exceptions\WarInactiveException;
use App\Jobs\SendBookingCancelledByDekanatEmail;
use App\Jobs\SendBookingConfirmationEmail;
use App\Jobs\SendBookingMovedByDekanatEmail;
use App\Models\Booking;
use App\Models\BookingSlot;
use App\Models\PeriodeWar;
use App\Models\Prodi;
use App\Models\RoomSlot;
use App\Models\Ruangan;
use App\Models\User;
use App\Notifications\BookingCancelledNotification;
use App\Notifications\BookingConfirmedNotification;
use App\Notifications\BookingMovedNotification;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class BookingService
{
    public function __construct(
        private readonly ActivityLogService $activityLog,
    ) {
    }

    public function createBooking(User $actor, array $data): Booking
    {
        $slotIds = $this->normalizeIds($data['room_slot_ids'] ?? []);
        if ($slotIds === []) {
            throw new InvalidSlotSelectionException('Pilih minimal satu slot.');
        }

        $prodi = $this->resolveProdi($actor, $data['prodi_id'] ?? null);
        $isDekanat = $actor->isDekanat();

        if (! $isDekanat && ! $prodi->is_war_eligible) {
            throw new ApiException('PRODI_NOT_ELIGIBLE', 'Program studi ini tidak mengikuti mekanisme war booking.', null, 403);
        }

        // Baca ruangan_id lebih dulu agar urutan lock selalu konsisten: Ruangan -> RoomSlot (anti deadlock)
        $targetRoomIds = RoomSlot::whereIn('id', $slotIds)->pluck('ruangan_id')->unique()->values();
        if ($targetRoomIds->count() !== 1) {
            if ($targetRoomIds->isEmpty()) {
                throw new InvalidSlotSelectionException('Sebagian slot tidak ditemukan.');
            }
            throw new InvalidSlotSelectionException('Semua slot harus berada di ruangan, tanggal, dan periode yang sama.');
        }
        $targetRuanganId = (int) $targetRoomIds->first();

        $booking = DB::transaction(function () use ($actor, $data, $slotIds, $prodi, $isDekanat, $targetRuanganId) {
            // Lock ruangan lebih dulu agar kapasitas yang divalidasi tidak berubah di tengah transaksi
            $ruangan = Ruangan::whereKey($targetRuanganId)->lockForUpdate()->firstOrFail();

            $slots = RoomSlot::whereIn('id', $slotIds)->orderBy('id')->lockForUpdate()->get();

            if ($slots->count() !== count($slotIds)) {
                throw new InvalidSlotSelectionException('Sebagian slot tidak ditemukan.');
            }

            $this->assertSameContext($slots);
            $ordered = $this->assertContiguous($slots);

            $first = $ordered->first();
            $last = $ordered->last();
            $periode = $first->periodeWar;

            if (! $isDekanat && ! $periode->isDalamRentangWar()) {
                throw new WarInactiveException();
            }

            $this->assertSesi($first, $last);
            $this->assertKapasitas($ruangan, (int) $data['jumlah_mahasiswa'], $isDekanat);

            foreach ($ordered as $slot) {
                if ($slot->status !== StatusSlot::Tersedia) {
                    throw new SlotNotAvailableException();
                }
            }

            $override = $isDekanat;

            RoomSlot::whereIn('id', $slotIds)->update(['status' => StatusSlot::Terbooking->value]);

            $booking = Booking::create([
                'periode_war_id' => $first->periode_war_id,
                'ruangan_id' => $first->ruangan_id,
                'prodi_id' => $prodi->id,
                'user_id' => $actor->id,
                'hari_ke' => (int) ($first->hari_ke ?: $first->tanggal->dayOfWeekIso),
                'tanggal' => $first->tanggal->toDateString(),
                'jam_mulai' => $first->jam_mulai,
                'jam_selesai' => $last->jam_selesai,
                'jumlah_slot' => $ordered->count(),
                'nama_kegiatan' => $data['nama_kegiatan'],
                'jumlah_mahasiswa' => (int) $data['jumlah_mahasiswa'],
                'nama_dosen' => isset($data['nama_dosen']) && trim((string) $data['nama_dosen']) !== '' ? trim((string) $data['nama_dosen']) : null,
                'keterangan' => $data['keterangan'] ?? null,
                'status' => StatusBooking::Confirmed->value,
                'is_dekanat_override' => $override,
            ]);

            foreach ($ordered as $slot) {
                BookingSlot::create([
                    'booking_id' => $booking->id,
                    'room_slot_id' => $slot->id,
                    'is_active' => true,
                    'created_at' => now(),
                ]);
            }

            $this->activityLog->log('booking.created', 'bookings', $booking->id, [
                'booking_id' => $booking->id,
                'ruangan_id' => $booking->ruangan_id,
                'prodi_id' => $booking->prodi_id,
                'tanggal' => $booking->tanggal->toDateString(),
                'jam_mulai' => $booking->jam_mulai,
                'jam_selesai' => $booking->jam_selesai,
                'jumlah_slot' => $booking->jumlah_slot,
                'is_dekanat_override' => $override,
            ], $actor);

            return $booking;
        });

        $this->bumpPublicScheduleVersion();

        $booking->load(['periodeWar', 'ruangan.gedung', 'prodi.jurusan', 'user', 'slots.roomSlot']);
        $actor->notify(new BookingConfirmedNotification($booking));
        SendBookingConfirmationEmail::dispatch($booking->id);

        return $booking;
    }

    public function cancelBooking(Booking $booking, User $actor, ?string $reason = null): Booking
    {
        $isDekanat = $actor->isDekanat();
        $reason = $reason !== null ? trim($reason) : null;

        if ($isDekanat && ($reason === null || $reason === '')) {
            throw new ApiException('ALASAN_WAJIB', 'Alasan pembatalan wajib diisi oleh Dekanat.', null, 422);
        }

        $booking = DB::transaction(function () use ($booking, $actor, $reason, $isDekanat) {
            $locked = Booking::whereKey($booking->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== StatusBooking::Confirmed) {
                throw new BookingNotCancellableException('Booking ini sudah dibatalkan sebelumnya.', 'ALREADY_CANCELLED');
            }

            if (! $isDekanat) {
                if ((int) $locked->prodi_id !== (int) $actor->prodi_id) {
                    throw new ApiException('FORBIDDEN', 'Anda tidak berhak membatalkan booking prodi lain.', null, 403);
                }

                $periode = $locked->periodeWar;
                if (! $this->masihDalamBatasPerubahan($periode, $locked->tanggal->toDateString(), $locked->jam_mulai)) {
                    $batasJam = $this->batasPerubahanJam($periode);
                    throw new BookingNotCancellableException(
                        "Pembatalan hanya dapat dilakukan selama periode war aktif atau paling lambat {$batasJam} jam sebelum jadwal dimulai."
                    );
                }
            }

            $activeSlotIds = BookingSlot::where('booking_id', $locked->id)
                ->where('is_active', true)
                ->pluck('room_slot_id')
                ->all();

            RoomSlot::whereIn('id', $activeSlotIds)->orderBy('id')->lockForUpdate()->get();

            RoomSlot::whereIn('id', $activeSlotIds)->update(['status' => StatusSlot::Tersedia->value]);

            BookingSlot::where('booking_id', $locked->id)->where('is_active', true)
                ->update(['is_active' => false]);

            $locked->update([
                'status' => $isDekanat ? StatusBooking::CancelledByDekanat : StatusBooking::CancelledByProdi,
                'cancelled_by' => $actor->id,
                'cancelled_at' => now(),
                'alasan_pembatalan' => $reason,
            ]);

            $this->activityLog->log(
                $isDekanat ? 'booking.cancelled_by_dekanat' : 'booking.cancelled_by_prodi',
                'bookings',
                $locked->id,
                [
                    'booking_id' => $locked->id,
                    'alasan' => $reason,
                    'slot_ids' => $activeSlotIds,
                ],
                $actor,
            );

            return $locked;
        });

        $this->bumpPublicScheduleVersion();

        $booking->load(['periodeWar', 'ruangan.gedung', 'prodi.jurusan', 'user', 'cancelledBy']);
        if ($isDekanat) {
            $owner = $booking->user;
            $owner?->notify(new BookingCancelledNotification($booking, $reason ?? ''));
            SendBookingCancelledByDekanatEmail::dispatch($booking->id);
        }

        return $booking;
    }

    public function overrideMoveBooking(Booking $booking, array $newSlotIds, string $reason, User $actor): Booking
    {
        $newSlotIds = $this->normalizeIds($newSlotIds);
        if ($newSlotIds === []) {
            throw new InvalidSlotSelectionException('Pilih minimal satu slot tujuan.');
        }

        $reason = trim($reason);
        if ($reason === '') {
            throw new ApiException('ALASAN_WAJIB', 'Alasan override wajib diisi.', null, 422);
        }

        $booking = DB::transaction(function () use ($booking, $newSlotIds, $reason, $actor) {
            $locked = Booking::whereKey($booking->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== StatusBooking::Confirmed) {
                throw new BookingNotCancellableException('Hanya booking aktif yang dapat dipindahkan.', 'BOOKING_NOT_ACTIVE');
            }

            $oldSlotIds = BookingSlot::where('booking_id', $locked->id)
                ->where('is_active', true)
                ->pluck('room_slot_id')
                ->map(fn ($id) => (int) $id)
                ->all();

            if (array_intersect($oldSlotIds, $newSlotIds) !== []) {
                throw new InvalidSlotSelectionException('Slot tujuan tidak boleh sama dengan slot lama.');
            }

            $allIds = array_values(array_unique(array_merge($oldSlotIds, $newSlotIds)));
            sort($allIds);
            $lockedSlots = RoomSlot::whereIn('id', $allIds)->orderBy('id')->lockForUpdate()->get();

            $newSlots = $lockedSlots->filter(fn (RoomSlot $s) => in_array((int) $s->id, $newSlotIds, true))->values();
            if ($newSlots->count() !== count($newSlotIds)) {
                throw new InvalidSlotSelectionException('Sebagian slot tujuan tidak ditemukan.');
            }

            $this->assertSameContext($newSlots);
            $ordered = $this->assertContiguous($newSlots);
            $this->assertSesi($ordered->first(), $ordered->last());
            $this->assertKapasitas(Ruangan::findOrFail($ordered->first()->ruangan_id), $locked->jumlah_mahasiswa, true);

            foreach ($ordered as $slot) {
                if ($slot->status !== StatusSlot::Tersedia) {
                    throw new SlotNotAvailableException();
                }
            }

            // Lepas slot lama.
            if ($oldSlotIds !== []) {
                RoomSlot::whereIn('id', $oldSlotIds)->update(['status' => StatusSlot::Tersedia->value]);
                BookingSlot::where('booking_id', $locked->id)->where('is_active', true)
                    ->update(['is_active' => false]);
            }

            RoomSlot::whereIn('id', $newSlotIds)->update(['status' => StatusSlot::Terbooking->value]);

            $first = $ordered->first();
            $last = $ordered->last();

            $locked->update([
                'periode_war_id' => $first->periode_war_id,
                'ruangan_id' => $first->ruangan_id,
                'hari_ke' => (int) ($first->hari_ke ?: $first->tanggal->dayOfWeekIso),
                'tanggal' => $first->tanggal->toDateString(),
                'jam_mulai' => $first->jam_mulai,
                'jam_selesai' => $last->jam_selesai,
                'jumlah_slot' => $ordered->count(),
                'is_dekanat_override' => true,
                'alasan_override' => $reason,
            ]);

            foreach ($ordered as $slot) {
                BookingSlot::create([
                    'booking_id' => $locked->id,
                    'room_slot_id' => $slot->id,
                    'is_active' => true,
                    'created_at' => now(),
                ]);
            }

            $this->activityLog->log('booking.overridden', 'bookings', $locked->id, [
                'booking_id' => $locked->id,
                'alasan' => $reason,
                'slot_lama' => $oldSlotIds,
                'slot_baru' => $newSlotIds,
                'ruangan_id' => $locked->ruangan_id,
                'tanggal' => $locked->tanggal->toDateString(),
            ], $actor);

            return $locked;
        });

        $this->bumpPublicScheduleVersion();

        $booking->load(['periodeWar', 'ruangan.gedung', 'prodi.jurusan', 'user', 'slots.roomSlot']);
        $booking->user?->notify(new BookingMovedNotification($booking, $reason));
        SendBookingMovedByDekanatEmail::dispatch($booking->id);

        return $booking;
    }

    /**
     * Pindahkan booking aktif milik Staff Prodi ke ruangan/hari/slot kosong lain secara atomik.
     */
    public function moveBookingByProdi(Booking $booking, array $newSlotIds, User $actor): Booking
    {
        $newSlotIds = $this->normalizeIds($newSlotIds);
        if ($newSlotIds === []) {
            throw new InvalidSlotSelectionException('Pilih minimal satu slot tujuan.');
        }

        $isDekanat = $actor->isDekanat();
        if (! $isDekanat && (int) $booking->prodi_id !== (int) $actor->prodi_id) {
            throw new ApiException('FORBIDDEN', 'Anda tidak berhak mengubah jadwal prodi lain.', null, 403);
        }

        $targetRoomIds = RoomSlot::whereIn('id', $newSlotIds)->pluck('ruangan_id')->unique()->values();
        if ($targetRoomIds->count() !== 1) {
            if ($targetRoomIds->isEmpty()) {
                throw new InvalidSlotSelectionException('Sebagian slot tujuan tidak ditemukan.');
            }
            throw new InvalidSlotSelectionException('Semua slot tujuan harus berada di ruangan, hari, dan periode yang sama.');
        }
        $destRoomId = (int) $targetRoomIds->first();

        $booking = DB::transaction(function () use ($booking, $newSlotIds, $actor, $isDekanat, $destRoomId) {
            // Lock ruangan secara terurut untuk mencegah deadlock
            $lockRoomIds = array_values(array_unique([(int) $booking->ruangan_id, $destRoomId]));
            sort($lockRoomIds);
            $lockedRooms = Ruangan::whereIn('id', $lockRoomIds)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            $destRuangan = $lockedRooms->get($destRoomId);

            $locked = Booking::with('prodi')->whereKey($booking->id)->lockForUpdate()->firstOrFail();
            if ($locked->status !== StatusBooking::Confirmed) {
                throw new BookingNotCancellableException('Hanya jadwal aktif yang dapat dipindahkan.', 'BOOKING_NOT_ACTIVE');
            }
            if (! $isDekanat) {
                $this->assertBolehPindah($locked->periodeWar, $locked->tanggal->toDateString(), $locked->jam_mulai);
            }

            $oldSlotIds = BookingSlot::where('booking_id', $locked->id)
                ->where('is_active', true)
                ->pluck('room_slot_id')
                ->map(fn ($id) => (int) $id)
                ->all();

            $allIds = array_values(array_unique(array_merge($oldSlotIds, $newSlotIds)));
            sort($allIds);
            $lockedSlots = RoomSlot::whereIn('id', $allIds)->orderBy('id')->lockForUpdate()->get();

            $newSlots = $lockedSlots->filter(fn (RoomSlot $s) => in_array((int) $s->id, $newSlotIds, true))->values();
            if ($newSlots->count() !== count($newSlotIds)) {
                throw new InvalidSlotSelectionException('Sebagian slot tujuan tidak ditemukan.');
            }

            $this->assertSameContext($newSlots);
            $ordered = $this->assertContiguous($newSlots);
            $first = $ordered->first();
            $last = $ordered->last();
            $this->assertSesi($first, $last);
            $this->assertKapasitas($destRuangan, $locked->jumlah_mahasiswa, $isDekanat);

            if (! $isDekanat) {
                $this->assertBolehPindah($first->periodeWar, $first->tanggal->toDateString(), $first->jam_mulai);
            }

            // Slot tujuan harus kosong (kecuali bagian dari slot milik booking ini sendiri)
            foreach ($ordered as $slot) {
                if ($slot->status !== StatusSlot::Tersedia && ! in_array((int) $slot->id, $oldSlotIds, true)) {
                    throw new SlotNotAvailableException();
                }
            }

            if ($oldSlotIds !== []) {
                RoomSlot::whereIn('id', $oldSlotIds)->update(['status' => StatusSlot::Tersedia->value]);
                BookingSlot::where('booking_id', $locked->id)->where('is_active', true)
                    ->update(['is_active' => false]);
            }

            RoomSlot::whereIn('id', $newSlotIds)->update(['status' => StatusSlot::Terbooking->value]);

            $locked->update([
                'periode_war_id' => $first->periode_war_id,
                'ruangan_id' => $first->ruangan_id,
                'hari_ke' => (int) ($first->hari_ke ?: $first->tanggal->dayOfWeekIso),
                'tanggal' => $first->tanggal->toDateString(),
                'jam_mulai' => $first->jam_mulai,
                'jam_selesai' => $last->jam_selesai,
                'jumlah_slot' => $ordered->count(),
            ]);

            foreach ($ordered as $slot) {
                BookingSlot::create([
                    'booking_id' => $locked->id,
                    'room_slot_id' => $slot->id,
                    'is_active' => true,
                    'created_at' => now(),
                ]);
            }

            $this->activityLog->log('booking.moved_by_prodi', 'bookings', $locked->id, [
                'booking_id' => $locked->id,
                'slot_lama' => $oldSlotIds,
                'slot_baru' => $newSlotIds,
                'ruangan_id' => $locked->ruangan_id,
                'hari_ke' => $locked->hari_ke,
            ], $actor);

            return $locked;
        });

        $this->bumpPublicScheduleVersion();
        $booking->load(['periodeWar', 'ruangan.gedung', 'prodi.jurusan', 'user', 'slots.roomSlot']);

        return $booking;
    }

    private function batasPerubahanJam(PeriodeWar $periode): int
    {
        return (int) ($periode->batas_batal_jam ?? config('jadwalin.booking_cancel_min_hours', 24));
    }

    /**
     * Aturan pembatalan & pemindahan oleh Staff Prodi: selama war aktif, atau paling lambat N jam sebelum jadwal.
     */
    private function masihDalamBatasPerubahan(PeriodeWar $periode, string $tanggal, string $jamMulai): bool
    {
        $jadwal = Carbon::parse($tanggal.' '.$jamMulai, config('app.timezone'));

        return $periode->isDalamRentangWar()
            || now()->lessThanOrEqualTo($jadwal->subHours($this->batasPerubahanJam($periode)));
    }

    /**
     * Berlaku untuk jadwal asal maupun slot tujuan.
     */
    private function assertBolehPindah(PeriodeWar $periode, string $tanggal, string $jamMulai): void
    {
        if (! $this->masihDalamBatasPerubahan($periode, $tanggal, $jamMulai)) {
            throw new BookingNotCancellableException(
                "Pemindahan jadwal hanya dapat dilakukan selama periode war aktif atau paling lambat {$this->batasPerubahanJam($periode)} jam sebelum jadwal asal dan jadwal tujuan dimulai. Hubungi Dekanat bila perlu.",
                'MOVE_NOT_ALLOWED',
            );
        }
    }

    /**
     * Rentang slot harus tepat satu sesi tetap (Pagi/Siang, 3 atau 2 SKS).
     */
    private function assertSesi(RoomSlot $first, RoomSlot $last): void
    {
        $sesi = SlotGeneratorService::sesiUntuk((string) $first->jam_mulai, (string) $last->jam_selesai);
        if ($sesi === null
            || $sesi['jam_mulai'] !== substr((string) $first->jam_mulai, 0, 5)
            || $sesi['jam_selesai'] !== substr((string) $last->jam_selesai, 0, 5)) {
            throw new InvalidSlotSelectionException(
                'Pilih tepat satu sesi: 07.30–10.00 (3 SKS), 10.00–11.40 (2 SKS), 13.00–15.30 (3 SKS), atau 15.30–17.10 (2 SKS).'
            );
        }
    }

    /**
     * Kapasitas berlaku untuk semua; batas minimal hanya untuk Staff Prodi. Booking lama tanpa jumlah mahasiswa dilewati.
     */
    private function assertKapasitas(Ruangan $ruangan, ?int $jumlah, bool $isDekanat): void
    {
        if ($jumlah === null) {
            return;
        }
        if ($jumlah > $ruangan->kapasitas) {
            throw new ApiException('CAPACITY_EXCEEDED', "Jumlah mahasiswa ({$jumlah}) melebihi kapasitas {$ruangan->nama} ({$ruangan->kapasitas} kursi).", null, 422);
        }
        if (! $isDekanat && $jumlah < $ruangan->minimal_mahasiswa) {
            throw new ApiException('BELOW_MINIMUM', "{$ruangan->nama} hanya untuk kelas minimal {$ruangan->minimal_mahasiswa} mahasiswa. Pilih ruangan yang lebih kecil.", null, 422);
        }
    }

    /**
     * Dekanat menyesuaikan jumlah mahasiswa sebuah kelas.
     */
    public function updateJumlahMahasiswa(Booking $booking, int $jumlah, User $actor): Booking
    {
        DB::transaction(function () use ($booking, $jumlah, $actor) {
            $locked = Booking::whereKey($booking->id)->lockForUpdate()->firstOrFail();
            if ($locked->status !== StatusBooking::Confirmed) {
                throw new BookingNotCancellableException('Hanya booking aktif yang dapat diubah.', 'BOOKING_NOT_ACTIVE');
            }
            $this->assertKapasitas($locked->ruangan, $jumlah, $actor->isDekanat());

            $sebelum = $locked->jumlah_mahasiswa;
            $locked->update(['jumlah_mahasiswa' => $jumlah]);
            $this->activityLog->log('booking.students_updated', 'bookings', $locked->id, [
                'sebelum' => $sebelum,
                'sesudah' => $jumlah,
            ], $actor);
        });

        return $booking->refresh();
    }

    public function bumpPublicScheduleVersion(): void
    {
        $version = (int) Cache::get('public_schedule_version', 1);
        Cache::forever('public_schedule_version', $version + 1);
    }

    /**
     * @return array<int, int>
     */
    private function normalizeIds(array $ids): array
    {
        $ids = array_map('intval', $ids);
        $ids = array_values(array_unique($ids));
        sort($ids);

        return $ids;
    }

    private function resolveProdi(User $actor, mixed $prodiId): Prodi
    {
        if ($actor->isDekanat()) {
            $prodi = Prodi::find($prodiId);
            if (! $prodi) {
                throw new InvalidSlotSelectionException('Prodi wajib dipilih untuk booking oleh Dekanat.');
            }

            return $prodi;
        }

        $prodi = $actor->prodi;
        if (! $prodi) {
            throw new ApiException('PRODI_NOT_FOUND', 'Akun Anda belum terhubung ke program studi.', null, 422);
        }

        return $prodi;
    }

    private function assertSameContext(Collection $slots): void
    {
        $first = $slots->first();
        foreach ($slots as $slot) {
            $same = (int) $slot->ruangan_id === (int) $first->ruangan_id
                && $slot->tanggal->toDateString() === $first->tanggal->toDateString()
                && (int) $slot->periode_war_id === (int) $first->periode_war_id;

            if (! $same) {
                throw new InvalidSlotSelectionException('Semua slot harus berada di ruangan, tanggal, dan periode yang sama.');
            }
        }
    }

    /**
     * Pastikan slot berurutan tanpa jeda; kembalikan koleksi terurut berdasarkan jam_mulai.
     */
    private function assertContiguous(Collection $slots): Collection
    {
        $ordered = $slots->sortBy('jam_mulai')->values();
        for ($i = 1; $i < $ordered->count(); $i++) {
            if ($ordered[$i]->jam_mulai !== $ordered[$i - 1]->jam_selesai) {
                throw new InvalidSlotSelectionException('Slot yang dipilih harus berurutan tanpa jeda.');
            }
        }

        return $ordered;
    }
}
