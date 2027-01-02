import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { TOWER, type AgenTampil, type Graph, type Keadaan, type NodeGraph, type PekerjaanTampil, type Peristiwa, type StatusKerja } from "../bersama/tipe.ts";

export class Terkunci extends Error {}

export async function panggil<T = unknown>(cara: "GET" | "POST" | "PUT" | "DELETE", jalur: string, isi?: unknown): Promise<T> {
  const mentah = isi instanceof Blob;
  let r: Response;
  try {
    r = await fetch(`/api/${jalur}`, {
      method: cara, body: isi === undefined ? undefined : mentah ? isi : JSON.stringify(isi),
      headers: isi === undefined || mentah ? {} : { "content-type": "application/json" },
    });
  } catch { throw new Error("Server kantor tidak menjawab. Pastikan jendela Terminal kantor masih terbuka."); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Terkunci(j.galat);
  if (!r.ok) throw new Error(j.galat ?? "Ada kesalahan di server kantor.");
  return j as T;
}

// Pesan singkat di bawah layar

let pesan: { teks: string; no: number } | null = null, nomor = 0;
const pendengarPesan = new Set<() => void>();
const setPesan = (p: typeof pesan) => { pesan = p; pendengarPesan.forEach((f) => f()); };
export function beriTahu(teks: string) {
  const no = ++nomor;
  setPesan({ teks, no });
  setTimeout(() => { if (pesan?.no === no) setPesan(null); }, 7000);
}
export const usePesan = () => useSyncExternalStore((f) => { pendengarPesan.add(f); return () => pendengarPesan.delete(f); }, () => pesan);

/** Menjalankan aksi sekali klik: tombol terkunci selama berjalan, dan kegagalannya diberitahukan. */
export function useAksi(): [boolean, (f: () => Promise<unknown>) => Promise<boolean>] {
  const [sibuk, setSibuk] = useState(false);
  return [sibuk, async (f) => {
    setSibuk(true);
    try { await f(); return true; }
    catch (e) { beriTahu((e as Error).message); return false; }
    finally { setSibuk(false); }
  }];
}

// Keadaan kantor

export function useKeadaan(saatSerah: (p: Extract<Peristiwa, { jenis: "serah" }>) => void) {
  const [k, setK] = useState<Keadaan | null>(null);
  const [putus, setPutus] = useState(false);
  const [terkunci, setTerkunci] = useState(false);
  const serah = useRef(saatSerah);
  serah.current = saatSerah;
  useEffect(() => {
    let ambil = false, lagi = false, hidup = true;
    const segarkan = async () => {
      if (ambil) { lagi = true; return; }
      ambil = true;
      do {
        lagi = false;
        try { const baru = await panggil<Keadaan>("GET", "keadaan"); if (hidup) { setK(baru); setPutus(false); } }
        catch (e) { if (hidup) { if (e instanceof Terkunci) setTerkunci(true); else setPutus(true); } }
      } while (lagi && hidup);
      ambil = false;
    };
    const s = new EventSource("/api/peristiwa");
    s.onopen = segarkan;
    // Sambungan yang ditolak tidak dicoba lagi oleh peramban. Periksa apakah kantornya terkunci.
    s.onerror = () => { setPutus(true); if (s.readyState === EventSource.CLOSED) void segarkan(); };
    s.onmessage = (e) => {
      const p = JSON.parse(e.data) as Peristiwa;
      if (p.jenis === "serah") serah.current(p); else void segarkan();
    };
    void segarkan();
    return () => { hidup = false; s.close(); };
  }, []);
  return { k, putus, terkunci };
}

export const NAMA_STATUS: Record<StatusKerja, string> = {
  menganggur: "Menganggur", bekerja: "Bekerja", menunggu_agen: "Menunggu agen lain", menunggu_pengguna: "Butuh kamu",
  merevisi: "Merevisi", bermasalah: "Bermasalah", selesai: "Selesai",
};
export const NAMA_TAHAP: Record<PekerjaanTampil["tahap"], string> = {
  merencanakan: "Menyusun rencana", menunggu_persetujuan: "Menunggu persetujuanmu", perlu_jawaban: "Butuh jawabanmu", berjalan: "Berjalan",
  terhenti: "Terhenti", selesai: "Selesai", dibatalkan: "Dihentikan", gagal: "Gagal direncanakan",
};
const URUTAN: StatusKerja[] = ["bermasalah", "menunggu_pengguna", "merevisi", "bekerja", "selesai", "menunggu_agen", "menganggur"];

export const butuhKamu = (p: PekerjaanTampil) =>
  ["menunggu_persetujuan", "perlu_jawaban", "gagal", "terhenti"].includes(p.tahap) || (p.tahap === "berjalan" && p.tertahan.length > 0);

/** Satu status per agen untuk karakternya: yang paling mendesak dari semua pekerjaan yang berjalan. */
export function statusAgen(k: Keadaan): Record<string, StatusKerja> {
  const hasil: Record<string, StatusKerja> = {};
  const pakai = (id: string, s: StatusKerja) => { if (!hasil[id] || URUTAN.indexOf(s) < URUTAN.indexOf(hasil[id])) hasil[id] = s; };
  for (const p of k.pekerjaan) {
    if (p.tahap === "merencanakan") pakai(TOWER, "bekerja");
    if (butuhKamu(p)) pakai(TOWER, "menunggu_pengguna");
    if (p.tahap !== "berjalan" || !p.rencana) continue;
    for (const n of p.rencana.graph.node) if (n.agen && p.status[n.id]) pakai(n.agen, p.status[n.id]);
  }
  for (const a of k.agen) if (a.usulan && ["perlu_jawaban", "menunggu_persetujuan"].includes(a.usulan.tahap)) pakai(a.id, "menunggu_pengguna");
  return hasil;
}

/** Node graph menurut alurnya, mulai dari Input. */
export function urutNode(g: Graph): NodeGraph[] {
  const antre = g.node.filter((n) => n.jenis === "masuk").map((n) => n.id), lihat = new Set(antre);
  for (const x of antre) for (const s of g.sambungan) if (s.dari === x && !lihat.has(s.ke)) { lihat.add(s.ke); antre.push(s.ke); }
  return antre.flatMap((x) => g.node.find((n) => n.id === x) ?? []);
}

export const namaAgen = (k: Keadaan, id?: string) => {
  if (id === TOWER) return "Archon";
  const a = k.agen.find((x) => x.id === id);
  return a?.agen?.nama ?? a?.usulan?.definisi.nama ?? id ?? "";
};
export const namaNode = (k: Keadaan, p: PekerjaanTampil, node: string) => {
  const n = p.rencana?.graph.node.find((x) => x.id === node);
  return n?.jenis === "masuk" ? "Input" : n?.jenis === "keluar" ? "Output" : namaAgen(k, n?.agen);
};
export const keteranganAgen = (a: AgenTampil): string => {
  if (a.usulan) return { draf: "Draf", diperiksa: "Sedang diperiksa", perlu_jawaban: "Butuh jawabanmu", menunggu_persetujuan: "Menunggu persetujuanmu" }[a.usulan.tahap];
  return a.agen?.status === "belum_terhubung" ? "Belum terhubung" : a.agen?.status === "nonaktif" ? "Nonaktif" : "";
};

// Halaman dari alamat (#/graph/id)

const pecah = () => location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
export function useJalur(): string[] {
  const [j, setJ] = useState(pecah);
  useEffect(() => {
    const f = () => setJ(pecah());
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  return j;
}
export const ke = (...x: string[]) => { location.hash = `/${x.map(encodeURIComponent).join("/")}`; };

export const baris = (t: string) => t.split("\n").map((x) => x.trim()).filter(Boolean);
export const jam = (iso: string) => new Date(iso).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
