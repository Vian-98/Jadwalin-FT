<!DOCTYPE html>
<html lang="id">
<head><meta charset="utf-8"><title>Akun Baru</title></head>
<body style="margin:0;padding:24px;background:#f6f8fb;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:32px;">
    <h1 style="margin:0 0 8px;font-size:20px;color:#1a2d54;">Jadwalin FT</h1>
    <p style="margin:0 0 20px;color:#64748b;font-size:13px;">Fakultas Teknik Universitas Lampung</p>
    <p style="font-size:14px;line-height:1.6;">Halo <strong>{{ $recipientName }}</strong>,</p>
    <p style="font-size:14px;line-height:1.6;">Akun Staff Prodi Anda di Jadwalin FT telah dibuat oleh Staff Dekanat. Gunakan password sementara berikut untuk masuk pertama kali:</p>
    <div style="margin:16px 0;padding:16px;background:#f0f4f9;border-radius:12px;font-family:Consolas,monospace;font-size:18px;letter-spacing:1px;text-align:center;color:#1a2d54;">
      {{ $temporaryPassword }}
    </div>
    <p style="font-size:14px;line-height:1.6;">Anda <strong>wajib mengganti password</strong> setelah login pertama demi keamanan akun.</p>
    <p style="font-size:14px;line-height:1.6;">Masuk melalui: <a href="{{ rtrim(config('jadwalin.frontend_url'), '/') }}/login" style="color:#1a2d54;">{{ rtrim(config('jadwalin.frontend_url'), '/') }}/login</a></p>
    <p style="margin-top:24px;font-size:12px;color:#64748b;">Email ini dikirim otomatis. Jangan membagikan password sementara kepada siapa pun.</p>
  </div>
</body>
</html>
