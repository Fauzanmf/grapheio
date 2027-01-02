// Keanggotaan ruangan di Denah. Ruangan hanya tampilan: graph dan cara agen bekerja tidak terpengaruh.
import { TOWER, type Ruangan } from "./tipe.ts";

export const NAMA_RUANGAN_MAKS = 40;

/** Memindahkan agen ke satu ruangan, atau ke area terbuka bila `ke` kosong. Satu agen paling banyak di satu ruangan. */
export function pindahkan(daftar: Ruangan[], agen: string[], ke: string | null): Ruangan[] {
  return daftar.map((r) => {
    const sisa = r.agen.filter((a) => !agen.includes(a));
    return { ...r, agen: r.id === ke ? [...sisa, ...new Set(agen)] : sisa };
  });
}

/** Membuang agen yang sudah tidak ada, agen yang tercatat dua kali, dan Archon. */
export function rapikan(daftar: Ruangan[], ada: Iterable<string>): Ruangan[] {
  const sisa = new Set(ada);
  sisa.delete(TOWER);
  return daftar.map((r) => ({ ...r, agen: (r.agen ?? []).filter((a) => sisa.delete(a)) }));
}
