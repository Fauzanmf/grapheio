// Bentuk data kantor. Bagian agen dan graph mengikuti kantor/definisi/skema.json.

export type StatusAgen =
  | "draf" | "perlu_jawaban" | "menunggu_persetujuan" | "belum_terhubung" | "aktif" | "nonaktif";

export type StatusKerja =
  | "menganggur" | "bekerja" | "menunggu_agen" | "menunggu_pengguna" | "merevisi" | "bermasalah" | "selesai";

export interface InputAgen { nama: string; bentuk: string; wajib: boolean; contoh?: string }
export interface OutputAgen { nama: string; bentuk: string; selesai_jika: string[]; tindakan_tambahan?: string[] }

export interface Agen {
  id: string;
  nama: string;
  deskripsi: string;
  input: InputAgen[];
  pekerjaan: string[];
  output: OutputAgen[];
  alat?: string[];
  larangan?: string[];
  asumsi?: string[];
  status: StatusAgen;
}

export interface NodeGraph {
  id: string;
  jenis: "masuk" | "agen" | "keluar";
  agen?: string;
  peran?: string;
  mulai_saat?: "semua" | "salah_satu";
}

export interface Sambungan {
  id: string;
  nama: string;
  dari: string;
  ke: string;
  pesan: string;
  bawaan: string[];
  /** Nama bawaan di node penerima, bila berbeda: { "ringkasan": "bahan" }. */
  sebagai?: Record<string, string>;
  syarat?: string;
  putaran_maks?: number;
}

export interface Graph {
  id: string;
  nama: string;
  tujuan: string;
  input: string[];
  larangan?: string[];
  node: NodeGraph[];
  sambungan: Sambungan[];
}

export type Letak = Record<string, { x: number; y: number }>;

/** Graph seperti yang tampil di editor: versi tersimpan, dan draf bila ada perubahan yang belum lolos. */
export interface GraphTampil {
  graph: Graph;
  letak: Letak;
  tersimpan: boolean;
  adaDraf: boolean;
  salah: Salah[];
}

export interface Salah { pesan: string; node?: string; sambungan?: string }

export interface Pertanyaan { id: string; bagian: string; pertanyaan: string; pilihan: string[]; saran?: string }

/** Definisi yang belum disetujui. Versi lama agen tetap dipakai sampai usulan ini disetujui. */
export interface Usulan {
  definisi: Agen;
  tahap: "draf" | "diperiksa" | "perlu_jawaban" | "menunggu_persetujuan";
  pertanyaan: Pertanyaan[];
  galat?: string;
}

export interface AgenTampil { id: string; agen: Agen | null; usulan: Usulan | null; skill: string; bawaan: boolean }

/** Kelompok agen di Denah, diatur pengguna. Hanya tampilan; alur kerja tetap ditentukan graph. */
export interface Ruangan { id: string; nama: string; agen: string[] }

export interface Catatan {
  id: string;
  tanggal: string;
  agen: string;
  graph: string;
  jenis_pekerjaan: string;
  masalah: string;
  penyebab: string;
  perbaikan: string;
  sumber: "koreksi_pengguna" | "dikembalikan" | "gagal";
  status: "aktif" | "diarsipkan";
}

/** Satu bahan kerja: nama output atau input, dan berkas isinya (relatif ke folder pekerjaan). */
export type Barang = string[];

export interface Laporan {
  node: string;
  agen: string;
  waktu: string;
  langkah: number;
  status: StatusKerja;
  ringkasan: string;
  hasil: Record<string, Barang>;
  sambungan_dipilih: string[];
  pemeriksaan?: string;
  kendala?: string;
  asumsi?: string[];
}

export interface Tertahan {
  node: string;
  status: "bermasalah" | "menunggu_pengguna";
  sebab: "tanpa_syarat" | "putaran_habis" | "agen_bertanya" | "gagal";
  alasan: string;
  sambungan?: string;
}

export interface Rencana {
  nama: string;
  hasil: string;
  jalur: "graph" | "arahan_langsung";
  graph: Graph;
  langkah: { agen: string; kerja: string; output: string }[];
  tindakan: string[];
  asumsi: string[];
  perbaikan: string[];
  pemetaan: Record<string, Barang>;
}

export interface PekerjaanTampil {
  id: string;
  dibuat: string;
  permintaan: string;
  berkas: string[];
  tahap: "merencanakan" | "menunggu_persetujuan" | "perlu_jawaban" | "berjalan" | "terhenti" | "selesai" | "dibatalkan" | "gagal";
  pertanyaan: string[];
  rencana: Rencana | null;
  status: Record<string, StatusKerja>;
  putaran: Record<string, number>;
  tertahan: Tertahan[];
  laporan: Laporan[];
  hasil: Record<string, Barang> | null;
  galat?: string;
}

export type Model = "haiku" | "sonnet" | "opus";

export interface Keadaan {
  agen: AgenTampil[];
  graph: GraphTampil[];
  ruangan: Ruangan[];
  pekerjaan: PekerjaanTampil[];
  catatan: Catatan[];
  laranganKantor: string[];
  aturan: string;
  model: Model;
  /** Warna dasar tampilan, #rrggbb. */
  warna: string;
  /** Kantor ini memakai kunci dari .env. */
  berkunci: boolean;
}

export type Peristiwa =
  | { jenis: "berubah" }
  | { jenis: "serah"; dari: string; ke: string; nama: string; kembali: boolean };

export const TOWER = "control-tower";
export const POLA_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function jadiId(nama: string, dipakai: Iterable<string> = []): string {
  const dasar = nama.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 58).replace(/-+$/, "") || "tanpa-nama";
  const ada = new Set(dipakai);
  let id = dasar;
  for (let n = 2; ada.has(id); n++) id = `${dasar}-${n}`;
  return id;
}
