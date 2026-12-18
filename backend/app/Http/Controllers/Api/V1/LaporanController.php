<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\ActivityLogResource;
use App\Models\ActivityLog;
use App\Models\PeriodeWar;
use App\Services\ReportExportService;
use App\Support\ApiResponse;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class LaporanController extends Controller
{
    public function __construct(private readonly ReportExportService $report)
    {
    }

    public function penggunaan(Request $request): JsonResponse
    {
        $result = $this->report->usagePaginated($request);

        return ApiResponse::success($result['data'], 'OK', $result['meta']);
    }

    public function export(Request $request): Response|JsonResponse
    {
        $filters = $this->report->validatedFilters($request);
        $format = (string) $request->input('format', 'csv');

        if ($format === 'csv') {
            $csv = $this->report->exportCsv($filters);

            return response($csv, 200, [
                'Content-Type' => 'text/csv; charset=UTF-8',
                'Content-Disposition' => 'attachment; filename="'.$this->report->csvFilename().'"',
                'Cache-Control' => 'no-store',
            ]);
        }

        if ($format === 'pdf') {
            $data = $this->report->usageData($filters);
            $periode = data_get($data, 'periode.id') ? PeriodeWar::find($data['periode']['id']) : null;

            $pdf = Pdf::loadView('pdf.laporan-penggunaan', [
                'data' => $data,
                'periode' => $periode,
                'dicetakOleh' => $request->user()?->name ?? 'Staff Dekanat',
                'dicetakPada' => now()->timezone('Asia/Jakarta')->translatedFormat('l, d F Y H:i').' WIB',
            ])->setPaper('a4', 'landscape');

            $filename = 'laporan-penggunaan-ruangan-'.now()->timezone('Asia/Jakarta')->format('Ymd-His').'.pdf';

            return response($pdf->output(), 200, [
                'Content-Type' => 'application/pdf',
                'Content-Disposition' => 'attachment; filename="'.$filename.'"',
                'Cache-Control' => 'no-store',
            ]);
        }

        return ApiResponse::error('INVALID_FORMAT', 'Format ekspor tidak didukung. Gunakan csv atau pdf.', null, 422);
    }

    public function logAktivitas(Request $request): JsonResponse
    {
        $request->validate([
            'action' => ['nullable', 'string', 'max:100'],
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
            'entity_type' => ['nullable', 'string', 'max:100'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date'],
            'search' => ['nullable', 'string', 'max:255'],
        ]);

        $query = ActivityLog::with('user')->orderByDesc('id');

        if ($request->filled('action')) {
            $action = (string) $request->input('action');
            if (str_ends_with($action, '*')) {
                $query->where('action', 'like', substr($action, 0, -1).'%');
            } else {
                $query->where('action', $action);
            }
        }
        if ($request->filled('user_id')) {
            $query->where('user_id', $request->integer('user_id'));
        }
        if ($request->filled('entity_type')) {
            $query->where('entity_type', $request->string('entity_type'));
        }
        if ($request->filled('date_from')) {
            $query->where('created_at', '>=', $request->date('date_from')->startOfDay());
        }
        if ($request->filled('date_to')) {
            $query->where('created_at', '<=', $request->date('date_to')->endOfDay());
        }
        if ($request->filled('search')) {
            $search = strtolower((string) $request->input('search'));
            $query->where(function ($sub) use ($search) {
                $sub->whereRaw('LOWER(action) LIKE ?', ["%{$search}%"])
                    ->orWhereRaw('LOWER(entity_type) LIKE ?', ["%{$search}%"]);
            });
        }

        $paginator = $query->paginate(min(100, max(1, (int) $request->input('per_page', 25))));

        return ApiResponse::paginatedResources($paginator, ActivityLogResource::class, $request);
    }

    public function logActions(): JsonResponse
    {
        $actions = ActivityLog::query()
            ->select('action')
            ->distinct()
            ->orderBy('action')
            ->pluck('action')
            ->all();

        return ApiResponse::success($actions, 'OK');
    }
}
