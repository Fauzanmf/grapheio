// Mencari ukuran dan posisi terbesar untuk Denah, supaya lantainya tidak tertutup kartu di sekelilingnya.
export type Titik2 = [number, number];
export interface Persegi { kiri: number; atas: number; kanan: number; bawah: number }
export interface Pandang { s: number; x: number; y: number }

/** Apakah segi empat miring (urut keliling) bertumpuk dengan persegi. Uji sumbu pemisah. */
export function bertumpuk(q: Titik2[], r: Persegi): boolean {
  const sudut: Titik2[] = [[r.kiri, r.atas], [r.kanan, r.atas], [r.kanan, r.bawah], [r.kiri, r.bawah]];
  const sumbu: Titik2[] = [[1, 0], [0, 1], [q[0][1] - q[1][1], q[1][0] - q[0][0]], [q[1][1] - q[2][1], q[2][0] - q[1][0]]];
  return sumbu.every(([a, b]) => {
    const p = q.map((t) => t[0] * a + t[1] * b), k = sudut.map((t) => t[0] * a + t[1] * b);
    return Math.max(...p) > Math.min(...k) && Math.max(...k) > Math.min(...p);
  });
}

/**
 * `isi`: batas gambar pada skala 1. `lantai`: bidang yang tidak boleh tertutup `halangan`. `ruang`: bagian layar yang boleh dipakai.
 * Mulai dari skala `maks`, lalu mengecil sampai ada posisi yang bebas. Posisi yang paling dekat ke tengah didahulukan.
 */
export function muatkan(isi: Persegi, lantai: Titik2[][], ruang: Persegi, halangan: Persegi[], maks: number): Pandang {
  const l = isi.kanan - isi.kiri, t = isi.bawah - isi.atas, L = Math.max(1, ruang.kanan - ruang.kiri), H = Math.max(1, ruang.bawah - ruang.atas);
  const awal = Math.min(maks, L / l, H / t);
  const di = (s: number, u: number, v: number): Pandang => ({ s, x: ruang.kiri - isi.kiri * s + (L - l * s) * u, y: ruang.atas - isi.atas * s + (H - t * s) * v });
  const langkah = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82, 0.1, 0.9, 0, 1];
  const posisi = langkah.flatMap((u) => langkah.map((v): Titik2 => [u, v])).sort((a, b) => Math.hypot(a[0] - 0.5, a[1] - 0.5) - Math.hypot(b[0] - 0.5, b[1] - 0.5));
  for (let s = awal; s > awal * 0.4; s *= 0.96) for (const [u, v] of posisi) {
    const p = di(s, u, v);
    if (!lantai.some((q) => { const layar = q.map((k): Titik2 => [p.x + k[0] * s, p.y + k[1] * s]); return halangan.some((r) => bertumpuk(layar, r)); })) return p;
  }
  return di(awal * 0.4, 0.5, 0.5);
}
