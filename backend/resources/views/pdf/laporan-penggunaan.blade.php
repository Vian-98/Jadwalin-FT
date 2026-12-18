<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>Laporan Penggunaan Ruangan — Jadwalin FT</title>
<style>
    @page { margin: 28px 32px 44px 32px; }
    * { box-sizing: border-box; }
    body { font-family: DejaVu Sans, Arial, sans-serif; font-size: 9px; color: #0f172a; margin: 0; }
    .header { border-bottom: 2px solid #1a2d54; padding-bottom: 10px; margin-bottom: 14px; }
    .header table { width: 100%; border-collapse: collapse; }
    .header td { vertical-align: middle; border: none; padding: 0; }
    .brand-title { font-size: 17px; font-weight: bold; color: #1a2d54; letter-spacing: .2px; }
    .brand-sub { font-size: 9px; color: #475569; margin-top: 2px; }
    .doc-meta { text-align: right; font-size: 8.5px; color: #475569; line-height: 1.5; }
    .doc-title { font-size: 12.5px; font-weight: bold; color: #0f172a; margin: 0 0 2px; }
    .summary { width: 100%; border-collapse: separate; border-spacing: 6px 0; margin: 0 -6px 12px -6px; }
    .summary td { width: 16.66%; background: #f4f6fa; border: 1px solid #e2e8f0; border-radius: 6px; padding: 7px 8px; vertical-align: top; }
    .summary .label { font-size: 7.5px; text-transform: uppercase; letter-spacing: .4px; color: #64748b; }
    .summary .value { font-size: 13px; font-weight: bold; color: #1a2d54; margin-top: 2px; }
    h2 { font-size: 10px; color: #1a2d54; margin: 12px 0 5px; padding-left: 6px; border-left: 3px solid #d4af37; }
    table.data { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    table.data th { background: #1a2d54; color: #ffffff; font-size: 8px; font-weight: bold; text-align: left; padding: 5px 6px; }
    table.data td { border-bottom: 1px solid #e2e8f0; padding: 4px 6px; font-size: 8.3px; }
    table.data tr:nth-child(even) td { background: #f8fafc; }
    table.data td.num, table.data th.num { text-align: right; }
    .muted { color: #64748b; }
    .footer { position: fixed; bottom: -26px; left: 0; right: 0; font-size: 7.5px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 5px; }
    .footer .right { float: right; }
    .badge { display: inline-block; padding: 1px 5px; border-radius: 4px; background: #eef2f8; color: #1a2d54; font-size: 7.5px; }
</style>
</head>
<body>
@php
    $ringkasan = $data['ringkasan'];
    $fmt = fn ($n) => number_format((float) $n, 0, ',', '.');
@endphp

<div class="header">
    <table>
        <tr>
            <td>
                <div class="brand-title">Jadwalin FT — Fakultas Teknik Universitas Lampung</div>
                <div class="brand-sub">Sistem Penjadwalan Ruangan &amp; War Booking · Laporan Penggunaan Ruangan</div>
            </td>
            <td style="width: 34%;" class="doc-meta">
                <div class="doc-title">Laporan Penggunaan Ruangan</div>
                <div>Periode: {{ $data['periode']['nama'] ?? 'Semua Periode' }}</div>
                <div>Dicetak: {{ $dicetakPada }}</div>
                <div>Oleh: {{ $dicetakOleh }}</div>
            </td>
        </tr>
    </table>
</div>

<table class="summary">
    <tr>
        <td><div class="label">Total Booking</div><div class="value">{{ $fmt($ringkasan['total_booking']) }}</div></td>
        <td><div class="label">Booking Aktif</div><div class="value">{{ $fmt($ringkasan['booking_aktif']) }}</div></td>
        <td><div class="label">Dibatalkan</div><div class="value">{{ $fmt($ringkasan['booking_dibatalkan']) }}</div></td>
        <td><div class="label">Slot Terpakai</div><div class="value">{{ $fmt($ringkasan['slot_terpakai']) }}</div></td>
        <td><div class="label">Utilisasi Slot</div><div class="value">{{ number_format((float) $ringkasan['utilisasi_persen'], 1, ',', '.') }}%</div></td>
        <td><div class="label">Override Dekanat</div><div class="value">{{ $fmt($ringkasan['total_override']) }}</div></td>
    </tr>
</table>

<h2>Rekap Penggunaan per Program Studi</h2>
<table class="data">
    <thead>
        <tr>
            <th>Program Studi</th>
            <th>Jenjang</th>
            <th>Jurusan</th>
            <th class="num">Total Booking</th>
            <th class="num">Aktif</th>
            <th class="num">Dibatalkan</th>
            <th class="num">Slot Terpakai</th>
            <th class="num">Override</th>
        </tr>
    </thead>
    <tbody>
        @forelse ($data['per_prodi'] as $row)
            <tr>
                <td>{{ $row['prodi'] }}</td>
                <td>{{ $row['jenjang'] }}</td>
                <td>{{ $row['jurusan'] }}</td>
                <td class="num">{{ $fmt($row['total_booking']) }}</td>
                <td class="num">{{ $fmt($row['booking_aktif']) }}</td>
                <td class="num">{{ $fmt($row['booking_dibatalkan']) }}</td>
                <td class="num">{{ $fmt($row['slot_terpakai']) }}</td>
                <td class="num">{{ $fmt($row['total_override']) }}</td>
            </tr>
        @empty
            <tr><td colspan="8" class="muted" style="text-align:center;padding:12px;">Belum ada data booking pada filter ini.</td></tr>
        @endforelse
    </tbody>
</table>

<h2>Rekap Penggunaan per Gedung</h2>
<table class="data">
    <thead>
        <tr>
            <th>Gedung</th>
            <th class="num">Total Booking</th>
            <th class="num">Slot Terpakai</th>
            <th class="num">Total Slot Tersedia</th>
            <th class="num">Utilisasi (%)</th>
        </tr>
    </thead>
    <tbody>
        @forelse ($data['per_gedung'] as $row)
            <tr>
                <td>{{ $row['nama'] }}</td>
                <td class="num">{{ $fmt($row['total_booking']) }}</td>
                <td class="num">{{ $fmt($row['slot_terpakai']) }}</td>
                <td class="num">{{ $fmt($row['total_slot_tersedia']) }}</td>
                <td class="num">{{ number_format((float) $row['utilisasi_persen'], 1, ',', '.') }}</td>
            </tr>
        @empty
            <tr><td colspan="5" class="muted" style="text-align:center;padding:12px;">Belum ada data.</td></tr>
        @endforelse
    </tbody>
</table>

<h2>Rekap Penggunaan per Jurusan</h2>
<table class="data">
    <thead>
        <tr>
            <th>Jurusan</th>
            <th class="num">Total Booking</th>
            <th class="num">Booking Aktif</th>
            <th class="num">Slot Terpakai</th>
        </tr>
    </thead>
    <tbody>
        @forelse ($data['per_jurusan'] as $row)
            <tr>
                <td>{{ $row['nama'] }}</td>
                <td class="num">{{ $fmt($row['total_booking']) }}</td>
                <td class="num">{{ $fmt($row['booking_aktif']) }}</td>
                <td class="num">{{ $fmt($row['slot_terpakai']) }}</td>
            </tr>
        @empty
            <tr><td colspan="4" class="muted" style="text-align:center;padding:12px;">Belum ada data.</td></tr>
        @endforelse
    </tbody>
</table>

<h2>Ruangan Paling Sering Digunakan (Top 20)</h2>
<table class="data">
    <thead>
        <tr>
            <th>Ruangan</th>
            <th>Kode</th>
            <th>Gedung</th>
            <th>Jurusan</th>
            <th class="num">Kapasitas</th>
            <th class="num">Total Booking</th>
            <th class="num">Aktif</th>
            <th class="num">Slot Terpakai</th>
        </tr>
    </thead>
    <tbody>
        @forelse ($data['per_ruangan'] as $row)
            <tr>
                <td>{{ $row['nama'] }}</td>
                <td>{{ $row['kode'] }}</td>
                <td>{{ $row['gedung'] }}</td>
                <td>{{ $row['jurusan'] }}</td>
                <td class="num">{{ $fmt($row['kapasitas']) }}</td>
                <td class="num">{{ $fmt($row['total_booking']) }}</td>
                <td class="num">{{ $fmt($row['booking_aktif']) }}</td>
                <td class="num">{{ $fmt($row['slot_terpakai']) }}</td>
            </tr>
        @empty
            <tr><td colspan="8" class="muted" style="text-align:center;padding:12px;">Belum ada data.</td></tr>
        @endforelse
    </tbody>
</table>

<div class="footer">
    Jadwalin FT · Fakultas Teknik Universitas Lampung · Dokumen dibuat otomatis oleh sistem
    <span class="right">Dicetak {{ $dicetakPada }}</span>
</div>
</body>
</html>
