<!DOCTYPE html>
<html lang="id">
<head><meta charset="utf-8"><title>Reset Password</title></head>
<body style="margin:0;padding:24px;background:#f6f8fb;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:32px;">
    <h1 style="margin:0 0 8px;font-size:20px;color:#1a2d54;">Jadwalin FT</h1>
    <p style="margin:0 0 20px;color:#64748b;font-size:13px;">Fakultas Teknik Universitas Lampung</p>
    <p style="font-size:14px;line-height:1.6;">Halo <strong>{{ $recipientName }}</strong>,</p>
    <p style="font-size:14px;line-height:1.6;">Staff Dekanat ({{ $actorName }}) meminta reset password akun Anda pada {{ $time }}.</p>
    <p style="font-size:14px;line-height:1.6;">Klik tombol berikut untuk membuat password baru. Link ini hanya dapat digunakan satu kali dan berlaku selama 1 jam:</p>
    <p style="text-align:center;margin:24px 0;">
      <a href="{{ $resetLink }}" style="display:inline-block;background:#1a2d54;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:12px;font-size:14px;font-weight:bold;">Buat Password Baru</a>
    </p>
    <p style="font-size:12px;line-height:1.6;color:#64748b;word-break:break-all;">Jika tombol tidak berfungsi, salin tautan ini ke browser:<br>{{ $resetLink }}</p>
    <p style="margin-top:24px;font-size:12px;color:#64748b;">Jika Anda tidak merasa meminta reset, abaikan email ini. Staff Dekanat tidak pernah dapat melihat password Anda.</p>
  </div>
</body>
</html>
