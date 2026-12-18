<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\OverrideMoveBookingRequest;
use App\Http\Requests\StoreBookingRequest;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use App\Services\BookingService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BookingController extends Controller
{
    public function __construct(private readonly BookingService $bookingService)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Booking::query()
            ->with(['ruangan.gedung', 'prodi.jurusan', 'user', 'cancelledBy', 'periodeWar', 'slots'])
            ->orderByDesc('tanggal')
            ->orderByDesc('jam_mulai');

        if ($user->isStaffProdi()) {
            $query->where('prodi_id', $user->prodi_id);
        } else {
            if ($request->filled('prodi_id')) {
                $query->where('prodi_id', $request->integer('prodi_id'));
            }
            if ($request->filled('jurusan_id')) {
                $jurusanId = $request->integer('jurusan_id');
                $query->whereHas('prodi', fn ($q) => $q->where('jurusan_id', $jurusanId));
            }
        }

        if ($request->filled('periode_war_id')) {
            $query->where('periode_war_id', $request->integer('periode_war_id'));
        }
        if ($request->filled('ruangan_id')) {
            $query->where('ruangan_id', $request->integer('ruangan_id'));
        }
        if ($request->filled('gedung_id')) {
            $gedungId = $request->integer('gedung_id');
            $query->whereHas('ruangan', fn ($q) => $q->where('gedung_id', $gedungId));
        }
        if ($request->filled('status')) {
            $query->where('status', (string) $request->input('status'));
        }
        if ($request->filled('tanggal')) {
            $query->whereDate('tanggal', (string) $request->input('tanggal'));
        }
        if ($request->filled('tanggal_mulai')) {
            $query->whereDate('tanggal', '>=', (string) $request->input('tanggal_mulai'));
        }
        if ($request->filled('tanggal_selesai')) {
            $query->whereDate('tanggal', '<=', (string) $request->input('tanggal_selesai'));
        }
        if ($request->filled('search')) {
            $search = strtolower((string) $request->input('search'));
            $query->whereRaw('LOWER(nama_kegiatan) LIKE ?', ["%{$search}%"]);
        }
        if ($request->filled('is_override')) {
            $query->where('is_dekanat_override', filter_var($request->input('is_override'), FILTER_VALIDATE_BOOLEAN));
        }

        $paginator = $query->paginate(min(100, max(1, (int) $request->input('per_page', 15))));

        return ApiResponse::paginatedResources($paginator, BookingResource::class, $request);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $booking = Booking::with(['ruangan.gedung', 'prodi.jurusan', 'user', 'cancelledBy', 'periodeWar', 'slots'])->findOrFail($id);
        $this->authorize('view', $booking);

        return ApiResponse::success(new BookingResource($booking), 'OK');
    }

    public function store(StoreBookingRequest $request): JsonResponse
    {
        $booking = $this->bookingService->createBooking($request->user(), $request->validated());
        $booking->load(['ruangan.gedung', 'prodi.jurusan', 'user', 'periodeWar', 'slots']);

        return ApiResponse::success(new BookingResource($booking), 'Booking berhasil dikonfirmasi.', null, 201);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $request->validate([
            'alasan' => ['nullable', 'string', 'max:2000'],
        ]);

        $booking = Booking::with('prodi.jurusan')->findOrFail($id);
        $this->authorize('cancel', $booking);

        $updated = $this->bookingService->cancelBooking($booking, $request->user(), $request->input('alasan'));
        $updated->load(['ruangan.gedung', 'prodi.jurusan', 'user', 'cancelledBy', 'periodeWar', 'slots']);

        return ApiResponse::success(new BookingResource($updated), 'Booking berhasil dibatalkan.');
    }

    public function overrideMove(OverrideMoveBookingRequest $request, int $id): JsonResponse
    {
        $booking = Booking::findOrFail($id);
        $this->authorize('override', $booking);

        $data = $request->validated();
        $updated = $this->bookingService->overrideMoveBooking($booking, $data['room_slot_ids'], $data['alasan'], $request->user());
        $updated->load(['ruangan.gedung', 'prodi.jurusan', 'user', 'periodeWar', 'slots']);

        return ApiResponse::success(new BookingResource($updated), 'Booking berhasil dipindahkan ke slot baru.');
    }

    public function move(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'room_slot_ids' => ['required', 'array', 'min:1'],
            'room_slot_ids.*' => ['integer', 'exists:room_slots,id'],
        ]);

        $booking = Booking::findOrFail($id);
        $updated = $this->bookingService->moveBookingByProdi($booking, $validated['room_slot_ids'], $request->user());
        $updated->load(['ruangan.gedung', 'prodi.jurusan', 'user', 'periodeWar', 'slots']);

        return ApiResponse::success(new BookingResource($updated), 'Jadwal berhasil dipindahkan ke ruangan/slot baru.');
    }
}
