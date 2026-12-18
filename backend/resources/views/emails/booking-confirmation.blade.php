<!DOCTYPE html>
<html lang="id">
<head><meta charset="utf-8"><title>Konfirmasi Booking</title></head>
<body style="margin:0;padding:24px;background:#f6f8fb;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:32px;">
    <h1 style="margin:0 0 8px;font-size:20px;color:#1a2d54;">Jadwalin FT</h1>
    <p style="margin:0 0 20px;color:#64748b;font-size:13px;">Fakultas Teknik Universitas Lampung</p>
    <h2 style="font-size:16px;margin:0 0 16px;">Booking Ruangan Berhasil Dikonfirmasi</h2>
    <table style="width:100%;border-collapse:collapse;font-size:14px;">
      <tr><td style="padding:8px 0;color:#64748b;">Kegiatan</td><td style="padding:8px 0;font-weight:bold;">{{ $booking->nama_kegiatan }}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">Program Studi</td><td style="padding:8px 0;">{{ $booking->prodi?->nama }} ({{ $booking->prodi?->jenjang?->value }})</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">Ruangan</td><td style="padding:8px 0;">{{ $booking->ruangan?->nama }} — {{ $booking->ruangan?->gedung?->nama }}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">Tanggal</td><td style="padding:8px 0;">{{ \Carbon\Carbon::parse($booking->tanggal)->locale('id')->translatedFormat('l, d F Y') }}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">Waktu</td><td style="padding:8px 0;">{{ substr($booking->jam_mulai, 0, 5) }} – {{ substr($booking->jam_selesai, 0, 5) }} WIB</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">Jumlah SKS/Slot</td><td style="padding:8px 0;">{{ $booking->jumlah_slot }} slot ({{ $booking->jumlah_slot * 50 }} menit)</td></tr>
    </table>
    <p style="margin-top:24px;font-size:12px;color:#64748b;">Simpan email ini sebagai bukti pemesanan. Pembatalan dapat dilakukan sesuai ketentuan yang berlaku.</p>
  </div>
</body>
</html>
