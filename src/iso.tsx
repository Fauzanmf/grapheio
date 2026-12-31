// Alat gambar isometrik 2D. Sumbu x turun ke kanan, sumbu y turun ke kiri, z ke atas.
// Semua bentuk menjadi poligon SVG datar; tidak ada kamera, jadi sudut pandangnya selalu sama.
import type { ReactNode } from "react";

export const A = 26, B = 30;
export type Titik = [x: number, y: number, z?: number];
export const P = (x: number, y: number, z = 0): [number, number] => [(x - y) * A, ((x + y) * A) / 2 - z * B];
export const poli = (...t: Titik[]) => t.map((p) => P(...p).map((n) => n.toFixed(1)).join()).join(" ");
export const garis = (...t: [Titik, Titik][]) => t.map(([a, b]) => `M${P(...a).map((n) => n.toFixed(1)).join()}L${P(...b).map((n) => n.toFixed(1)).join()}`).join("");

const urai = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export function campur(a: string, b: string, t: number) {
  const p = urai(a), q = urai(b);
  return `#${p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}
/** Mencampur dua warna. Warna dasar berupa variabel CSS, jadi campurannya dihitung browser dan langsung ikut berubah. */
const baur = (a: string, b: string, t: number) => a.startsWith("#") ? campur(a, b, t) : `color-mix(in srgb, ${a}, ${b} ${t * 100}%)`;
/** Cahaya datang dari kiri atas: atas paling terang, sisi kanan paling teduh. */
export const teduh = (w: string) => ({ atas: baur(w, "#ffffff", 0.14), kiri: baur(w, "#5c69b8", 0.08), kanan: baur(w, "#39438f", 0.23) });

export const WARNA = {
  putih: "#fbfbfe", dasar: "var(--dasar)", dasarTua: "var(--dasar-tua)", navy: "#1a2145", oranye: "#f5ab2e", toska: "#1fa58c",
};

export const WARNA_AWAL = "#2e63ea";
const terang = (h: string) => urai(h).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
/** Menggelapkan warna sampai terbaca di atas `latar` (kontras 4,5 banding 1). */
function terbaca(w: string, latar: string) {
  let h = w;
  for (let t = 0.04; (terang(latar) + 0.05) / (terang(h) + 0.05) < 4.6 && t <= 1; t += 0.04) h = campur(w, "#000000", t);
  return h;
}
/** Menurunkan seluruh warna tema dari satu warna dasar. */
export function pakaiWarna(w: string) {
  const muda = campur(w, "#ffffff", 0.9), utama = terbaca(w, "#ffffff");
  for (const [k, v] of Object.entries({ dasar: w, "dasar-tua": campur(w, "#000000", 0.24), utama, "utama-tua": terbaca(campur(utama, "#000000", 0.18), muda), "utama-muda": muda }))
    document.documentElement.style.setProperty(`--${k}`, v);
}

export interface Ukuran { x: number; y: number; z: number; l: number; d: number; t: number }

/** Balok dengan sudut x, y, z terkecil. `l` sepanjang x, `d` sepanjang y, `t` tingginya. */
export function Balok({ x, y, z, l, d, t, w, tumpul = 1.4 }: Ukuran & { w: string; tumpul?: number }) {
  const s = teduh(w), X = x + l, Y = y + d, Z = z + t;
  const sisi = (f: string, p: string) => <polygon points={p} style={{ fill: f, stroke: f }} strokeWidth={tumpul} strokeLinejoin="round" />;
  return (
    <g>
      {sisi(s.kiri, poli([x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z]))}
      {sisi(s.kanan, poli([X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z]))}
      {sisi(s.atas, poli([x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]))}
    </g>
  );
}

/** Menempelkan gambar datar pada dinding yang menghadap kiri bawah (y tetap). Satuannya satuan dunia, sumbu tegaknya mengarah ke bawah. */
export function DindingKiri({ x, y, z, children }: { x: number; y: number; z: number; children: ReactNode }) {
  const [e, f] = P(x, y, z);
  return <g transform={`matrix(${A},${A / 2},0,${B},${e},${f})`}>{children}</g>;
}

/** Mengurutkan balok dari yang paling belakang, dengan mencari bidang yang memisahkan setiap pasangan. */
export function urutkan<T extends Ukuran>(daftar: T[]): T[] {
  const e = 1e-6;
  const terpisah = (a: T, b: T) => a.x + a.l <= b.x + e || a.y + a.d <= b.y + e || a.z + a.t <= b.z + e;
  const diBelakang = (a: T, b: T) => terpisah(a, b) && !terpisah(b, a);
  const tengah = (a: T) => a.x + a.l / 2 + a.y + a.d / 2 + a.z;
  const sisa = [...daftar].sort((a, b) => tengah(a) - tengah(b)), hasil: T[] = [];
  while (sisa.length) {
    const i = Math.max(0, sisa.findIndex((a) => !sisa.some((b) => b !== a && diBelakang(b, a))));
    hasil.push(...sisa.splice(i, 1));
  }
  return hasil;
}

/** Bayangan balok yang jatuh ke kanan bawah: selubung alas dan alas yang digeser sejauh tingginya. */
export function bayangan({ x, y, l, d, t }: Omit<Ukuran, "z">) {
  const gx = t * 0.5, gy = t * 0.22;
  return poli([x, y], [x + l, y], [x + l + gx, y + gy], [x + l + gx, y + d + gy], [x + gx, y + d + gy], [x, y + d]);
}
