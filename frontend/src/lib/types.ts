export type Role = 'staff_prodi' | 'staff_dekanat';

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message: string;
  meta?: PaginationMeta | null;
}

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  role_label: string;
  prodi_id: number | null;
  prodi: Prodi | null;
  is_active: boolean;
  must_change_password: boolean;
  profile_photo_url?: string | null;
  has_profile_photo?: boolean;
  created_at: string | null;
}

export interface Jurusan {
  id: number;
  nama: string;
  nama_singkat: string;
  kode: string;
  gedung_utama: string | null;
  jumlah_prodi?: number;
  created_at?: string | null;
}

export interface Prodi {
  id: number;
  nama: string;
  jenjang: string;
  kode: string;
  jurusan_id: number | null;
  is_war_eligible: boolean;
  jurusan?: Pick<Jurusan, 'id' | 'nama' | 'nama_singkat'> & { kode?: string } | null;
  created_at?: string | null;
  bookings_count?: number;
}

export interface Gedung {
  id: number;
  nama: string;
  kode: string;
  jumlah_ruangan?: number;
  created_at?: string | null;
}

export interface Fasilitas {
  tv: number;
  papan_tulis: number;
  ac: number;
  proyektor: number;
  gorden_layar: boolean;
  kursi_mahasiswa: number;
  meja_dosen: number;
  kipas_angin: number;
  jaringan_internet: boolean;
}

export interface Ruangan {
  id: number;
  nama: string;
  kode: string;
  gedung_id: number;
  lantai: string;
  kapasitas: number;
  minimal_mahasiswa: number;
  fasilitas: Partial<Fasilitas>;
  kondisi: 'baik' | 'rusak_ringan' | 'rusak_berat';
  is_active: boolean;
  catatan: string | null;
  gedung?: Pick<Gedung, 'id' | 'nama' | 'kode'> | null;
  created_at?: string | null;
}

export interface PeriodeWar {
  id: number;
  nama: string;
  semester: 'Ganjil' | 'Genap' | 'Pendek';
  tahun_akademik: string;
  tanggal_mulai_war: string;
  tanggal_akhir_war: string;
  tanggal_berlaku_mulai: string;
  tanggal_berlaku_akhir: string;
  hari_operasional: number[];
  batas_batal_jam: number;
  status: 'draft' | 'aktif' | 'tutup' | 'arsip';
  status_label: string;
  is_dalam_rentang_war: boolean;
  total_slot?: number;
  jumlah_booking?: number;
  creator?: { id: number; name: string } | null;
  created_at?: string | null;
}

export type DisplayStatus = 'kosong' | 'terisi' | 'ditutup';

export interface SlotBookingInfo {
  booking_id: number;
  prodi_id: number;
  prodi_nama: string | null;
  prodi_jenjang: string | null;
  nama_kegiatan: string;
  nama_dosen?: string | null;
  keterangan: string | null;
  milik_sendiri: boolean;
}

export interface RoomSlot {
  id: number;
  ruangan_id: number;
  periode_war_id: number;
  hari_ke?: number;
  hari_label?: string;
  tanggal: string;
  jam_mulai: string;
  jam_selesai: string;
  jam_mulai_detik: string;
  jam_selesai_detik: string;
  status: 'tersedia' | 'terbooking' | 'ditutup';
  display_status: DisplayStatus;
  can_book: boolean;
  is_masked: boolean;
  label: string | null;
  booking: SlotBookingInfo | null;
}

/** Slot 50 menit yang digabung menjadi satu sesi. */
export interface SesiSlot extends RoomSlot {
  slot_ids: number[];
  sks: number;
}

export interface KalenderPayload {
  periode: PeriodeWar | null;
  hari_ke?: number;
  hari_label?: string;
  hari_operasional_list?: { hari_ke: number; label: string; tanggal: string }[];
  tanggal: string | null;
  is_hari_operasional: boolean;
  times: { kategori: 'pagi' | 'siang'; jam_mulai: string; jam_selesai: string; sks: number }[];
  rooms: Ruangan[];
  slots: SesiSlot[];
}

export interface Booking {
  id: number;
  periode_war_id: number;
  ruangan_id: number;
  prodi_id: number;
  user_id: number;
  hari_ke?: number;
  hari_label?: string;
  tanggal: string;
  jam_mulai: string;
  jam_selesai: string;
  jumlah_slot: number;
  nama_kegiatan: string;
  jumlah_mahasiswa: number | null;
  nama_dosen?: string | null;
  keterangan: string | null;
  status: 'confirmed' | 'cancelled_by_prodi' | 'cancelled_by_dekanat';
  status_label: string;
  cancelled_by: number | null;
  cancelled_at: string | null;
  alasan_pembatalan: string | null;
  alasan_override: string | null;
  is_dekanat_override: boolean;
  created_at: string | null;
  updated_at: string | null;
  ruangan?: {
    id: number;
    nama: string;
    kode: string;
    kapasitas: number;
    lantai: string;
    gedung: { id: number; nama: string; kode: string } | null;
  } | null;
  prodi?: {
    id: number;
    nama: string;
    jenjang: string;
    kode: string;
    jurusan: { id: number; nama: string; nama_singkat: string } | null;
  } | null;
  user?: { id: number; name: string; email: string } | null;
  cancelled_by_user?: { id: number; name: string } | null;
  periode_war?: {
    id: number;
    nama: string;
    semester: string;
    tahun_akademik: string;
    batas_batal_jam: number;
    status: string;
  } | null;
  slot_ids?: number[];
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  booking_id: number | null;
  read_at: string | null;
  created_at: string | null;
}

export interface NotificationsPayload {
  items: NotificationItem[];
  unread_count: number;
}

export interface ActivityLog {
  id: number;
  user_id: number | null;
  user_name: string | null;
  role: string | null;
  action: string;
  entity_type: string | null;
  entity_id: number | null;
  metadata: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string | null;
}

export interface PublicPeriode {
  id: number;
  nama: string;
  semester: string;
  tahun_akademik: string;
  tanggal_mulai_war: string;
  tanggal_akhir_war: string;
  tanggal_berlaku_mulai: string;
  tanggal_berlaku_akhir: string;
  is_dalam_rentang_war: boolean;
  status: string;
  jumlah_ruangan: number;
  sesi_per_hari: number;
}

export interface PublicFilterOptions {
  gedung: { id: number; nama: string; kode: string }[];
  jurusan: { id: number; nama: string; nama_singkat: string; kode: string }[];
  prodi: { id: number; nama: string; jenjang: string; kode: string; jurusan_id: number | null }[];
  ruangan: (Pick<Ruangan, 'id' | 'nama' | 'kode' | 'gedung_id' | 'lantai' | 'kapasitas' | 'minimal_mahasiswa' | 'fasilitas' | 'kondisi' | 'catatan'>)[];
}

export interface PublicJadwalItem {
  id: number;
  hari_ke?: number;
  hari_label?: string;
  tanggal: string;
  jam_mulai: string;
  jam_selesai: string;
  jumlah_slot: number;
  nama_kegiatan: string;
  nama_dosen?: string | null;
  prodi: { id: number; nama: string; jenjang: string; jurusan_nama: string | null; jurusan_singkat: string | null } | null;
  ruangan: {
    id: number;
    nama: string;
    kode: string;
    kapasitas: number;
    lantai: string;
    gedung: { id: number; nama: string; kode: string } | null;
  } | null;
}

export interface ProdiDashboard {
  prodi: {
    id: number;
    nama: string;
    jenjang: string;
    kode: string;
    jurusan: { id: number; nama: string; nama_singkat: string } | null;
  } | null;
  stats: {
    total_booking_aktif: number;
    jadwal_hari_ini: number;
    jadwal_mendatang: number;
    total_slot_terpakai: number;
  };
  war: WarInfo;
  periode_aktif: PeriodeWar | null;
  jadwal_hari_ini: Booking[];
  booking_aktif: Booking[];
  server_time: string;
}

export interface WarInfo {
  status: 'tidak_ada' | 'belum_mulai' | 'aktif' | 'selesai';
  nama_periode: string | null;
  semester?: string;
  tahun_akademik?: string;
  tanggal_mulai_war?: string;
  tanggal_akhir_war?: string;
  dalam_rentang_war: boolean;
  detik_tersisa: number;
  hari_tersisa: number;
}

export interface DekanatDashboard {
  stats: {
    total_booking: number;
    booking_aktif: number;
    total_booking_dibatalkan: number;
    total_override: number;
    total_ruangan: number;
    total_slot_terpakai: number;
  };
  war: WarInfo;
  periode_aktif: PeriodeWar | null;
  per_jurusan: {
    jurusan_id: number;
    nama: string;
    nama_singkat: string;
    total_booking: number;
    booking_aktif: number;
    slot_terpakai: number;
  }[];
  top_ruangan: {
    ruangan_id: number;
    nama: string;
    kode: string;
    gedung: string | null;
    total_booking: number;
    total_slot: number;
  }[];
  utilisasi_gedung: {
    gedung_id: number;
    nama: string;
    total_slot: number;
    terbooking: number;
    utilisasi_persen: number;
  }[];
  anomali_terbaru: {
    id: number;
    nama_kegiatan: string;
    ruangan: string | null;
    prodi: string | null;
    tanggal: string | null;
    status: string;
    is_dekanat_override: boolean;
    alasan: string | null;
    updated_at: string | null;
  }[];
  server_time: string;
}

export interface LaporanData {
  ringkasan: {
    total_booking: number;
    booking_aktif: number;
    booking_dibatalkan: number;
    slot_terpakai: number;
    total_override: number;
    total_slot_tersedia: number;
    utilisasi_persen: number;
  };
  periode: { id: number; nama: string; semester: string; tahun_akademik: string; status: string } | null;
  per_prodi: {
    prodi_id: number;
    prodi: string;
    jenjang: string;
    jurusan: string | null;
    total_booking: number;
    booking_aktif: number;
    booking_dibatalkan: number;
    slot_terpakai: number;
    total_slot: number;
    total_override: number;
    rata_slot_per_booking: number;
  }[];
  per_jurusan: {
    jurusan_id: number;
    nama: string;
    total_booking: number;
    booking_aktif: number;
    slot_terpakai: number;
  }[];
  per_gedung: {
    gedung_id: number;
    nama: string;
    total_booking: number;
    slot_terpakai: number;
    total_slot_tersedia: number;
    utilisasi_persen: number;
  }[];
  per_ruangan: {
    ruangan_id: number;
    nama: string;
    kode: string;
    gedung: string | null;
    lantai: string | null;
    kapasitas: number;
    total_booking: number;
    booking_aktif: number;
    slot_terpakai: number;
  }[];
  charts: {
    bar_gedung: { labels: string[]; series: number[] };
    bar_jurusan: { labels: string[]; series: number[] };
    pie_prodi: { labels: string[]; series: number[]; booking: number[] };
  };
  generated_at: string;
}
