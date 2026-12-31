// Satu pekerjaan dari permintaan sampai hasil: rencana, persetujuan, agen yang berjalan menurut graph, dan koreksi.
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { daftarAgen, periksa } from "../bersama/periksa.ts";
import { Penjalan, type IsiKeadaan, type Tugas } from "../bersama/graph.ts";
import { jadiId, TOWER, type Agen, type Barang, type Catatan, type Graph, type PekerjaanTampil, type Peristiwa, type Rencana } from "../bersama/tipe.ts";
import { ALAT_WEB, cocokSkema } from "./agen.ts";
import { S, tanyaClaude } from "./claude.ts";
import * as simpanan from "./simpanan.ts";
import { aturan, bacaJson, dirPekerjaan, Tolak, tulisJson } from "./simpanan.ts";

interface Pekerjaan extends Omit<PekerjaanTampil, "status" | "putaran" | "tertahan" | "hasil"> {
  graphDipilih: string | null;
  percakapan: string[];
  mesin: IsiKeadaan | null;
  koreksi: { agen: string; pesan: string }[];
  langkah: number;
}

let siarkan: (p: Peristiwa) => void = () => {};
const berubah = () => siarkan({ jenis: "berubah" });
const semua = new Map<string, Pekerjaan>();
const jalan = new Map<string, Map<number, AbortController>>();

const simpan = (p: Pekerjaan) => { tulisJson(join(dirPekerjaan(p.id), "pekerjaan.json"), p); berubah(); };
function ambil(id: string): Pekerjaan {
  const p = semua.get(id);
  if (!p) throw new Tolak("Pekerjaan itu tidak ditemukan.");
  return p;
}

export function muat(siar: typeof siarkan) {
  siarkan = siar;
  for (const id of simpanan.idPekerjaan()) {
    const p = bacaJson<Pekerjaan>(join(dirPekerjaan(id), "pekerjaan.json"), null!);
    // Pekerjaan yang hanya menunggu jawaban pengguna tidak punya agen yang terputus, jadi tetap berjalan.
    if (p.tahap === "berjalan" && !(p.mesin?.tertahan.length && p.mesin.antre.every((t) => p.mesin!.tertahan.some((x) => x.node === t.ke)))) p.tahap = "terhenti";
    if (p.tahap === "merencanakan") { p.tahap = "gagal"; p.galat = "Aplikasi ditutup sebelum rencana selesai."; }
    semua.set(id, p);
  }
}

export function tampil(): PekerjaanTampil[] {
  return [...semua.values()].sort((a, b) => b.dibuat.localeCompare(a.dibuat)).map((p) => {
    const { mesin, graphDipilih: _g, percakapan: _p, koreksi: _k, langkah: _l, ...sisa } = p;
    return { ...sisa, status: mesin?.status ?? {}, putaran: mesin?.putaran ?? {}, tertahan: mesin?.tertahan ?? [], hasil: mesin?.hasil ?? null };
  });
}

// Permintaan dan rencana

export function buat(permintaan: string, berkas: { nama: string; dari: string }[], graph: string | null): string {
  if (!permintaan.trim() && !berkas.length) throw new Tolak("Tulis permintaan atau lampirkan berkas.");
  const waktu = new Date();
  const id = jadiId(`${waktu.toISOString().slice(0, 16)}-${permintaan.slice(0, 32)}`, semua.keys());
  const masuk = join(dirPekerjaan(id), "masuk");
  mkdirSync(masuk, { recursive: true });
  writeFileSync(join(masuk, "permintaan.md"), permintaan);
  const nama: string[] = [];
  for (const b of berkas) {
    let n = b.nama;
    for (let i = 2; nama.includes(n) || n === "permintaan.md"; i++) n = `${basename(b.nama, extname(b.nama))}-${i}${extname(b.nama)}`;
    copyFileSync(b.dari, join(masuk, n));
    nama.push(n);
  }
  const p: Pekerjaan = {
    id, dibuat: waktu.toISOString(), permintaan, berkas: nama, tahap: "merencanakan", pertanyaan: [], rencana: null, laporan: [],
    graphDipilih: graph, percakapan: [], mesin: null, koreksi: [], langkah: 0,
  };
  semua.set(id, p);
  void rencanakan(p);
  return id;
}

const SKEMA_RENCANA = S.objek({
  perlu_jawaban: S.daftar(S.teks),
  nama: S.teks,
  hasil: S.teks,
  jalur: S.pilih("graph", "arahan_langsung"),
  graph_id: S.teks,
  arahan: S.objek({
    input: S.daftar(S.teks),
    node: S.daftar(S.objek({ id: S.teks, agen: S.teks, peran: S.teks }, ["peran"])),
    sambungan: S.daftar(S.objek({ nama: S.teks, dari: S.teks, ke: S.teks, pesan: S.teks, bawaan: S.daftar(S.teks) })),
  }),
  langkah: S.daftar(S.objek({ agen: S.teks, kerja: S.teks, output: S.teks })),
  tindakan: S.daftar(S.teks),
  asumsi: S.daftar(S.teks),
  perbaikan: S.daftar(S.teks),
  pemetaan: S.daftar(S.objek({ input: S.teks, sumber: S.daftar(S.teks) })),
}, ["graph_id", "arahan"]);

interface JawabanRencana extends Omit<Rencana, "graph" | "pemetaan"> {
  perlu_jawaban: string[];
  graph_id?: string;
  arahan?: { input: string[]; node: { id: string; agen: string; peran?: string }[]; sambungan: { nama: string; dari: string; ke: string; pesan: string; bawaan: string[] }[] };
  pemetaan: { input: string; sumber: string[] }[];
}

const jsonBlok = (x: unknown) => `\`\`\`json\n${JSON.stringify(x, null, 2)}\n\`\`\``;
const catatanCocok = (graph: string, agen?: string) =>
  simpanan.catatan().filter((c) => c.status === "aktif" && (c.graph === graph || c.graph === "semua") && (!agen || c.agen === agen));

async function rencanakan(p: Pekerjaan) {
  p.tahap = "merencanakan";
  p.galat = undefined;
  simpan(p);
  const kendali = new AbortController();
  jalan.set(p.id, new Map([[0, kendali]]));
  try {
    const siap = simpanan.graphSiap(), aktif = simpanan.agenJadi().filter((a) => a.status === "aktif");
    const dipilih = p.graphDipilih ? siap.find((g) => g.id === p.graphDipilih) : null;
    if (p.graphDipilih && !dipilih) throw new Tolak("Graph yang dipilih belum tersimpan atau tidak lolos pemeriksaan. Perbaiki di halaman Graph.");
    if (!siap.length && !aktif.length) throw new Tolak("Belum ada graph yang siap dan belum ada agen aktif. Hubungkan agen di halaman Graph lebih dulu.");
    const bagian = [
      "Kerjakan bagian A dari SKILL.md: susun rencana untuk permintaan baru ini. Jangan mengerjakan tugasnya.",
      `## Permintaan pengguna\n${p.permintaan || "(tanpa teks, lihat berkas)"}`,
      `## Berkas\n${p.berkas.length ? p.berkas.map((b) => `- ${b}`).join("\n") + "\nBuka berkas hanya jika isinya memengaruhi rencana." : "Tidak ada."}`,
      dipilih ? `## Graph yang dipilih pengguna\n${jsonBlok(dipilih)}` : `## Graph yang siap dipakai\n${jsonBlok(siap)}`,
      `## Agen aktif\n${jsonBlok(aktif)}`,
      `## Catatan perbaikan\n${jsonBlok(simpanan.catatan().filter((c) => c.status === "aktif"))}`,
      p.rencana ? `## Rencana sebelumnya\n${jsonBlok({ ...p.rencana, graph: p.rencana.graph.id })}` : "",
      p.percakapan.length ? `## Percakapan dengan pengguna tentang rencana ini\n${p.percakapan.join("\n")}` : "",
      `## Cara mengisi jawaban
- perlu_jawaban: hanya kekurangan yang membuat pekerjaan tidak bisa berjalan, atau penjelasan jika tidak ada agen yang cocok beserta definisi agen yang kurang. Jika diisi, bagian lain boleh berupa perkiraan terbaik.
- jalur graph: isi graph_id. ${dipilih ? "Pengguna sudah memilih graph, jadi pakai graph itu." : "Pilih graph hanya jika tujuannya jelas cocok dengan permintaan."}
- jalur arahan_langsung: isi arahan. Pakai hanya agen aktif di atas. Node awal bernama "masuk" dan node akhir bernama "keluar" selalu ada dan tidak ditulis di arahan.node, tetapi ditulis di sambungan. arahan.input adalah nama bahan yang masuk ke kantor. Setiap bawaan harus persis sama dengan nama output pengirim atau nama bahan yang sudah diterimanya, dan setiap input wajib agen harus dibawa ke nodenya. Sambungan tidak boleh berputar.
- pemetaan: untuk setiap input graph atau arahan.input, sebutkan sumbernya: "permintaan" untuk teks permintaan, atau nama berkas persis seperti di atas.
- langkah: satu baris per agen, dengan nama agennya. output adalah nama hasil langkah itu.
- tindakan: hanya tindakan yang keluar dari kantor, berbiaya, atau tidak bisa dibatalkan. Aplikasi belum punya alat untuk tindakan seperti itu; jika permintaan membutuhkannya, tulis di asumsi bahwa bagian itu dikerjakan pengguna sendiri.
- perbaikan: isi perbaikan dari catatan yang dipakai, satu kalimat per catatan.
Tulis untuk pengguna, dalam bahasa permintaannya, singkat dan jelas. Kosongkan daftar yang tidak ada isinya.`,
    ].filter(Boolean);

    let teguran = "";
    for (let coba = 0; ; coba++) {
      const j = await tanyaClaude<JawabanRencana>({
        folder: join(dirPekerjaan(p.id), "masuk"), skema: SKEMA_RENCANA, batal: kendali.signal,
        sistem: `${aturan()}\n\n---\n\n${simpanan.bacaSkill(TOWER)}`, pesan: bagian.join("\n\n") + teguran,
      });
      if (j.perlu_jawaban.length) {
        p.pertanyaan = j.perlu_jawaban;
        p.tahap = "perlu_jawaban";
        break;
      }
      try {
        p.rencana = susun(p, j, dipilih ?? siap.find((g) => g.id === j.graph_id) ?? null, aktif);
        p.pertanyaan = [];
        p.tahap = "menunggu_persetujuan";
        break;
      } catch (e) {
        if (coba >= 2) throw e;
        teguran = `\n\n## Rencana yang baru kamu tulis tidak bisa dijalankan\n${(e as Error).message}\nPerbaiki dan tulis ulang seluruh rencana.`;
      }
    }
  } catch (e) {
    if (kendali.signal.aborted) return;
    p.tahap = "gagal";
    p.galat = (e as Error).message;
  }
  jalan.delete(p.id);
  simpan(p);
}

function susun(p: Pekerjaan, j: JawabanRencana, siap: Graph | null, aktif: Agen[]): Rencana {
  let graph: Graph;
  if (p.graphDipilih || j.jalur === "graph") {
    if (!siap) throw new Tolak(`Graph "${j.graph_id}" tidak ada.`);
    graph = siap;
  } else {
    if (!j.arahan?.node.length) throw new Tolak("Arahan langsung belum menyebut agen.");
    graph = {
      id: "arahan-langsung", nama: j.nama || "Arahan langsung", tujuan: j.hasil || j.nama || "Arahan langsung", input: j.arahan.input,
      node: [{ id: "masuk", jenis: "masuk" }, ...j.arahan.node.map((n) => ({ id: n.id, jenis: "agen" as const, agen: n.agen, ...(n.peran ? { peran: n.peran } : {}) })), { id: "keluar", jenis: "keluar" }],
      sambungan: j.arahan.sambungan.map((s, n) => ({ id: `s${n + 1}`, ...s })),
    };
    cocokSkema("graph", graph);
    const asing = graph.node.filter((n) => n.agen && n.agen !== TOWER && !aktif.some((a) => a.id === n.agen));
    if (asing.length) throw new Tolak(`Bukan agen aktif: ${asing.map((n) => n.agen).join(", ")}.`);
    const salah = periksa(graph, aktif, { arahanLangsung: true });
    if (salah.length) throw new Tolak(salah.map((s) => s.pesan).join("\n"));
  }
  const ada = new Map([["permintaan", "masuk/permintaan.md"], ...p.berkas.map((b) => [b, `masuk/${b}`] as const)]);
  const pemetaan = Object.fromEntries(graph.input.map((i) => {
    const sumber = j.pemetaan.find((x) => x.input === i)?.sumber.flatMap((s) => ada.get(s) ?? []) ?? [];
    return [i, sumber.length ? sumber : [...ada.values()]];
  }));
  const { nama, hasil, langkah, tindakan, asumsi, perbaikan } = j;
  return { nama, hasil, jalur: graph === siap ? "graph" : "arahan_langsung", graph, langkah, tindakan, asumsi, perbaikan, pemetaan };
}

/** Pengguna menjawab pertanyaan, meminta perubahan rencana, atau mencoba lagi. */
export function balas(id: string, pesan: string) {
  const p = ambil(id);
  if (!["perlu_jawaban", "menunggu_persetujuan", "gagal"].includes(p.tahap)) throw new Tolak("Rencana pekerjaan ini tidak bisa diubah lagi.");
  if (p.pertanyaan.length) p.percakapan.push(`Archon bertanya: ${p.pertanyaan.join(" ")}`);
  if (pesan.trim()) p.percakapan.push(`Pengguna: ${pesan.trim()}`);
  void rencanakan(p);
}

export function setujui(id: string) {
  const p = ambil(id);
  if (p.tahap !== "menunggu_persetujuan" || !p.rencana) throw new Tolak("Tidak ada rencana yang menunggu persetujuan.");
  p.mesin = Penjalan.mulai(p.rencana.graph, p.rencana.pemetaan).k;
  p.tahap = "berjalan";
  simpan(p);
  for (const t of p.mesin.antre) siarkan({ jenis: "serah", dari: TOWER, ke: agenDari(p, t.ke), nama: "mulai", kembali: false });
  lanjutkan(p);
}

// Pengerjaan

const agenDari = (p: Pekerjaan, node: string) => p.mesin!.graph.node.find((n) => n.id === node)?.agen ?? "";

function lanjutkan(p: Pekerjaan) {
  const m = new Penjalan(p.mesin!);
  if (!jalan.has(p.id)) jalan.set(p.id, new Map());
  const kerja = jalan.get(p.id)!;
  // Tugas yang digantikan oleh pengembalian tidak perlu diteruskan.
  for (const [no, k] of kerja) if (!m.k.antre.some((t) => t.no === no)) { k.abort(); kerja.delete(no); }
  if (p.tahap !== "berjalan") return;
  for (const t of m.tugas()) {
    if (kerja.has(t.no) || m.k.tertahan.some((x) => x.node === t.ke)) continue;
    const kendali = new AbortController();
    kerja.set(t.no, kendali);
    void kerjakan(p, t, kendali);
  }
  if (m.k.hasil) {
    p.tahap = "selesai";
    simpan(p);
    void catatPelajaran(p);
  }
}

interface HasilAgen {
  status: "selesai" | "menunggu_pengguna" | "bermasalah";
  output: { nama: string; format: string; isi: string }[];
  sambungan_dipilih: string[];
  ringkasan: string;
  pemeriksaan: string;
  kendala: string;
  asumsi: string[];
}

async function kerjakan(p: Pekerjaan, t: Tugas, kendali: AbortController) {
  const graph = p.mesin!.graph, node = graph.node.find((n) => n.id === t.ke)!, agen = node.agen!;
  const langkah = ++p.langkah;
  const nama = `${String(langkah).padStart(2, "0")}-${t.ke}`, dir = join(dirPekerjaan(p.id), nama);
  const waktu = new Date().toISOString();
  const lapor = (x: Partial<PekerjaanTampil["laporan"][number]>) => p.laporan.push({
    node: t.ke, agen, waktu, langkah, status: "selesai", ringkasan: "", hasil: {}, sambungan_dipilih: [], ...x,
  });
  try {
    mkdirSync(dir, { recursive: true });
    simpan(p);
    const def = daftarAgen(simpanan.agenJadi())[agen];
    if (!def) throw new Tolak("Definisi agen ini sudah tidak ada.");
    const bahan = Object.entries(t.bawaan).map(([barang, isi]) => {
      const tujuan = `bahan/${jadiId(barang)}`;
      mkdirSync(join(dir, tujuan), { recursive: true });
      return [barang, isi.map((f) => { const ke = `${tujuan}/${basename(f)}`; copyFileSync(join(dirPekerjaan(p.id), f), join(dir, ke)); return ke; })];
    });
    const output = def.output!.map((o) => o.nama), pilihan = Object.keys(t.pilihan);
    const skema = S.objek({
      status: S.pilih("selesai", "menunggu_pengguna", "bermasalah"),
      output: S.daftar(S.objek({ nama: S.pilih(...output), format: S.pilih("md", "csv", "txt", "json", "yaml", "html"), isi: S.teks })),
      sambungan_dipilih: S.daftar(pilihan.length ? S.pilih(...pilihan) : S.teks, pilihan.length ? {} : { maxItems: 0 }),
      ringkasan: S.teks, pemeriksaan: S.teks, kendala: S.teks, asumsi: S.daftar(S.teks),
    });
    const lama = output.filter((o) => t.bawaan[o]?.length);
    const serah = { pekerjaan: p.id, dari: t.dari, ke: t.ke, putaran: t.putaran, pesan: t.pesan, bawaan: Object.fromEntries(bahan) };
    const pesan = [
      `# Tugas ini`,
      `## Permintaan awal pengguna\n${p.permintaan || "(lihat berkas)"}`,
      `## Rencana yang disetujui\nHasil: ${p.rencana!.hasil}\nAsumsi: ${p.rencana!.asumsi.join("; ") || "tidak ada"}`,
      p.koreksi.length ? `## Koreksi pengguna\nIni keputusan pengguna setelah melihat hasil sebelumnya. Ikuti walaupun berbeda dari permintaan awal, bahan, atau pendapatmu, dan jangan mengembalikan pekerjaan karena koreksi ini dijalankan.\n${p.koreksi.map((x) => `- ${x.pesan}`).join("\n")}` : "",
      `## Serah terima\n${jsonBlok(serah)}\nNilai di bawaan adalah berkas di folder kerjamu. Baca semua yang kamu perlukan.${lama.length ? `\nIni hasil kerjamu sebelumnya, bukan hasil baru dari agen lain: ${lama.join(", ")}. Perbarui agar cocok dengan bahan yang sekarang.` : ""}${node.peran ? `\nPeran khusus di node ini: ${node.peran}` : ""}`,
      `## Sambungan keluar yang bersyarat\n${pilihan.length ? jsonBlok(Object.fromEntries(pilihan.map((i) => { const s = graph.sambungan.find((x) => x.id === i)!; return [i, { nama: s.nama, syarat: s.syarat, membawa: s.bawaan, kembali: s.putaran_maks !== undefined }]; }))) : "Tidak ada. Kosongkan sambungan_dipilih."}`,
      `## Catatan perbaikan yang cocok\n${jsonBlok(catatanCocok(graph.id, agen))}`,
      graph.larangan?.length ? `## Larangan graph ini\n${graph.larangan.map((l) => `- ${l}`).join("\n")}` : "",
      `## Cara menyerahkan hasil
- output: isi lengkap setiap hasil, bukan ringkasannya. Spreadsheet ditulis sebagai csv dengan baris judul. Tulis hanya output yang memang kamu hasilkan sekarang dan yang dibawa sambungan pilihanmu.
- sambungan_dipilih: id sambungan yang syaratnya terpenuhi.
- status menunggu_pengguna atau bermasalah hanya jika pekerjaan tidak bisa lanjut; tulis pertanyaan atau masalahnya di kendala.
- ringkasan: satu sampai tiga kalimat untuk pengguna, tanpa menyebut id.`,
    ].filter(Boolean).join("\n\n");
    writeFileSync(join(dir, "tugas.md"), pesan);

    let teguran = "";
    for (let coba = 0; ; coba++) {
      const h = await tanyaClaude<HasilAgen>({
        folder: dir, skema, batal: kendali.signal, web: def.alat?.some((a) => a.toLowerCase() === ALAT_WEB),
        sistem: `${aturan()}\n\n---\n\n${simpanan.bacaSkill(agen)}`, pesan: pesan + teguran,
      });
      if (kendali.signal.aborted) return;
      const hasil: Record<string, Barang> = {};
      for (const o of h.output) {
        const f = `${nama}/${jadiId(o.nama)}.${o.format}`;
        writeFileSync(join(dirPekerjaan(p.id), f), o.isi);
        hasil[o.nama] = [f];
      }
      const m = new Penjalan(p.mesin!), isi = { ringkasan: h.ringkasan, hasil, pemeriksaan: h.pemeriksaan, kendala: h.kendala, asumsi: h.asumsi };
      if (h.status !== "selesai") {
        m.tahan({ node: t.ke, status: h.status, sebab: "agen_bertanya", alasan: h.kendala || h.ringkasan });
        lapor({ ...isi, status: h.status });
        break;
      }
      try {
        const lewat = m.selesai(t.ke, hasil, h.sambungan_dipilih);
        lapor({ ...isi, sambungan_dipilih: lewat });
        for (const i of lewat) serahkan(p, i);
        break;
      } catch (e) {
        if (coba >= 1) throw e;
        teguran = `\n\n## Hasil yang baru kamu kirim ditolak\n${(e as Error).message}\nKirim ulang seluruh hasil.`;
      }
    }
  } catch (e) {
    if (kendali.signal.aborted) return;
    new Penjalan(p.mesin!).tahan({ node: t.ke, status: "bermasalah", sebab: "gagal", alasan: (e as Error).message });
    lapor({ status: "bermasalah", ringkasan: "Tugas ini tidak selesai.", kendala: (e as Error).message });
  }
  jalan.get(p.id)?.delete(t.no);
  simpan(p);
  lanjutkan(p);
}

function serahkan(p: Pekerjaan, sambungan: string) {
  const s = p.mesin!.graph.sambungan.find((x) => x.id === sambungan)!;
  const dari = agenDari(p, s.dari), ke = agenDari(p, s.ke) || TOWER;
  if (dari && dari !== ke) siarkan({ jenis: "serah", dari, ke, nama: s.nama, kembali: s.putaran_maks !== undefined });
}

// Keputusan pengguna di tengah pekerjaan

export function putuskan(id: string, node: string, x: { sambungan?: string; tambahPutaran?: boolean; keterangan?: string }) {
  const p = ambil(id);
  if (p.tahap !== "berjalan" || !p.mesin) throw new Tolak("Pekerjaan ini tidak sedang berjalan.");
  const m = new Penjalan(p.mesin);
  try {
    if (x.sambungan) { for (const i of m.pilihkan(node, x.sambungan, x.tambahPutaran)) serahkan(p, i); }
    else m.ulangi(node, x.keterangan?.trim() ?? "");
  } catch (e) { throw new Tolak((e as Error).message); }
  simpan(p);
  lanjutkan(p);
}

export function koreksi(id: string, node: string, pesan: string) {
  const p = ambil(id);
  if (p.tahap !== "selesai" || !p.mesin) throw new Tolak("Koreksi bisa dikirim setelah pekerjaan selesai.");
  if (!pesan.trim()) throw new Tolak("Tulis apa yang perlu diperbaiki.");
  try { new Penjalan(p.mesin).koreksi(node, pesan.trim()); } catch (e) { throw new Tolak((e as Error).message); }
  p.koreksi.push({ agen: agenDari(p, node), pesan: pesan.trim() });
  p.tahap = "berjalan";
  simpan(p);
  siarkan({ jenis: "serah", dari: TOWER, ke: agenDari(p, node), nama: "koreksi", kembali: true });
  lanjutkan(p);
}

export function teruskan(id: string) {
  const p = ambil(id);
  if (p.tahap !== "terhenti") throw new Tolak("Pekerjaan ini tidak sedang terhenti.");
  p.tahap = "berjalan";
  simpan(p);
  lanjutkan(p);
}

export function batalkan(id: string) {
  const p = ambil(id);
  if (["selesai", "dibatalkan"].includes(p.tahap)) return;
  for (const k of jalan.get(id)?.values() ?? []) k.abort();
  jalan.delete(id);
  p.tahap = "dibatalkan";
  simpan(p);
}

export function hapus(id: string) {
  const p = ambil(id);
  if (["berjalan", "merencanakan"].includes(p.tahap)) throw new Tolak("Hentikan pekerjaan ini sebelum menghapusnya.");
  semua.delete(id);
  rmSync(dirPekerjaan(id), { recursive: true, force: true });
  berubah();
}

export function berkas(id: string, jalurBerkas: string): string {
  const p = ambil(id);
  const boleh = new Set([...p.berkas.map((b) => `masuk/${b}`), "masuk/permintaan.md", ...p.laporan.flatMap((l) => Object.values(l.hasil).flat())]);
  const f = join(dirPekerjaan(id), jalurBerkas);
  if (!boleh.has(jalurBerkas) || !existsSync(f)) throw new Tolak("Berkas itu tidak ditemukan.");
  return f;
}

// Pelajaran dari pengembalian dan koreksi

async function catatPelajaran(p: Pekerjaan) {
  const kembali = p.laporan.filter((l) => l.sambungan_dipilih.some((i) => p.mesin!.graph.sambungan.find((s) => s.id === i)?.putaran_maks !== undefined));
  if (!kembali.length && !p.koreksi.length) return;
  const ada = simpanan.catatan(), agen = [...new Set(p.laporan.map((l) => l.agen))];
  try {
    const h = await tanyaClaude<{ catatan: (Omit<Catatan, "id" | "tanggal" | "graph" | "status"> & { id: string })[] }>({
      folder: dirPekerjaan(p.id),
      skema: S.objek({ catatan: S.daftar(S.objek({
        id: S.teks, agen: S.pilih(...agen), jenis_pekerjaan: S.teks, masalah: S.teks, penyebab: S.teks, perbaikan: S.teks, sumber: S.pilih("koreksi_pengguna", "dikembalikan", "gagal"),
      })) }),
      sistem: `${aturan()}\n\n---\n\n${simpanan.bacaSkill(TOWER)}`,
      pesan: `Pekerjaan ini selesai. Tulis catatan perbaikan menurut bagian 7 aturan dasar, hanya untuk sebab yang bisa terulang di pekerjaan serupa. Kosongkan jika tidak ada. Tulis paling banyak 3 catatan. Untuk memperbarui catatan yang sudah ada, isi id-nya; untuk catatan baru, kosongkan id. Jangan menyalin isi berkas yang sensitif.

## Permintaan
${p.permintaan}
## Koreksi pengguna
${jsonBlok(p.koreksi)}
## Pengembalian (temuannya ada di berkas hasil yang disebut)
${jsonBlok(kembali.map(({ agen, ringkasan, kendala, hasil }) => ({ agen, ringkasan, kendala, hasil })))}
## Catatan yang sudah ada
${jsonBlok(ada)}`,
    });
    const kini = simpanan.catatan();
    let nomor = Math.max(0, ...kini.map((c) => Number(c.id.match(/\d+$/)?.[0] ?? 0)));
    for (const c of h.catatan) {
      const lama = kini.find((x) => x.id === c.id);
      const isi = { ...c, tanggal: new Date().toLocaleDateString("sv"), graph: p.mesin!.graph.id === "arahan-langsung" ? "semua" : p.mesin!.graph.id, status: "aktif" as const };
      if (lama) Object.assign(lama, isi); else kini.push({ ...isi, id: `perbaikan-${String(++nomor).padStart(3, "0")}` });
    }
    simpanan.simpanCatatan(kini);
    berubah();
  } catch (e) {
    // Hasil pekerjaan sudah aman; hanya pelajarannya yang tidak tercatat.
    if (semua.has(p.id)) { p.galat = `Catatan perbaikan tidak tersimpan: ${(e as Error).message}`; simpan(p); }
  }
}
