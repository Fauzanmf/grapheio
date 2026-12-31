// Pemeriksaan graph sebelum disimpan. Aturannya ada di kantor/definisi/GRAPH.md.
// Dipakai server saat menyimpan dan editor saat pengguna menggambar.
import type { Agen, Graph, NodeGraph, Salah, Sambungan } from "./tipe.ts";

type AgenRingkas = Pick<Agen, "status"> & Partial<Agen>;

export const OUTPUT_TOWER = "keputusan validasi";
const BAWAAN: Record<string, AgenRingkas> = {
  "control-tower": {
    nama: "Archon",
    status: "aktif",
    output: [{ nama: OUTPUT_TOWER, bentuk: "yaml", selesai_jika: ["Keputusan dan alasannya tertulis."] }],
  },
};

export function daftarAgen(agen: Agen[]): Record<string, AgenRingkas> {
  return { ...BAWAAN, ...Object.fromEntries(agen.map((a) => [a.id, a])) };
}

function capai(awal: string[], samb: Sambungan[], a: "dari" | "ke", b: "dari" | "ke") {
  const lihat = new Set(awal), antre = [...awal];
  while (antre.length) {
    const x = antre.pop()!;
    for (const s of samb) if (s[a] === x && !lihat.has(s[b])) { lihat.add(s[b]); antre.push(s[b]); }
  }
  return lihat;
}

/** Apa yang dimiliki tiap node: output agennya sendiri, dan apa yang dibawa sambungan masuk. */
export function barangNode(g: Graph, agen: Agen[]) {
  const daftar = daftarAgen(agen);
  const punya: Record<string, Set<string>> = {}, terima: Record<string, Set<string>> = {};
  for (const n of g.node) {
    punya[n.id] = new Set(n.jenis === "masuk" ? g.input : (daftar[n.agen ?? ""]?.output ?? []).map((o) => o.nama));
    terima[n.id] = new Set();
  }
  for (let berubah = true; berubah;) {
    berubah = false;
    for (const s of g.sambungan) {
      if (!punya[s.dari] || !terima[s.ke]) continue;
      for (const b of s.bawaan) {
        const jadi = s.sebagai?.[b] ?? b;
        if ((punya[s.dari].has(b) || terima[s.dari].has(b)) && !terima[s.ke].has(jadi)) {
          terima[s.ke].add(jadi);
          berubah = true;
        }
      }
    }
  }
  return { punya, terima };
}

/** Sambungan yang mengarah ke node yang sudah dilewati, dibaca dari bentuk graph (kedalaman dari `masuk`). */
export function sambunganKembali(g: Graph): Set<string> {
  const kembali = new Set<string>(), status: Record<string, 1 | 2> = {};
  const jalan = (x: string) => {
    status[x] = 1;
    // Sambungan yang sudah ditandai kembali dibaca terakhir, supaya tandanya tidak berpindah-pindah.
    const keluar = g.sambungan.filter((s) => s.dari === x).sort((a, b) => Number(!!a.putaran_maks) - Number(!!b.putaran_maks));
    for (const s of keluar) {
      if (status[s.ke] === 1) kembali.add(s.id);
      else if (!status[s.ke]) jalan(s.ke);
    }
    status[x] = 2;
  };
  for (const n of [...g.node].sort((a, b) => Number(b.jenis === "masuk") - Number(a.jenis === "masuk"))) if (!status[n.id]) jalan(n.id);
  return kembali;
}

export function periksa(g: Graph, agen: Agen[], opsi: { arahanLangsung?: boolean } = {}): Salah[] {
  const daftar = daftarAgen(agen);
  const salah: Salah[] = [];
  const node: Record<string, NodeGraph> = Object.fromEntries(g.node.map((n) => [n.id, n]));
  const samb = g.sambungan;
  const nama = (id: string) => {
    const n = node[id];
    return n?.jenis === "agen" ? (daftar[n.agen!]?.nama ?? n.agen!) : n?.jenis === "masuk" ? "Input" : n?.jenis === "keluar" ? "Output" : id;
  };

  if (new Set(g.node.map((n) => n.id)).size !== g.node.length) salah.push({ pesan: "Ada id node yang sama." });
  if (new Set(samb.map((s) => s.id)).size !== samb.length) salah.push({ pesan: "Ada id sambungan yang sama." });
  const putus = samb.filter((s) => !node[s.dari] || !node[s.ke]);
  if (putus.length) return [...salah, ...putus.map((s) => ({ pesan: `Sambungan "${s.nama || s.id}" menunjuk node yang tidak ada.`, sambungan: s.id }))];

  const masuk = g.node.filter((n) => n.jenis === "masuk"), keluar = g.node.filter((n) => n.jenis === "keluar");
  if (masuk.length !== 1 || !keluar.length) return [...salah, { pesan: "Harus ada tepat satu node Input dan minimal satu node Output." }];
  if (!g.input.length) salah.push({ pesan: "Input kantor belum diberi nama.", node: masuk[0].id });
  if (!g.tujuan.trim()) salah.push({ pesan: "Tujuan graph belum diisi." });

  for (const s of samb) {
    const sebut = `Sambungan ${nama(s.dari)} ke ${nama(s.ke)}`;
    if (!s.nama.trim()) salah.push({ pesan: `${sebut}: nama belum diisi.`, sambungan: s.id });
    if (!s.pesan.trim()) salah.push({ pesan: `${sebut}: pesan untuk penerima belum diisi.`, sambungan: s.id });
    if (!s.bawaan.length) salah.push({ pesan: `${sebut}: belum ada yang dibawa.`, sambungan: s.id });
  }

  const maju = capai(masuk.map((n) => n.id), samb, "dari", "ke"), mundur = capai(keluar.map((n) => n.id), samb, "ke", "dari");
  for (const n of g.node) if (!maju.has(n.id)) salah.push({ pesan: `${nama(n.id)} tidak dapat dicapai dari Input.`, node: n.id });
  for (const n of g.node) if (!mundur.has(n.id)) salah.push({ pesan: `${nama(n.id)} tidak punya jalan ke Output.`, node: n.id });

  for (const n of g.node) {
    if (!n.agen) continue;
    const a = daftar[n.agen];
    if (!a || !["belum_terhubung", "aktif"].includes(a.status)) {
      salah.push({ pesan: a?.status === "nonaktif" ? `${nama(n.id)} sedang dinonaktifkan.` : `Definisi ${nama(n.id)} belum disetujui.`, node: n.id });
    }
    const terhubung = samb.some((s) => (s.dari === n.id || s.ke === n.id) && node[s.dari].agen && node[s.ke].agen && node[s.dari].agen !== node[s.ke].agen);
    if (!terhubung && !opsi.arahanLangsung) salah.push({ pesan: `${nama(n.id)} belum terhubung dengan agen lain.`, node: n.id });
  }

  // Tanpa sambungan kembali, graph tidak boleh berputar.
  let sisa = new Set(g.node.map((n) => n.id));
  const tepi = samb.filter((s) => s.putaran_maks === undefined);
  for (;;) {
    const bebas = [...sisa].filter((i) => !tepi.some((s) => s.ke === i && sisa.has(s.dari)));
    if (!bebas.length) break;
    sisa = new Set([...sisa].filter((i) => !bebas.includes(i)));
  }
  if (sisa.size) salah.push({ pesan: `Putaran tanpa batas melibatkan: ${[...sisa].map(nama).join(", ")}. Isi batas putaran di salah satu sambungannya.`, node: [...sisa][0] });

  const { punya, terima } = barangNode(g, agen);
  for (const s of samb) for (const b of s.bawaan) {
    if (!punya[s.dari].has(b) && !terima[s.dari].has(b)) salah.push({ pesan: `Sambungan "${s.nama}": ${nama(s.dari)} tidak punya "${b}".`, sambungan: s.id });
  }
  for (const n of g.node) for (const x of daftar[n.agen ?? ""]?.input ?? []) {
    if (x.wajib && !terima[n.id].has(x.nama)) salah.push({ pesan: `${nama(n.id)} butuh "${x.nama}", tetapi tidak ada sambungan yang membawanya.`, node: n.id });
  }
  return salah;
}

/** Agen yang terhubung dengan agen lain di graph ini. */
export function agenTerhubung(g: Graph): Set<string> {
  const node = Object.fromEntries(g.node.map((n) => [n.id, n])), hasil = new Set<string>();
  for (const s of g.sambungan) {
    const a = node[s.dari]?.agen, b = node[s.ke]?.agen;
    if (a && b && a !== b) { hasil.add(a); hasil.add(b); }
  }
  return hasil;
}
