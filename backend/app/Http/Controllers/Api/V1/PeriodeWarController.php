<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\StatusPeriodeWar;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\PeriodeWarRequest;
use App\Http\Resources\PeriodeWarResource;
use App\Models\PeriodeWar;
use App\Services\ActivityLogService;
use App\Services\BookingService;
use App\Services\SlotGeneratorService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PeriodeWarController extends Controller
{
    public function __construct(
        private readonly ActivityLogService $activityLog,
        private readonly SlotGeneratorService $slotGenerator,
        private readonly BookingService $bookingService,
    ) {
    }

    public function index(): JsonResponse
    {
        $items = PeriodeWar::with('creator')->withCount(['roomSlots', 'bookings'])->orderByDesc('id')->get();

        return ApiResponse::success(PeriodeWarResource::collection($items)->resolve(request()));
    }

    public function store(PeriodeWarRequest $request): JsonResponse
    {
        $data = $request->validated();
        $data = array_merge([
            'persentase_lock' => 50,
            'jam_mulai_operasional' => '07:30',
            'jam_akhir_operasional' => '19:10',
            'durasi_slot_menit' => 50,
            'hari_operasional' => [1, 2, 3, 4, 5, 6],
            'batas_batal_jam' => config('jadwalin.booking_cancel_min_hours', 24),
        ], $data, [
            'status' => StatusPeriodeWar::Draft->value,
            'created_by' => $request->user()->id,
        ]);

        $periode = PeriodeWar::create($data);
        $this->activityLog->log('periode.created', 'periode_war', $periode->id, $periode->only(['nama', 'semester', 'tahun_akademik']));

        return ApiResponse::success(new PeriodeWarResource($periode), 'Periode war berhasil dibuat sebagai draft.', null, 201);
    }

    public function update(PeriodeWarRequest $request, int $id): JsonResponse
    {
        $periode = PeriodeWar::findOrFail($id);
        if ($periode->status === StatusPeriodeWar::Aktif) {
            throw new ApiException('PERIODE_AKTIF', 'Periode war yang sedang aktif tidak dapat diubah. Tutup periode terlebih dahulu.', null, 409);
        }

        $data = $request->validated();
        $merged = array_merge($periode->only([
            'tanggal_mulai_war', 'tanggal_akhir_war', 'tanggal_berlaku_mulai', 'tanggal_berlaku_akhir',
            'jam_mulai_operasional', 'jam_akhir_operasional',
        ]), $data);

        $errors = [];
        if (strtotime((string) $merged['tanggal_mulai_war']) >= strtotime((string) $merged['tanggal_akhir_war'])) {
            $errors['tanggal_akhir_war'] = ['Tanggal akhir war harus setelah tanggal mulai war.'];
        }
        if (strtotime((string) $merged['tanggal_berlaku_mulai']) > strtotime((string) $merged['tanggal_berlaku_akhir'])) {
            $errors['tanggal_berlaku_akhir'] = ['Tanggal berlaku akhir tidak boleh sebelum tanggal berlaku mulai.'];
        }
        if (strtotime((string) $merged['jam_mulai_operasional']) >= strtotime((string) $merged['jam_akhir_operasional'])) {
            $errors['jam_akhir_operasional'] = ['Jam akhir operasional harus setelah jam mulai operasional.'];
        }
        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }

        $periode->update($data);
        $this->activityLog->log('periode.updated', 'periode_war', $periode->id, $periode->only(['nama', 'semester', 'tahun_akademik']));

        return ApiResponse::success(new PeriodeWarResource($periode->fresh()), 'Periode war berhasil diperbarui.');
    }

    public function preview(int $id): JsonResponse
    {
        $periode = PeriodeWar::findOrFail($id);

        return ApiResponse::success($this->slotGenerator->preview($periode), 'OK');
    }

    public function activate(int $id): JsonResponse
    {
        $periode = PeriodeWar::findOrFail($id);
        if ($periode->status !== StatusPeriodeWar::Draft) {
            throw new ApiException('INVALID_STATUS', 'Hanya periode berstatus draft yang dapat diaktifkan.', null, 409);
        }

        $adaAktif = PeriodeWar::where('status', StatusPeriodeWar::Aktif->value)->where('id', '!=', $periode->id)->exists();
        if ($adaAktif) {
            throw new ApiException('ACTIVE_PERIODE_EXISTS', 'Masih ada periode war aktif lain. Tutup periode tersebut sebelum mengaktifkan periode baru.', null, 409);
        }

        $totalSlot = DB::transaction(function () use ($periode) {
            $periode->update(['status' => StatusPeriodeWar::Aktif->value]);

            return $this->slotGenerator->generate($periode);
        });

        $this->bookingService->bumpPublicScheduleVersion();
        $this->activityLog->log('periode.activated', 'periode_war', $periode->id, [
            'nama' => $periode->nama,
            'total_slot' => $totalSlot,
            'persentase_lock' => $periode->persentase_lock,
        ]);

        $periode->refresh();
        $periode->loadCount('roomSlots');

        return ApiResponse::success(
            new PeriodeWarResource($periode),
            "Periode war berhasil diaktifkan. {$totalSlot} slot berhasil dibangkitkan.",
        );
    }

    public function close(int $id): JsonResponse
    {
        $periode = PeriodeWar::findOrFail($id);
        if ($periode->status !== StatusPeriodeWar::Aktif) {
            throw new ApiException('INVALID_STATUS', 'Hanya periode berstatus aktif yang dapat ditutup.', null, 409);
        }

        $periode->update(['status' => StatusPeriodeWar::Tutup->value]);
        $this->bookingService->bumpPublicScheduleVersion();
        $this->activityLog->log('periode.closed', 'periode_war', $periode->id, ['nama' => $periode->nama]);

        return ApiResponse::success(new PeriodeWarResource($periode->fresh()), 'Periode war berhasil ditutup.');
    }
}
