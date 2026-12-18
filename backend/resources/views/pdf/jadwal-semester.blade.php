<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>{{ $judul }}</title>
  <style>
    body {
      font-family: DejaVu Sans, sans-serif;
      font-size: 10px;
      color: #0f172a;
      margin: 0;
      padding: 16px;
    }
    .header {
      border-bottom: 2px solid #182b52;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .header h1 {
      font-size: 15px;
      margin: 0 0 4px 0;
      color: #182b52;
    }
    .header .meta {
      font-size: 10px;
      color: #475569;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
    }
    th {
      background-color: #182b52;
      color: #ffffff;
      text-align: left;
      padding: 7px 6px;
      font-size: 9.5px;
      border: 1px solid #182b52;
    }
    td {
      padding: 6px;
      border: 1px solid #cbd5e1;
      vertical-align: top;
      font-size: 9.5px;
    }
    tr:nth-child(even) td {
      background-color: #f8fafc;
    }
    .mono {
      font-family: DejaVu Sans Mono, monospace;
      white-space: nowrap;
    }
    .empty {
      text-align: center;
      padding: 20px;
      color: #64748b;
    }
    .footer {
      margin-top: 14px;
      font-size: 9px;
      color: #64748b;
      text-align: right;
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>{{ $judul }}</h1>
    <div class="meta">
      @if($periode)
        Periode: <strong>{{ $periode->nama }}</strong> (Semester {{ $periode->semester?->value ?? $periode->semester }} {{ $periode->tahun_akademik }}) &bull;
      @endif
      Jadwal Tetap 1 Semester &bull; Total: {{ count($rows) }} jadwal
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width: 26px;">No</th>
        <th style="width: 58px;">Hari</th>
        <th style="width: 78px;">Waktu (WIB)</th>
        <th style="width: 34px;">SKS</th>
        <th style="width: 95px;">Ruangan</th>
        <th>Mata Kuliah / Kegiatan</th>
        <th style="width: 150px;">Nama Dosen</th>
        <th style="width: 130px;">Program Studi</th>
      </tr>
    </thead>
    <tbody>
      @forelse($rows as $row)
        <tr>
          <td>{{ $row['no'] }}</td>
          <td><strong>{{ $row['hari'] }}</strong></td>
          <td class="mono">{{ $row['jam'] }}</td>
          <td class="mono">{{ $row['sks'] }}</td>
          <td>
            <strong>{{ $row['ruangan'] }}</strong><br>
            <span style="color: #64748b; font-size: 8.5px;">{{ $row['gedung'] }}</span>
          </td>
          <td>{{ $row['kegiatan'] }}</td>
          <td>{{ $row['dosen'] }}</td>
          <td>
            {{ $row['prodi'] }}<br>
            <span style="color: #64748b; font-size: 8.5px;">{{ $row['jurusan'] }}</span>
          </td>
        </tr>
      @empty
        <tr>
          <td colspan="8" class="empty">Belum ada jadwal terkonfirmasi untuk filter yang dipilih.</td>
        </tr>
      @endforelse
    </tbody>
  </table>

  <div class="footer">
    Dicetak melalui Jadwalin FT — Fakultas Teknik Universitas Lampung pada {{ $dicetakPada }}
  </div>
</body>
</html>
