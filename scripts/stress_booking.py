#!/usr/bin/env python3
"""Uji konkurensi booking atomik untuk Jadwalin FT.

Skenario:
1. Login sebagai Staff Dekanat (default dari .env docker-compose).
2. Pastikan ada periode War aktif (dibuat & diaktifkan otomatis bila belum ada).
3. Buat beberapa akun Staff Prodi sementara, ambil password sementara dari Mailpit,
   lalu ganti password (wajib saat login pertama).
4. Pilih satu slot `tersedia` pada tanggal operasional mendatang.
5. Tembakkan N request `POST /booking` secara paralel dari beberapa akun ke slot yang sama.
6. Verifikasi hasil: tepat 1 respons 201 Created, sisanya 409 SLOT_TAKEN.
7. Pembersihan: batalkan booking pemenang dan nonaktifkan akun uji.

Hanya memakai pustaka standar Python 3.

Contoh:
    python3 scripts/stress_booking.py
    python3 scripts/stress_booking.py --requests 20 --users 3
"""

from __future__ import annotations

import argparse
import html
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from threading import Barrier
from typing import Any

WIB = timezone(timedelta(hours=7))


class ApiError(Exception):
    def __init__(self, status: int, payload: Any, path: str, method: str):
        self.status = status
        self.payload = payload
        self.path = path
        self.method = method
        code = ""
        message = ""
        if isinstance(payload, dict):
            err = payload.get("error")
            if isinstance(err, dict):
                code = err.get("code") or ""
                message = err.get("message") or ""
            if not message:
                message = payload.get("message") or ""
        super().__init__(f"{method} {path} -> HTTP {status} {code}: {message or payload}")

    @property
    def code(self) -> str:
        if isinstance(self.payload, dict):
            err = self.payload.get("error")
            if isinstance(err, dict):
                return str(err.get("code") or "")
        return ""


class Client:
    def __init__(self, base_url: str, timeout: float = 30.0):
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout

    def request(
        self,
        method: str,
        path: str,
        *,
        token: str | None = None,
        body: Any = None,
        params: dict[str, Any] | None = None,
        raw_url: str | None = None,
        raise_for_status: bool = True,
    ) -> tuple[int, Any]:
        url = raw_url or f"{self.base_url}{path}"
        if params:
            clean = {k: v for k, v in params.items() if v is not None and v != ""}
            if clean:
                sep = "&" if "?" in url else "?"
                url = f"{url}{sep}{urllib.parse.urlencode(clean)}"
        data = None
        headers = {"Accept": "application/json"}
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        if token:
            headers["Authorization"] = f"Bearer {token}"
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                status = resp.status
                raw = resp.read().decode("utf-8", errors="replace")
        except urllib.error.HTTPError as exc:
            status = exc.code
            raw = exc.read().decode("utf-8", errors="replace")
        try:
            payload = json.loads(raw) if raw else None
        except json.JSONDecodeError:
            payload = raw
        if raise_for_status and not 200 <= status < 300:
            raise ApiError(status, payload, path, method)
        return status, payload

    def get(self, path: str, **kwargs) -> Any:
        return self.request("GET", path, **kwargs)[1]


def login(client: Client, email: str, password: str) -> dict[str, Any]:
    _, payload = client.request(
        "POST", "/auth/login", body={"email": email, "password": password}
    )
    data = payload["data"]
    user = data["user"]
    return {
        "email": email,
        "token": data["access_token"],
        "user": user,
        "prodi": user.get("prodi"),
    }


def parse_time_wib(value: str) -> datetime:
    text = (value or "").strip()
    if not text:
        raise ValueError("nilai waktu kosong")
    text = text.replace("T", " ")
    # Format tanggal dari API: "YYYY-MM-DD" atau ISO-8601 dengan offset.
    try:
        dt = datetime.fromisoformat(text)
    except ValueError:
        dt = datetime.strptime(text[:19], "%Y-%m-%d %H:%M:%S")
    if dt.tzinfo is None:
        return dt.replace(tzinfo=WIB)
    return dt.astimezone(WIB)


def ensure_active_periode(client: Client, dekanat_token: str) -> dict[str, Any]:
    periode_list = client.get("/periode-war", token=dekanat_token)["data"] or []
    active = next((p for p in periode_list if p.get("status") == "aktif"), None)
    if active:
        print(f"  [periode] Memakai periode aktif yang sudah ada: {active['nama']} (id={active['id']})")
        return active

    now = datetime.now(WIB)
    payload = {
        "nama": f"War Uji Konkurensi {now.strftime('%d/%m/%Y %H:%M')}",
        "semester": "Ganjil",
        "tahun_akademik": f"{now.year}/{now.year + 1}",
        "tanggal_mulai_war": (now - timedelta(hours=1)).isoformat(timespec="seconds"),
        "tanggal_akhir_war": (now + timedelta(days=4)).isoformat(timespec="seconds"),
        "tanggal_berlaku_mulai": now.strftime("%Y-%m-%d"),
        "tanggal_berlaku_akhir": (now + timedelta(days=3)).strftime("%Y-%m-%d"),
        "persentase_lock": 50,
        "jam_mulai_operasional": "07:30",
        "jam_akhir_operasional": "19:10",
        "durasi_slot_menit": 50,
        "hari_operasional": [1, 2, 3, 4, 5, 6],
        "batas_batal_jam": 24,
    }
    _, created = client.request("POST", "/periode-war", token=dekanat_token, body=payload)
    periode = created["data"]
    print(f"  [periode] Periode draft dibuat: {periode['nama']} (id={periode['id']}); mengaktifkan...")
    t0 = time.time()
    _, activated = client.request(
        "POST", f"/periode-war/{periode['id']}/aktifkan", token=dekanat_token
    )
    print(f"  [periode] Diaktifkan dalam {time.time() - t0:.2f}s")
    # Ambil ulang dari daftar untuk memastikan status & field terbaru.
    periode_list = client.get("/periode-war", token=dekanat_token)["data"] or []
    active = next((p for p in periode_list if p.get("status") == "aktif"), None)
    if not active:
        raise RuntimeError("Gagal mengaktifkan periode War untuk pengujian.")
    return active


def choose_test_date(periode: dict[str, Any]) -> str:
    now = datetime.now(WIB)
    mulai_berlaku = datetime.strptime(str(periode["tanggal_berlaku_mulai"])[:10], "%Y-%m-%d").date()
    akhir_berlaku = datetime.strptime(str(periode["tanggal_berlaku_akhir"])[:10], "%Y-%m-%d").date()
    akhir_war = parse_time_wib(periode["tanggal_akhir_war"]).date()
    mulai_war = parse_time_wib(periode["tanggal_mulai_war"]).date()
    hari_ops = {int(d) for d in periode.get("hari_operasional", [1, 2, 3, 4, 5, 6])}

    # Booking prodi diuji pada hari berikutnya agar seluruh slot berada di masa depan.
    earliest = max(now.date() + timedelta(days=1), mulai_berlaku, mulai_war)
    latest = min(akhir_berlaku, akhir_war)
    cursor = earliest
    while cursor <= latest:
        # PHP dayOfWeek: Minggu=0, Senin=1, ... Sabtu=6 == Python isoweekday() % 7
        php_dow = cursor.isoweekday() % 7
        if php_dow in hari_ops:
            return cursor.strftime("%Y-%m-%d")
        cursor += timedelta(days=1)
    raise RuntimeError(
        "Tidak ada tanggal operasional mendatang dalam rentang periode aktif "
        f"({earliest} s.d. {latest}). Tutup periode lama lalu jalankan ulang skrip atau sediakan periode yang mencakup besok."
    )


def mailpit_get(cli: Client, mailpit_url: str, path: str) -> Any:
    status, payload = cli.request("GET", "", raw_url=f"{mailpit_url.rstrip('/')}{path}")
    if status != 200:
        raise RuntimeError(f"Mailpit {path} -> HTTP {status}")
    return payload


def wait_for_temporary_password(
    cli: Client, mailpit_url: str, email: str, timeout: float = 20.0
) -> str:
    deadline = time.time() + timeout
    last_error = "email belum masuk Mailpit"
    while time.time() < deadline:
        listing = mailpit_get(cli, mailpit_url, "/api/v1/messages?limit=100")
        messages = listing.get("messages", []) if isinstance(listing, dict) else []
        for msg in messages:
            recipients = [str(r.get("Address", "")).lower() for r in msg.get("To", [])]
            if email.lower() not in recipients:
                continue
            msg_id = msg.get("ID")
            detail = mailpit_get(cli, mailpit_url, f"/api/v1/message/{msg_id}")
            body_html = detail.get("HTML") or ""
            body_text = detail.get("Text") or ""
            match = re.search(
                r"letter-spacing:1px;text-align:center;color:#1a2d54;?\"?>\s*([^<\s]+)\s*</div>",
                body_html,
            )
            if match:
                return html.unescape(match.group(1).strip())
            # Fallback: cari baris setelah "pertama kali:" pada teks polos.
            match = re.search(r"pertama kali:\s*\n+\s*(\S+)", body_text)
            if match:
                return html.unescape(match.group(1).strip())
            last_error = "email ditemukan tetapi password sementara tidak dapat diekstrak"
        time.sleep(0.5)
    raise RuntimeError(f"Gagal mendapatkan password sementara {email}: {last_error}")


def create_prodi_user(
    cli: Client,
    mailpit_url: str,
    dekanat_token: str,
    prodi: dict[str, Any],
    index: int,
    stamp: int,
) -> dict[str, Any]:
    email = f"stress.{stamp}.{index}@ft.unila.ac.id"
    body = {
        "name": f"Stress Test {prodi.get('jenjang', '')} {prodi['nama']}",
        "email": email,
        "prodi_id": prodi["id"],
    }
    _, payload = cli.request("POST", "/users", token=dekanat_token, body=body)
    user = payload["data"]
    temp_password = wait_for_temporary_password(cli, mailpit_url, email)
    print(
        f"  [akun] {email} dibuat (prodi {prodi.get('jenjang')} {prodi['nama']}), "
        f"email password sementara diterima via Mailpit"
    )
    return {"user": user, "email": email, "temp_password": temp_password}


def activate_prodi_user(
    cli: Client, account: dict[str, Any], index: int, stamp: int
) -> dict[str, Any]:
    session = login(cli, account["email"], account["temp_password"])
    new_password = f"StressBaru#{stamp % 100000}!{index}"
    _, changed = cli.request(
        "POST",
        "/auth/change-password",
        token=session["token"],
        body={
            "current_password": account["temp_password"],
            "password": new_password,
            "password_confirmation": new_password,
        },
    )
    data = changed["data"]
    return {
        "user_id": account["user"]["id"],
        "email": account["email"],
        "token": data["access_token"],
        "password": new_password,
        "user": data.get("user", session["user"]),
        "prodi": (data.get("user") or session["user"]).get("prodi") or session.get("prodi"),
    }


def choose_slot(cli: Client, token: str, tanggal: str) -> tuple[str, dict[str, Any]]:
    payload = cli.get("/kalender", token=token, params={"tanggal": tanggal})["data"]
    slots = payload.get("slots") or []
    candidates = [
        s
        for s in slots
        if s.get("status") == "tersedia"
        and s.get("display_status") == "tersedia"
        and s.get("can_book") is True
    ]
    if not candidates:
        raise RuntimeError(f"Tidak ada slot tersedia pada {tanggal}.")
    # Pilih slot yang paling awal pada ruangan pertama yang punya slot tersedia.
    candidates.sort(key=lambda s: (s["ruangan_id"], s["jam_mulai"]))
    slot = candidates[0]
    ruangan = next((r for r in payload.get("rooms", []) if r["id"] == slot["ruangan_id"]), None)
    slot_info = {
        "id": slot["id"],
        "tanggal": slot["tanggal"],
        "jam_mulai": slot["jam_mulai"],
        "jam_selesai": slot["jam_selesai"],
        "ruangan_id": slot["ruangan_id"],
        "ruangan_nama": (ruangan or {}).get("nama", f"Ruangan #{slot['ruangan_id']}"),
        "ruangan_kode": (ruangan or {}).get("kode", "-"),
        "gedung": ((ruangan or {}).get("gedung") or {}).get("nama", "-"),
    }
    return tanggal, slot_info


def main() -> int:
    parser = argparse.ArgumentParser(description="Uji konkurensi booking atomik Jadwalin FT")
    parser.add_argument(
        "--base-url",
        default=os.environ.get("JADWALIN_API_URL", "http://localhost:8000/api/v1"),
    )
    parser.add_argument(
        "--mailpit-url", default=os.environ.get("MAILPIT_URL", "http://localhost:8025")
    )
    parser.add_argument(
        "--dekanat-email",
        default=os.environ.get("DEKANAT_EMAIL", "dekanat@ft.unila.ac.id"),
    )
    parser.add_argument(
        "--dekanat-password",
        default=os.environ.get("DEKANAT_PASSWORD", "JadwalinFT2026!"),
    )
    parser.add_argument("--requests", type=int, default=20, help="Jumlah request paralel (minimal 20)")
    parser.add_argument("--users", type=int, default=3, help="Jumlah akun Staff Prodi penguji")
    parser.add_argument("--keep-data", action="store_true", help="Jangan bersihkan booking & akun uji")
    args = parser.parse_args()

    if args.requests < 20:
        print("Jumlah request harus >= 20 untuk uji konkurensi yang bermakna.", file=sys.stderr)
        return 2
    if args.users < 1:
        print("Jumlah user minimal 1.", file=sys.stderr)
        return 2
    per_user = math.ceil(args.requests / args.users)
    if per_user > 10:
        print(
            f"Pembagian {args.requests} request ke {args.users} user = {per_user}/user, "
            "melebihi rate limit booking 10/menit/user. Tambah --users.",
            file=sys.stderr,
        )
        return 2

    cli = Client(args.base_url)
    print("=== Jadwalin FT — Uji Konkurensi Booking Atomik ===")
    print(f"API      : {args.base_url}")
    print(f"Paralel  : {args.requests} request ke slot yang sama, tersebar ke {args.users} akun (maks {per_user}/akun)")

    print("\n[1/5] Login Staff Dekanat & memastikan periode War aktif")
    dekanat = login(cli, args.dekanat_email, args.dekanat_password)
    dekanat_token = dekanat["token"]
    periode = ensure_active_periode(cli, dekanat_token)
    tanggal = choose_test_date(periode)
    print(f"  [periode] Tanggal operasional uji: {tanggal}")

    print("\n[2/5] Menyiapkan akun Staff Prodi sementara")
    prodi_list = cli.get("/prodi", token=dekanat_token)["data"] or []
    users_payload = cli.get("/users", token=dekanat_token, params={"per_page": 100})["data"] or []
    occupied = {
        u["prodi_id"]
        for u in users_payload
        if u.get("prodi_id") and u.get("is_active") and u.get("role") == "staff_prodi"
    }
    available_prodi = [
        p for p in prodi_list if p.get("is_war_eligible") and p["id"] not in occupied
    ]
    if len(available_prodi) < args.users:
        print(
            f"Tidak cukup prodi eligible tanpa akun aktif ({len(available_prodi)} tersedia, butuh {args.users}). "
            "Nonaktifkan akun Staff Prodi uji terlebih dahulu.",
            file=sys.stderr,
        )
        return 2

    stamp = int(time.time())
    created_accounts: list[dict[str, Any]] = []
    active_accounts: list[dict[str, Any]] = []
    exit_code = 0
    winner_booking_id: int | None = None
    try:
        for i in range(args.users):
            acc = create_prodi_user(cli, args.mailpit_url, dekanat_token, available_prodi[i], i, stamp)
            created_accounts.append(acc)
            active_accounts.append(activate_prodi_user(cli, acc, i, stamp))
        print(f"  [akun] {len(active_accounts)} akun aktif & wajib-ganti-password sudah diselesaikan")

        print("\n[3/5] Memilih slot `tersedia` yang dapat dipesan semua akun")
        _, slot = choose_slot(cli, active_accounts[0]["token"], tanggal)
        for acc in active_accounts[1:]:
            payload = cli.get(
                "/kalender",
                token=acc["token"],
                params={"tanggal": tanggal, "ruangan_id": slot["ruangan_id"]},
            )["data"]
            found = next((s for s in payload.get("slots", []) if s["id"] == slot["id"]), None)
            if not found or not found.get("can_book"):
                raise RuntimeError(
                    f"Slot {slot['id']} tidak dapat dipesan oleh {acc['email']} (status {found and found.get('display_status')})."
                )
        print(
            f"  [slot] id={slot['id']} • {slot['ruangan_nama']} ({slot['ruangan_kode']}) — {slot['gedung']} • "
            f"{slot['tanggal']} {slot['jam_mulai']}–{slot['jam_selesai']}"
        )

        print(f"\n[4/5] Menembakkan {args.requests} POST /booking bersamaan...")
        barrier = Barrier(args.requests)
        results: list[dict[str, Any]] = []
        lock_results: list[dict[str, Any]] = [None] * args.requests  # type: ignore[list-item]

        def fire(idx: int) -> None:
            account = active_accounts[idx % len(active_accounts)]
            body = {
                "room_slot_ids": [slot["id"]],
                "nama_kegiatan": f"Uji Konkurensi Booking #{idx + 1}",
                "keterangan": "Stress test atomik — aman dibatalkan otomatis.",
            }
            try:
                barrier.wait(timeout=30)
            except Exception as exc:  # pragma: no cover
                lock_results[idx] = {"idx": idx, "user": account["email"], "status": 0, "code": "BARRIER", "message": str(exc)}
                return
            started = time.time()
            try:
                status, payload = cli.request(
                    "POST", "/booking", token=account["token"], body=body, raise_for_status=False
                )
                elapsed = time.time() - started
                code = ""
                message = ""
                booking_id = None
                if isinstance(payload, dict):
                    err = payload.get("error")
                    if isinstance(err, dict):
                        code = str(err.get("code") or "")
                        message = str(err.get("message") or "")
                    data = payload.get("data")
                    if isinstance(data, dict):
                        booking_id = data.get("id")
                    message = message or str(payload.get("message") or "")
                lock_results[idx] = {
                    "idx": idx,
                    "user": account["email"],
                    "status": status,
                    "code": code,
                    "message": message,
                    "booking_id": booking_id,
                    "elapsed_ms": round(elapsed * 1000, 1),
                }
            except Exception as exc:  # pragma: no cover
                lock_results[idx] = {
                    "idx": idx,
                    "user": account["email"],
                    "status": 0,
                    "code": "NETWORK",
                    "message": str(exc),
                }

        with ThreadPoolExecutor(max_workers=args.requests) as pool:
            list(pool.map(fire, range(args.requests)))
        results = [r for r in lock_results if r]

        status_counts: dict[int, int] = {}
        code_counts: dict[str, int] = {}
        for item in results:
            status_counts[item["status"]] = status_counts.get(item["status"], 0) + 1
            key = f"{item['status']} {item['code']}".strip()
            code_counts[key] = code_counts.get(key, 0) + 1
        winners = [r for r in results if r["status"] == 201]
        losers = [r for r in results if r["status"] == 409 and r["code"] == "SLOT_TAKEN"]

        print("  Ringkasan status:")
        for status, count in sorted(status_counts.items()):
            print(f"    HTTP {status}: {count} request")
        for key, count in sorted(code_counts.items()):
            print(f"    {key}: {count} request")
        latencies = [r["elapsed_ms"] for r in results if "elapsed_ms" in r]
        if latencies:
            print(
                f"  Latensi: min {min(latencies):.0f} ms • median {sorted(latencies)[len(latencies) // 2]:.0f} ms • maks {max(latencies):.0f} ms"
            )
        print("  Rincian per request:")
        for r in results:
            extra = f"booking_id={r.get('booking_id')}" if r.get("booking_id") else (r.get("code") or "-")
            print(f"    #{r['idx'] + 1:02d} [{r['status']}] {extra} — {r['message'][:70]}")

        passed = len(winners) == 1 and len(losers) == args.requests - 1 and len(results) == args.requests
        if passed:
            winner_booking_id = winners[0].get("booking_id")
            print(
                f"\n  HASIL: LULUS — tepat 1 booking dibuat (id={winner_booking_id}) dan "
                f"{len(losers)} request lainnya ditolak 409 SLOT_TAKEN."
            )
        else:
            exit_code = 1
            print(
                "\n  HASIL: GAGAL — harapan tepat 1×201 dan sisanya 409 SLOT_TAKEN; "
                f"didapat {code_counts}."
            )

        print("\n[5/5] Pembersihan data uji")
        if winner_booking_id and not args.keep_data:
            try:
                _, cancelled = cli.request(
                    "DELETE",
                    f"/booking/{winner_booking_id}",
                    token=dekanat_token,
                    body={"alasan": "Pembersihan otomatis setelah uji konkurensi booking."},
                )
                print(f"  [bersih] Booking pemenang #{winner_booking_id} dibatalkan oleh Dekanat; slot kembali tersedia.")
            except ApiError as exc:
                print(f"  [bersih] Peringatan: gagal membatalkan booking #{winner_booking_id}: {exc}")
        elif winner_booking_id and args.keep_data:
            print(f"  [bersih] --keep-data aktif: booking #{winner_booking_id} dipertahankan.")
        if not args.keep_data:
            for acc in created_accounts:
                try:
                    cli.request(
                        "PUT",
                        f"/users/{acc['user']['id']}",
                        token=dekanat_token,
                        body={"is_active": False},
                    )
                except ApiError as exc:
                    print(f"  [bersih] Peringatan: gagal menonaktifkan {acc['email']}: {exc}")
            print(f"  [bersih] {len(created_accounts)} akun uji dinonaktifkan.")
        else:
            print("  [bersih] --keep-data aktif: akun uji dipertahankan.")
    finally:
        # Tidak ada cleanup tambahan; semua tercatat di atas.
        pass

    print(f"\nSelesai dengan kode keluar {exit_code}.")
    return exit_code


if __name__ == "__main__":
    sys.exit(main())
