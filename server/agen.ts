// Menambah dan mengubah agen: draf, tanya balik, persetujuan. Alurnya ada di kantor/definisi/AGEN-BARU.md.
import { Ajv2020 } from "ajv/dist/2020.js";
import { jadiId, TOWER, type Agen, type Graph, type Pertanyaan, type Usulan } from "../bersama/tipe.ts";
import { S, tanyaClaude } from "./claude.ts";
import * as simpanan from "./simpanan.ts";
import { aturan, KANTOR, Tolak } from "./simpanan.ts";

export const ALAT_WEB = "pencarian web";

const ajv = new Ajv2020({ allErrors: true, strict: false });
const skema = simpanan.skema();
ajv.addSchema(skema, "kantor");
export function cocokSkema(bagian: "agen" | "graph", isi: unknown) {
  const cek = ajv.getSchema(`kantor#/$defs/${bagian}`)!;
  if (!cek(isi)) throw new Tolak(`Definisi belum lengkap: ${cek.errors!.slice(0, 3).map((e) => `${e.instancePath || "/"} ${e.message}`).join("; ")}`);
}

const SKEMA_ISI = {
  deskripsi: S.teks,
  input: S.daftar(S.objek({ nama: S.teks, bentuk: S.teks, wajib: S.ya, contoh: S.teks }, ["contoh"])),
  pekerjaan: S.daftar(S.teks),
  output: S.daftar(S.objek({ nama: S.teks, bentuk: S.teks, selesai_jika: S.daftar(S.teks), tindakan_tambahan: S.daftar(S.teks) }, ["tindakan_tambahan"])),
  alat: S.daftar(S.teks),
  larangan: S.daftar(S.teks),
};
const SKEMA_PERIKSA = S.objek({
  pertanyaan: S.daftar(S.objek({ bagian: S.pilih("input", "pekerjaan", "output", "alat", "larangan"), pertanyaan: S.teks, pilihan: S.daftar(S.teks), saran: S.teks })),
  asumsi: S.daftar(S.teks),
  definisi: S.objek(SKEMA_ISI),
});

interface HasilPeriksa { pertanyaan: Omit<Pertanyaan, "id">[]; asumsi: string[]; definisi: Pick<Agen, "deskripsi" | "input" | "pekerjaan" | "output" | "alat" | "larangan"> }

/** Menyimpan isian form sebagai usulan, lalu memeriksanya di latar belakang. */
export function ajukan(isi: Omit<Agen, "id" | "status"> & { id?: string }, berubah: () => void): string {
  const semua = simpanan.semuaAgen();
  const id = isi.id ? simpanan.idSah(isi.id) : jadiId(isi.nama, semua.map((a) => a.id));
  if (id === TOWER) throw new Tolak("Archon adalah agen bawaan dan tidak diubah lewat form ini.");
  if (isi.id && !semua.some((a) => a.id === id)) throw new Tolak("Agen itu tidak ditemukan.");
  if (simpanan.bacaUsulan(id)?.tahap === "diperiksa") throw new Tolak("Definisi ini masih diperiksa. Tunggu sebentar.");
  const definisi: Agen = { ...isi, id, asumsi: isi.asumsi ?? [], status: "draf" };
  cocokSkema("agen", definisi);
  void periksaUsulan({ definisi, tahap: "diperiksa", pertanyaan: [] }, "", berubah);
  return id;
}

export function jawab(id: string, jawaban: Record<string, string>, berubah: () => void) {
  const u = simpanan.bacaUsulan(id);
  if (u?.tahap !== "perlu_jawaban") throw new Tolak("Tidak ada pertanyaan yang menunggu jawaban.");
  if (u.pertanyaan.some((q) => !jawaban[q.id]?.trim())) throw new Tolak("Masih ada pertanyaan yang belum dijawab.");
  const tanya = u.pertanyaan.map((q) => `- [${q.bagian}] ${q.pertanyaan}\n  Jawaban pengguna: ${jawaban[q.id]}`).join("\n");
  void periksaUsulan({ ...u, tahap: "diperiksa" }, tanya, berubah);
}

async function periksaUsulan(u: Usulan, jawaban: string, berubah: () => void) {
  const { id, nama, status: _, ...isi } = u.definisi;
  simpanan.simpanUsulan(id, { ...u, galat: undefined });
  berubah();
  try {
    const h = await tanyaClaude<HasilPeriksa>({
      folder: KANTOR, skema: SKEMA_PERIKSA,
      sistem: `Kamu memeriksa definisi agen baru untuk sebuah kantor agen AI. Ikuti aturan kantor dan cara bertanya di bawah ini.\n\n${aturan()}\n\n---\n\n${simpanan.definisi("AGEN-BARU.md")}`,
      pesan: `Periksa definisi agen "${nama}" ini dengan enam pertanyaan di bagian "Kapan sistem bertanya balik".

\`\`\`json
${JSON.stringify(isi, null, 2)}
\`\`\`
${jawaban ? `\nPertanyaan sebelumnya dan jawabannya:\n${jawaban}\n` : ""}
Keadaan aplikasi saat ini: agen bisa membaca teks, CSV, PDF, dan gambar, dan menghasilkan berkas teks (markdown, CSV, JSON, HTML). Spreadsheet diserahkan sebagai CSV. Satu-satunya alat tambahan yang tersambung adalah "${ALAT_WEB}". Belum ada alat untuk mengirim atau mengubah sesuatu di luar kantor.

Isi jawabanmu:
- pertanyaan: hanya yang benar-benar menghalangi, semuanya sekaligus, dalam bahasa Indonesia yang singkat. Beri 2 sampai 4 pilihan jawaban yang konkret, dan tulis salah satu pilihan itu persis sebagai saran. Kosongkan jika tidak ada yang menghalangi. Jangan ulangi hal yang sudah dijawab.
- asumsi: hal lain yang belum jelas, ditulis sebagai asumsi. Pertahankan asumsi lama yang masih berlaku.
- definisi: definisi pengguna. Ubah hanya sejauh yang diperlukan untuk memasukkan jawaban pengguna; selain itu pertahankan kata-katanya.`,
    });
    const definisi: Agen = { ...u.definisi, ...h.definisi, asumsi: h.asumsi };
    cocokSkema("agen", definisi);
    simpanan.simpanUsulan(id, {
      definisi, tahap: h.pertanyaan.length ? "perlu_jawaban" : "menunggu_persetujuan",
      pertanyaan: h.pertanyaan.map((q, n) => ({ ...q, id: `q${n + 1}` })),
    });
  } catch (e) {
    simpanan.simpanUsulan(id, { ...u, tahap: u.pertanyaan.length ? "perlu_jawaban" : "draf", galat: (e as Error).message });
  }
  berubah();
}

export function setujui(id: string, asumsi: string[]) {
  const u = simpanan.bacaUsulan(id);
  if (u?.tahap !== "menunggu_persetujuan") throw new Tolak("Definisi ini belum siap disetujui.");
  const jadi: Agen = { ...u.definisi, asumsi: asumsi.map((a) => a.trim()).filter(Boolean), status: "belum_terhubung" };
  cocokSkema("agen", jadi);
  simpanan.simpanAgen(jadi);
  simpanan.simpanUsulan(id, null);
  simpanan.hitungStatusAgen();
}

export function buangUsulan(id: string) {
  if (simpanan.bacaAgen(id)) simpanan.simpanUsulan(id, null);
  else simpanan.hapusAgen(id);
}

export function hapus(id: string) {
  if (id === TOWER) throw new Tolak("Archon tidak bisa dihapus.");
  const pakai = simpanan.semuaGraph().filter((g) => [g.graph, simpanan.bacaGraph(g.graph.id)].some((x) => x?.node.some((n) => n.agen === id)));
  if (pakai.length) throw new Tolak(`Agen ini masih dipakai di graph ${pakai.map((g) => g.graph.nama).join(", ")}. Keluarkan dari graph lebih dulu.`);
  simpanan.hapusAgen(id);
}

export function aktifkan(id: string, aktif: boolean) {
  const a = simpanan.bacaAgen(id);
  if (!a) throw new Tolak("Agen itu tidak ditemukan.");
  simpanan.simpanAgen({ ...a, status: aktif ? "belum_terhubung" : "nonaktif" });
  simpanan.hitungStatusAgen();
}

/** Archon membaca graph dan menunjukkan yang bisa disalahpahami. Tidak mengubah apa pun. */
export async function tinjauGraph(g: Graph): Promise<{ pertanyaan: string[]; usulan: string[] }> {
  const pakai = new Set(g.node.map((n) => n.agen));
  return tanyaClaude({
    folder: KANTOR, skema: S.objek({ pertanyaan: S.daftar(S.teks), usulan: S.daftar(S.teks) }),
    sistem: `${simpanan.bacaSkill(TOWER)}\n\n---\n\n${aturan()}\n\n---\n\n${simpanan.definisi("GRAPH.md")}`,
    pesan: `Tinjau graph ini untuk pengguna. Pemeriksaan bentuknya sudah dilakukan aplikasi, jadi baca artinya saja.

Graph:
\`\`\`json
${JSON.stringify(g, null, 2)}
\`\`\`
Agen yang dipakai:
\`\`\`json
${JSON.stringify(simpanan.agenJadi().filter((a) => pakai.has(a.id)), null, 2)}
\`\`\`
- pertanyaan: hanya jika sebuah pesan tidak menjelaskan tugas penerimanya, atau dua syarat dari node yang sama bisa dibaca bertentangan. Sebut nama sambungannya.
- usulan: paling banyak 3 perubahan yang jelas manfaatnya, masing-masing satu kalimat. Kosongkan jika graph sudah baik.
Tulis dalam bahasa Indonesia yang singkat dan sebut agen dengan namanya, bukan id-nya.`,
  });
}
