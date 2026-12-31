// Penjalan graph. Menentukan node berikutnya; tidak memanggil model apa pun.
// Mengikuti mesin fase pertama (graph.py), dengan tiga tambahan: keadaannya bisa disimpan ke berkas,
// yang tertahan hanya node yang bermasalah, dan pengguna bisa melanjutkan atau mengoreksi.
import type { Barang, Graph, NodeGraph, Sambungan, StatusKerja, Tertahan } from "./tipe.ts";

export interface Tugas {
  no: number;
  ke: string;
  sambungan: string[];
  dari: string[];
  putaran: number;
  pesan: string[];
  bawaan: Record<string, Barang>;
  pilihan: Record<string, string>;
}

type Tepi = "menunggu" | "tiba" | "tidak_aktif" | "dipakai";

export interface IsiKeadaan {
  graph: Graph;
  tepi: Record<string, Tepi>;
  putaran: Record<string, number>;
  tambahan: Record<string, number>;
  punya: Record<string, Record<string, Barang>>;
  status: Record<string, StatusKerja>;
  pernah: string[];
  antre: Tugas[];
  tertahan: Tertahan[];
  terpilih: Record<string, string[]>;
  hasil: Record<string, Barang> | null;
  nomor: number;
}

export class Penjalan {
  k: IsiKeadaan;
  node: Record<string, NodeGraph>;
  samb: Record<string, Sambungan>;

  constructor(k: IsiKeadaan) {
    this.k = k;
    this.node = Object.fromEntries(k.graph.node.map((n) => [n.id, n]));
    this.samb = Object.fromEntries(k.graph.sambungan.map((s) => [s.id, s]));
  }

  static mulai(graph: Graph, input: Record<string, Barang>): Penjalan {
    const maju = graph.sambungan.filter((s) => s.putaran_maks === undefined);
    const p = new Penjalan({
      graph,
      tepi: Object.fromEntries(maju.map((s) => [s.id, "menunggu"])),
      putaran: Object.fromEntries(graph.sambungan.filter((s) => s.putaran_maks !== undefined).map((s) => [s.id, 0])),
      tambahan: {},
      punya: Object.fromEntries(graph.node.map((n) => [n.id, {}])),
      status: Object.fromEntries(graph.node.filter((n) => n.jenis === "agen").map((n) => [n.id, "menunggu_agen"])),
      pernah: [], antre: [], tertahan: [], terpilih: {}, hasil: null, nomor: 0,
    });
    const awal = graph.node.find((n) => n.jenis === "masuk")!.id;
    p.k.punya[awal] = { ...input };
    p.kirim(awal, maju.filter((s) => s.dari === awal).map((s) => s.id));
    return p;
  }

  private maju(i: string) { return this.samb[i].putaran_maks === undefined; }
  private keluar(node: string) { return Object.keys(this.samb).filter((i) => this.samb[i].dari === node); }

  private sesudah(node: string) {
    const lihat = new Set([node]), antre = [node];
    while (antre.length) {
      const x = antre.pop()!;
      for (const s of Object.values(this.samb)) {
        if (this.maju(s.id) && s.dari === x && !lihat.has(s.ke)) { lihat.add(s.ke); antre.push(s.ke); }
      }
    }
    return lihat;
  }

  tugas(): Tugas[] { return [...this.k.antre]; }

  /** `sambungan`: id sambungan bersyarat yang syaratnya terpenuhi. Mengembalikan sambungan yang dijalankan. */
  selesai(node: string, output: Record<string, Barang>, sambungan: string[] = []): string[] {
    const t = this.k.antre.find((x) => x.ke === node);
    if (!t) throw new Error(`${node} tidak sedang bekerja`);
    const syarat = new Set(this.keluar(node).filter((i) => this.samb[i].syarat));
    const asing = sambungan.filter((i) => !syarat.has(i));
    if (asing.length) throw new Error(`Bukan sambungan bersyarat milik ${node}: ${asing.join(", ")}`);
    const pilih = this.keluar(node).filter((i) => !syarat.has(i) || sambungan.includes(i));
    const ada = { ...this.k.punya[node], ...output };
    const kurang = pilih.flatMap((i) => this.samb[i].bawaan).filter((b) => !ada[b]);
    if (kurang.length) throw new Error(`${node} belum menghasilkan: ${[...new Set(kurang)].join(", ")}`);
    this.k.antre = this.k.antre.filter((x) => x !== t);
    this.k.punya[node] = ada;
    if (!this.k.pernah.includes(node)) this.k.pernah.push(node);
    this.k.status[node] = "selesai";
    if (!pilih.length) {
      this.tahan({ node, status: "bermasalah", sebab: "tanpa_syarat", alasan: "Tidak ada syarat sambungan yang terpenuhi." });
      return [];
    }
    return this.kirim(node, pilih);
  }

  /** Agen bertanya atau gagal: tugasnya tetap di antrean dan bisa diulang. */
  tahan(t: Tertahan) {
    this.k.status[t.node] = t.status;
    this.k.tertahan = [...this.k.tertahan.filter((x) => x.node !== t.node), t];
  }

  /** Mengulang tugas node yang bertanya atau gagal, dengan keterangan tambahan dari pengguna. */
  ulangi(node: string, keterangan: string) {
    const t = this.k.antre.find((x) => x.ke === node);
    if (!t) throw new Error(`${node} tidak punya tugas yang bisa diulang`);
    if (keterangan) t.pesan = [...t.pesan, `Jawaban pengguna: ${keterangan}`];
    t.no = ++this.k.nomor;
    this.lepas(node);
    this.k.status[node] = this.k.pernah.includes(node) ? "merevisi" : "bekerja";
  }

  /** Pengguna memutuskan sendiri sambungan yang dipakai node yang tertahan. */
  pilihkan(node: string, sambungan: string, tambahPutaran = false): string[] {
    if (!this.k.tertahan.some((x) => x.node === node)) throw new Error(`${node} tidak sedang tertahan`);
    if (this.samb[sambungan]?.dari !== node) throw new Error("Sambungan itu bukan milik node ini");
    const kurang = this.samb[sambungan].bawaan.filter((b) => !this.k.punya[node][b]);
    if (kurang.length) throw new Error(`Belum ada ${kurang.join(", ")} untuk dibawa`);
    this.lepas(node);
    if (tambahPutaran) this.k.tambahan[sambungan] = (this.k.tambahan[sambungan] ?? 0) + 1;
    this.k.status[node] = "selesai";
    return this.kirim(node, [sambungan]);
  }

  /** Koreksi pengguna: node mengerjakan ulang, lalu node sesudahnya berjalan lagi. */
  koreksi(node: string, pesan: string) {
    if (this.node[node]?.jenis !== "agen" || !this.k.pernah.includes(node)) throw new Error("Agen itu belum mengerjakan apa pun di pekerjaan ini");
    this.k.hasil = null;
    for (const i of Object.keys(this.k.putaran)) this.k.putaran[i] = 0;
    this.k.tambahan = {};
    this.ulangDari(node);
    this.mulaiNode(node, [], [`Koreksi pengguna: ${pesan}`]);
  }

  private lepas(node: string) { this.k.tertahan = this.k.tertahan.filter((x) => x.node !== node); }

  private ulangDari(tujuan: string) {
    const ulang = this.sesudah(tujuan);
    for (const s of Object.values(this.samb)) if (this.maju(s.id) && ulang.has(s.dari)) this.k.tepi[s.id] = "menunggu";
    this.k.antre = this.k.antre.filter((t) => !ulang.has(t.ke));
    this.k.tertahan = this.k.tertahan.filter((t) => !ulang.has(t.node));
    for (const n of ulang) if (this.k.status[n]) this.k.status[n] = "menunggu_agen";
  }

  private kirim(node: string, pilih: string[]): string[] {
    const kembali = pilih.filter((i) => !this.maju(i));
    const habis = kembali.find((i) => this.k.putaran[i] >= this.samb[i].putaran_maks! + (this.k.tambahan[i] ?? 0));
    if (habis) {
      this.tahan({ node, status: "menunggu_pengguna", sebab: "putaran_habis", sambungan: habis, alasan: `Batas putaran "${this.samb[habis].nama}" sudah habis.` });
      return [];
    }
    for (const i of this.keluar(node)) {
      if (!this.maju(i)) continue;
      if (pilih.includes(i)) { this.k.tepi[i] = "tiba"; this.bawa(i); }
      else if (!kembali.length) this.k.tepi[i] = "tidak_aktif";
    }
    for (const i of kembali) {
      const tujuan = this.samb[i].ke;
      this.k.putaran[i]++;
      this.bawa(i);
      this.ulangDari(tujuan);
      this.mulaiNode(tujuan, [i]);
    }
    this.siapkan();
    return kembali.length ? kembali : pilih;
  }

  private bawa(i: string) {
    const s = this.samb[i];
    for (const b of s.bawaan) this.k.punya[s.ke][s.sebagai?.[b] ?? b] = this.k.punya[s.dari][b];
  }

  private siapkan() {
    const maju = Object.values(this.samb).filter((s) => this.maju(s.id));
    for (let berubah = true; berubah;) {
      berubah = false;
      for (const n of this.k.graph.node) {
        const masuk = maju.filter((s) => s.ke === n.id);
        if (!masuk.length || this.k.antre.some((t) => t.ke === n.id)) continue;
        const nilai = masuk.map((s) => this.k.tepi[s.id]);
        if (nilai.every((v) => v === "tidak_aktif")) {
          if (n.jenis === "agen" && !this.k.pernah.includes(n.id)) this.k.status[n.id] = "menganggur";
          for (const i of this.keluar(n.id)) {
            if (this.maju(i) && this.k.tepi[i] === "menunggu") { this.k.tepi[i] = "tidak_aktif"; berubah = true; }
          }
          continue;
        }
        const tiba = masuk.filter((s) => this.k.tepi[s.id] === "tiba").map((s) => s.id);
        const lengkap = !nilai.includes("menunggu") || n.mulai_saat === "salah_satu";
        if (n.jenis === "agen" && tiba.length && lengkap) {
          this.mulaiNode(n.id, tiba);
          for (const i of tiba) this.k.tepi[i] = "dipakai";
        }
      }
    }
    const akhir = new Set(this.k.graph.node.filter((n) => n.jenis === "keluar").map((n) => n.id));
    const tepiAkhir = maju.filter((s) => akhir.has(s.ke)).map((s) => this.k.tepi[s.id]);
    if (!tepiAkhir.includes("menunggu") && tepiAkhir.includes("tiba") && !this.k.antre.length && !this.k.tertahan.length) {
      this.k.hasil = Object.assign({}, ...[...akhir].map((n) => this.k.punya[n]));
    }
  }

  private mulaiNode(node: string, lewat: string[], pesan = lewat.map((i) => this.samb[i].pesan)) {
    this.k.status[node] = this.k.pernah.includes(node) ? "merevisi" : "bekerja";
    this.k.antre.push({
      no: ++this.k.nomor, ke: node, sambungan: lewat, dari: lewat.map((i) => this.samb[i].dari),
      putaran: Math.max(0, ...lewat.map((i) => this.k.putaran[i] ?? 0)),
      pesan, bawaan: { ...this.k.punya[node] },
      pilihan: Object.fromEntries(this.keluar(node).filter((i) => this.samb[i].syarat).map((i) => [i, this.samb[i].syarat!])),
    });
  }
}
