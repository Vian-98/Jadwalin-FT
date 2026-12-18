<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\PeriodeWar;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Response;
use Illuminate\Support\Collection;
use League\Csv\Writer;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ScheduleExportService
{
    /**
     * Ekspor daftar jadwal (Collection<Booking>) ke CSV ber-BOM UTF-8 (siap buka langsung di Microsoft Excel).
     */
    public function toCsv(Collection $bookings, string $filenamePrefix = 'jadwal-ruangan-ft'): StreamedResponse
    {
        $filename = $filenamePrefix.'-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($bookings) {
            // UTF-8 BOM agar Excel langsung membaca karakter UTF-8 dengan benar
            echo "\xEF\xBB\xBF";
            $csv = Writer::createFromStream(fopen('php://output', 'w'));
            $csv->insertOne([
                'No',
                'Hari',
                'Jam Mulai',
                'Jam Selesai',
                'Durasi (SKS)',
                'Ruangan',
                'Gedung',
                'Mata Kuliah / Kegiatan',
                'Nama Dosen / Pengampu',
                'Program Studi',
                'Jurusan',
                'Keterangan',
                'Status',
            ]);

            $no = 1;
            foreach ($bookings as $b) {
                /** @var Booking $b */
                $hariKe = (int) ($b->hari_ke ?: ($b->tanggal?->dayOfWeekIso ?? 1));
                $hariLabel = SlotGeneratorService::HARI_LABELS[$hariKe] ?? 'Senin';
                $prodiLabel = $b->prodi
                    ? ($b->prodi->jenjang?->value === 'Profesi'
                        ? $b->prodi->nama
                        : trim(($b->prodi->jenjang?->value ?? '').' '.$b->prodi->nama))
                    : '-';

                $csv->insertOne([
                    $no++,
                    $hariLabel,
                    substr((string) $b->jam_mulai, 0, 5),
                    substr((string) $b->jam_selesai, 0, 5),
                    $b->jumlah_slot,
                    $b->ruangan?->nama ?? '-',
                    $b->ruangan?->gedung?->nama ?? '-',
                    $b->nama_kegiatan,
                    $b->nama_dosen ?? '-',
                    $prodiLabel,
                    $b->prodi?->jurusan?->nama_singkat ?? $b->prodi?->jurusan?->nama ?? '-',
                    $b->keterangan ?? '-',
                    $b->status?->value ?? (string) $b->status,
                ]);
            }
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Ekspor daftar jadwal (Collection<Booking>) ke dokumen PDF resmi Fakultas Teknik Unila.
     */
    public function toPdf(
        Collection $bookings,
        ?PeriodeWar $periode = null,
        string $judul = 'Jadwal Penggunaan Ruangan — Fakultas Teknik Unila',
        string $filenamePrefix = 'jadwal-ruangan-ft',
    ): Response {
        $rows = $bookings->values()->map(function (Booking $b, int $index) {
            $hariKe = (int) ($b->hari_ke ?: ($b->tanggal?->dayOfWeekIso ?? 1));
            $prodiLabel = $b->prodi
                ? ($b->prodi->jenjang?->value === 'Profesi'
                    ? $b->prodi->nama
                    : trim(($b->prodi->jenjang?->value ?? '').' '.$b->prodi->nama))
                : '-';

            return [
                'no' => $index + 1,
                'hari' => SlotGeneratorService::HARI_LABELS[$hariKe] ?? 'Senin',
                'jam' => substr((string) $b->jam_mulai, 0, 5).'–'.substr((string) $b->jam_selesai, 0, 5),
                'sks' => $b->jumlah_slot,
                'ruangan' => $b->ruangan?->nama ?? '-',
                'gedung' => $b->ruangan?->gedung?->nama ?? '-',
                'kegiatan' => $b->nama_kegiatan,
                'dosen' => $b->nama_dosen ?: '-',
                'prodi' => $prodiLabel,
                'jurusan' => $b->prodi?->jurusan?->nama_singkat ?? '-',
            ];
        })->all();

        $pdf = Pdf::loadView('pdf.jadwal-semester', [
            'judul' => $judul,
            'periode' => $periode,
            'rows' => $rows,
            'dicetakPada' => now()->translatedFormat('d F Y H:i').' WIB',
        ])->setPaper('a4', 'landscape');

        $filename = $filenamePrefix.'-'.now()->format('Ymd-His').'.pdf';

        return $pdf->download($filename);
    }
}
