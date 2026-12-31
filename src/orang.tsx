// Karakter kotak berkepala besar, digambar isometrik. Topi, rambut, dan bajunya membedakan agen;
// pose dan wajahnya menunjukkan status. Geraknya animasi CSS, jadi tidak ada yang dihitung saat diam.
import { memo } from "react";
import type { StatusKerja } from "../bersama/tipe.ts";
import { A, B, Balok, K as TURUN, P, urutkan, WARNA, type Ukuran } from "./iso.tsx";

/** Arah hadap: ke kiri bawah, kanan bawah, kanan atas, kiri atas. */
export type Arah = "y" | "x" | "-y" | "-x";

type Kotak = [u: number, v: number, z: number, lu: number, lv: number, t: number, w: string];
interface Bagian extends Ukuran { isi: { u: Ukuran; w: string }[]; kelas?: string; sendi?: [number, number]; muka?: boolean }

interface Gaya { kulit: string; baju: string; celana: string; atas: Kotak[] }
const N = WARNA.navy, C = "#7a4a2f", H = "var(--rambut)", GARIS_WAJAH = "#1a2145", PT = WARNA.putih, BR = WARNA.dasar, O = WARNA.oranye, TS = WARNA.toska, J2 = "#d9692a";
const rambut = (w: string): Kotak[] => [[-0.45, -0.4, 1.9, 0.9, 0.8, 0.16, w], [-0.45, -0.5, 1.4, 0.9, 0.1, 0.66, w], [-0.43, 0.39, 1.74, 0.5, 0.06, 0.2, w]];
const GAYA: Gaya[] = [
  { kulit: "#f6cfab", baju: BR, celana: N, atas: rambut(C) },
  { kulit: "#e3a97f", baju: PT, celana: BR, atas: [[-0.45, -0.42, 1.9, 0.9, 0.82, 0.2, BR], [-0.36, 0.4, 1.88, 0.72, 0.34, 0.06, WARNA.dasarTua], [-0.44, -0.48, 1.55, 0.88, 0.08, 0.35, H]] },
  { kulit: "#f3c39a", baju: TS, celana: N, atas: [...rambut(H), [-0.18, -0.24, 2.06, 0.36, 0.36, 0.26, H]] },
  { kulit: "#c98a5e", baju: O, celana: N, atas: [[-0.45, -0.4, 1.9, 0.9, 0.8, 0.1, PT], [-0.43, -0.38, 2, 0.86, 0.76, 0.18, O], [-0.1, -0.1, 2.18, 0.2, 0.2, 0.16, PT]] },
  { kulit: "#f6cfab", baju: PT, celana: N, atas: [[-0.45, -0.4, 1.9, 0.9, 0.8, 0.1, J2], ...[-0.4, -0.12, 0.16].flatMap((u, i): Kotak[] => [[u, -0.32, 2, 0.24, 0.24, i === 1 ? 0.26 : 0.18, J2], [u, 0.06, 2, 0.24, 0.24, i === 1 ? 0.18 : 0.12, J2]])] },
  { kulit: "#e3a97f", baju: BR, celana: "#4c5aa8", atas: [[-0.43, -0.38, 1.9, 0.86, 0.76, 0.1, H], [-0.52, -0.08, 2, 1.04, 0.16, 0.08, PT], [-0.56, -0.17, 1.42, 0.12, 0.34, 0.4, BR], [0.44, -0.17, 1.42, 0.12, 0.34, 0.4, BR]] },
  { kulit: "#f3c39a", baju: O, celana: BR, atas: [[-0.46, -0.38, 1.9, 0.92, 0.8, 0.17, H], [-0.46, -0.52, 1.02, 0.92, 0.13, 1.05, H], [-0.53, -0.38, 1.12, 0.1, 0.46, 0.78, H], [0.43, -0.38, 1.12, 0.1, 0.46, 0.78, H]] },
  { kulit: "#c98a5e", baju: TS, celana: "#4c5aa8", atas: [[-0.43, -0.38, 1.9, 0.86, 0.76, 0.08, H], [-0.42, -0.46, 1.98, 1.02, 0.92, 0.14, N], [0.04, -0.05, 2.12, 0.08, 0.08, 0.1, N]] },
];
export const JUMLAH_GAYA = GAYA.length;
const GAYA_TOWER: Gaya = {
  kulit: "#f6cfab", baju: N, celana: N,
  atas: [[-0.43, -0.38, 1.9, 0.86, 0.76, 0.12, H], [-0.43, -0.48, 1.45, 0.86, 0.1, 0.57, H], [-0.54, -0.08, 2.02, 1.08, 0.16, 0.08, PT], [-0.58, -0.18, 1.4, 0.14, 0.36, 0.44, BR], [0.44, -0.18, 1.4, 0.14, 0.36, 0.44, BR], [0.47, -0.04, 2.1, 0.06, 0.06, 0.4, PT], [0.44, -0.07, 2.5, 0.12, 0.12, 0.12, O]],
};

const MULUT = {
  senyum: <path d="M-.11 .47Q0 .6 .11 .47" />, datar: <path d="M-.08 .52H.08" />, sedih: <path d="M-.1 .57Q0 .45 .1 .57" />,
  bulat: <ellipse cx="0" cy=".53" rx=".055" ry=".065" fill={GARIS_WAJAH} stroke="none" />,
};

function Wajah({ arah, mulut }: { arah: "x" | "y"; mulut: keyof typeof MULUT }) {
  const c = arah === "y" ? 1 : -1, [e, f] = arah === "y" ? P(0, 0.385, 1.9) : P(0.385, 0, 1.9);
  return (
    <g transform={`matrix(${c * A},${TURUN},0,${B},${e},${f})`} fill="none" stroke={GARIS_WAJAH} strokeWidth=".05" strokeLinecap="round">
      <g className="mata" fill={GARIS_WAJAH} stroke="none"><ellipse cx="-.19" cy=".33" rx=".058" ry=".095" /><ellipse cx=".19" cy=".33" rx=".058" ry=".095" /></g>
      {MULUT[mulut]}
    </g>
  );
}

function susun(g: Gaya, arah: Arah, status: StatusKerja, jalan: boolean, bawa: boolean, tower: boolean): Bagian[] {
  // Dari koordinat badan (u ke samping, v ke depan) ke koordinat dunia.
  const putar = ([u, v, z, lu, lv, t, w]: Kotak) => {
    const v0 = arah === "y" || arah === "x" ? v : -(v + lv);
    return { u: arah === "y" || arah === "-y" ? { x: u, y: v0, z, l: lu, d: lv, t } : { x: v0, y: u, z, l: lv, d: lu, t }, w };
  };
  const bagian = (k: Kotak[], kelas?: string, sendi?: [number, number, number], muka?: boolean): Bagian => {
    const isi = urutkan(k.map((x) => { const p = putar(x); return { ...p.u, ...p }; }));
    const x = Math.min(...isi.map((i) => i.x)), y = Math.min(...isi.map((i) => i.y)), z = Math.min(...isi.map((i) => i.z));
    const s = sendi && putar([...sendi, 0, 0, 0, ""]).u;
    return { x, y, z, l: Math.max(...isi.map((i) => i.x + i.l)) - x, d: Math.max(...isi.map((i) => i.y + i.d)) - y, t: Math.max(...isi.map((i) => i.z + i.t)) - z, isi, kelas, sendi: s && P(s.x, s.y, s.z), muka };
  };
  const { kulit: K, baju: J, celana: L } = g;
  const kaki = (s: number) => bagian([[s * 0.17 - 0.13, -0.15, 0, 0.26, 0.34, 0.12, PT], [s * 0.17 - 0.12, -0.14, 0.12, 0.24, 0.28, 0.4, L]], jalan ? (s > 0 ? "ayun-a" : "ayun-b") : undefined, [s * 0.17, 0, 0.5]);
  const lengan = (s: number, bentuk: "turun" | "maju" | "naik") => {
    const u = s > 0 ? 0.345 : -0.535, luar = s > 0 ? 0.6 : -0.78;
    if (bentuk === "maju") return bagian([[u, 0.4, 0.84, 0.19, 0.16, 0.18, K], [u, -0.12, 0.84, 0.19, 0.52, 0.2, J]], jalan ? undefined : s > 0 ? "ketik-a" : "ketik-b");
    if (bentuk === "naik") return bagian([[luar, -0.1, 0.98, 0.18, 0.2, 0.74, J], [luar, -0.1, 1.72, 0.18, 0.2, 0.24, K]], status === "menunggu_pengguna" ? "lambai" : undefined, [luar, 0, 1]);
    return bagian([[u, -0.11, 0.5, 0.19, 0.22, 0.14, K], [u, -0.12, 0.64, 0.19, 0.24, 0.48, J]], jalan ? (s > 0 ? "ayun-b" : "ayun-a") : undefined, [u, 0, 1.08]);
  };
  const kerja = !jalan && (status === "bekerja" || status === "merevisi"), panggil = !jalan && status === "menunggu_pengguna", kacau = !jalan && status === "bermasalah";
  return urutkan([
    kaki(-1), kaki(1),
    bagian([[-0.34, -0.2, 0.52, 0.68, 0.4, 0.62, J], ...(tower ? [[-0.12, 0.2, 0.74, 0.24, 0.02, 0.4, PT], [-0.045, 0.22, 0.7, 0.09, 0.02, 0.4, BR]] as Kotak[] : [])]),
    lengan(-1, bawa || kerja ? "maju" : kacau ? "naik" : "turun"),
    lengan(1, bawa || kerja ? "maju" : panggil || kacau ? "naik" : "turun"),
    ...(bawa ? [bagian([[-0.3, 0.57, 0.8, 0.6, 0.06, 0.62, PT]])] : []),
    bagian([[-0.43, -0.38, 1.14, 0.86, 0.76, 0.76, K]], undefined, undefined, true),
    ...g.atas.map((k) => bagian([k])),
  ]);
}

/** Digambar dengan telapak kaki di titik nol. */
export const Orang = memo(function Orang({ gaya, tower = false, arah = "y", status = "menganggur", jalan = false, bawa = false }: {
  gaya: number; tower?: boolean; arah?: Arah; status?: StatusKerja; jalan?: boolean; bawa?: boolean;
}) {
  const g = tower ? GAYA_TOWER : GAYA[gaya % JUMLAH_GAYA];
  const mulut = jalan ? "senyum" : ({ bekerja: "datar", merevisi: "datar", menunggu_agen: "datar", menunggu_pengguna: "bulat", bermasalah: "sedih", selesai: "senyum", menganggur: "senyum" } as const)[status];
  return (
    <g className={`orang ${jalan ? "berjalan" : status}`}>
      {susun(g, arah, status, jalan, bawa, tower).map((b, i) => (
        <g key={i} className={b.kelas} style={b.sendi && { transformOrigin: `${b.sendi[0].toFixed(1)}px ${b.sendi[1].toFixed(1)}px` }}>
          {b.isi.map((k, n) => <Balok key={n} {...k.u} w={k.w} tumpul={1.8} />)}
          {b.muka && (arah === "x" || arah === "y") && <Wajah arah={arah} mulut={mulut} />}
        </g>
      ))}
    </g>
  );
});

/** Foto kecil agen untuk panel dan daftar. */
export function Potret({ gaya, tower }: { gaya: number; tower?: boolean }) {
  return <span className="potret" aria-hidden="true"><svg viewBox="-31 -84 62 62"><Orang gaya={gaya} tower={tower} /></svg></span>;
}

/** Penampilan per agen dihitung dari id, lalu digeser jika sudah dipakai agen lain. */
export function pilihGaya(id: string[]): Record<string, number> {
  const hasil: Record<string, number> = {}, pakai = new Array<number>(JUMLAH_GAYA).fill(0);
  for (const x of [...id].sort()) {
    let g = [...x].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % JUMLAH_GAYA;
    const sedikit = Math.min(...pakai);
    while (pakai[g] > sedikit) g = (g + 1) % JUMLAH_GAYA;
    pakai[g]++;
    hasil[x] = g;
  }
  return hasil;
}
