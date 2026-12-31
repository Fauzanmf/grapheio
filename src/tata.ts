// Tata letak Denah, semuanya dalam kelipatan tile: lantai, ruangan, meja panjangnya, tempat setiap agen, dan jalur jalan.
// Tanpa JSX, supaya bisa diuji langsung dengan Node.
import { TOWER, type Ruangan } from "../bersama/tipe.ts";

export type XY = [number, number];
export const TILE = 3.36;
/** Ruangan dasar 3x3 tile dengan satu meja: 2 agen di tiap sisi. Meja memanjang sampai 5 per sisi, lalu dibuat meja baru. */
export const TILE_DASAR = 3, SISI_MIN = 2, SISI_MAKS = 5;
/** Lebar meja untuk satu agen, dan kedalaman meja yang dipakai dua sisi. */
export const KURSI = 3, DALAM_MEJA = 2;
/** Sejauh ini, dalam tile, lantai di sekitar ruangan masih terlihat sebelum hilang. */
export const RADIUS_LANTAI = 5;
const TENGAH_LORONG = TILE / 2;

/** Arah hadap agen: "y" untuk sisi belakang meja, "-y" untuk sisi depan. `lorong`: y tempat berjalan di belakang agen. */
export interface Tempat { x: number; y: number; hadap: "y" | "-y"; lorong: number; pelat: number; laptop: boolean }
/** Lantai satu ruangan. `atas` dan `bawah`: y lorong di belakang dan di depannya. */
export interface Pelat { id: string; nama: string; jenis: "ruangan" | "terbuka" | "tower"; x: number; y: number; kolom: number; baris: number; atas: number; bawah: number }
export interface MejaPanjang { pelat: number; x: number; y: number; belakang: (string | null)[]; depan: (string | null)[] }
export interface Tata { letak: Record<string, Tempat>; pelat: Pelat[]; meja: MejaPanjang[] }

/** Jumlah agen per meja. Meja penuh dulu, sisanya ke meja baru. */
export function bagiMeja(n: number): number[] {
  const penuh = SISI_MAKS * 2, hasil = Array<number>(Math.floor(n / penuh)).fill(penuh);
  return n % penuh || !n ? [...hasil, n % penuh] : hasil;
}
const kursiPerSisi = (n: number) => Math.max(SISI_MIN, Math.ceil(n / 2));
/** 2 kursi per sisi butuh 3 tile, dan setiap kursi berikutnya menambah satu tile. */
const kolomUntuk = (kursi: number) => TILE_DASAR + kursi - SISI_MIN;

interface Blok { id: string; nama: string; jenis: "ruangan" | "terbuka"; isi: { id: string; terhubung: boolean }[]; meja: number[]; kolom: number; baris: number }

function susun(blok: Blok[], batas: number): Blok[][] {
  const deret: Blok[][] = [];
  for (const b of blok) {
    const akhir = deret.at(-1);
    if (akhir && akhir.reduce((n, x) => n + x.kolom + 1, b.kolom) <= batas) akhir.push(b); else deret.push([b]);
  }
  return deret;
}
const luas = (deret: Blok[][]) => ({
  l: Math.max(0, ...deret.map((d) => d.reduce((n, b) => n + b.kolom + 1, -1))),
  d: deret.reduce((n, d) => n + Math.max(...d.map((b) => b.baris)) + 1, -1),
});

export function tata(penghuni: { id: string; terhubung: boolean }[], ruangan: Ruangan[] = []): Tata {
  const biasa = penghuni.filter((p) => p.id !== TOWER), diRuangan = new Set(ruangan.flatMap((r) => r.agen)), bebas = biasa.filter((p) => !diRuangan.has(p.id));
  const blok = [
    ...(bebas.length ? [{ id: "", nama: "Area terbuka", jenis: "terbuka" as const, isi: bebas }] : []),
    ...ruangan.map((r) => ({ id: r.id, nama: r.nama, jenis: "ruangan" as const, isi: biasa.filter((p) => r.agen.includes(p.id)) })),
  ].map((b): Blok => { const meja = bagiMeja(b.isi.length); return { ...b, meja, kolom: kolomUntuk(Math.max(...meja.map(kursiPerSisi))), baris: meja.length * TILE_DASAR }; });

  // Pilih susunan yang paling ringkas dan paling mendekati persegi, supaya kantornya berbentuk wajik yang utuh.
  let deret: Blok[][] = [], nilai = Infinity;
  for (let batas = 0; batas <= blok.reduce((n, b) => n + b.kolom + 1, 0); batas++) {
    const calon = susun(blok, batas), { l, d } = luas(calon), n = l + d + Math.abs(l - d) / 2;
    if (n < nilai) { nilai = n; deret = calon; }
  }

  const T: Tata = { letak: {}, pelat: [], meja: [] };
  let y = 0;
  for (const isiDeret of deret) {
    const bawah = y + Math.max(...isiDeret.map((b) => b.baris)) * TILE + TENGAH_LORONG;
    let x = 0;
    for (const b of isiDeret) {
      const nomor = T.pelat.push({ id: b.id, nama: b.nama, jenis: b.jenis, x, y, kolom: b.kolom, baris: b.baris, atas: y - TENGAH_LORONG, bawah }) - 1;
      let ke = 0;
      b.meja.forEach((n, m) => {
        const kursi = kursiPerSisi(n), xMeja = x + (b.kolom * TILE - kursi * KURSI) / 2, tengah = y + (m + 0.5) * TILE_DASAR * TILE;
        const meja: MejaPanjang = { pelat: nomor, x: xMeja, y: tengah - DALAM_MEJA / 2, belakang: Array(kursi).fill(null), depan: Array(kursi).fill(null) };
        for (let i = 0; i < n; i++) {
          const p = b.isi[ke++], k = i >> 1, hadap = i % 2 ? "-y" : "y", arah = hadap === "y" ? -1 : 1;
          (hadap === "y" ? meja.belakang : meja.depan)[k] = p.id;
          // Bergeser sedikit dari tengah kursi, supaya barisannya tidak kaku.
          const geser = ([...p.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 7 - 3) * 0.06;
          T.letak[p.id] = { x: xMeja + (k + 0.5) * KURSI + geser, y: tengah + arah * 1.65, hadap, lorong: tengah + arah * 2.85, pelat: nomor, laptop: p.terhubung };
        }
        T.meja.push(meja);
      });
      x += (b.kolom + 1) * TILE;
    }
    y = bawah + TENGAH_LORONG;
  }

  // Archon selalu di puncak: di atas sudut teratas semua ruangan, digeser mendatar ke tengah kantor.
  const { l, d } = luas(deret), geser = deret.length ? Math.round((l - d) / 4) * TILE : 0, tx = -2 * TILE + geser, ty = -2 * TILE - geser;
  const nomor = T.pelat.push({ id: TOWER, nama: "", jenis: "tower", x: tx - TILE, y: ty - TILE, kolom: 2, baris: 2, atas: ty - 2 * TILE, bawah: ty + 1.5 }) - 1;
  T.letak[TOWER] = { x: tx, y: ty - 0.95, hadap: "y", lorong: ty + 1.5, pelat: nomor, laptop: true };
  return T;
}

/**
 * Semua tile dunia di kisi yang sama, dikelompokkan menurut kepekatannya (0 sampai 1).
 * Di dalam ruangan pekat penuh; di luarnya memudar menurut jarak ke ruangan terdekat, lalu hilang.
 */
export function lantai({ pelat }: Tata): Map<number, XY[]> {
  const kotak = pelat.map((p) => { const k = Math.round(p.x / TILE), b = Math.round(p.y / TILE); return [k, b, k + p.kolom, b + p.baris]; }), hasil = new Map<number, XY[]>();
  const ujung = (i: number) => kotak.map((r) => r[i]);
  for (let b = Math.min(...ujung(1)) - RADIUS_LANTAI; b < Math.max(...ujung(3)) + RADIUS_LANTAI; b++)
    for (let k = Math.min(...ujung(0)) - RADIUS_LANTAI; k < Math.max(...ujung(2)) + RADIUS_LANTAI; k++) {
      const jarak = Math.min(...kotak.map((r) => Math.hypot(Math.max(0, r[0] - k, k + 1 - r[2]), Math.max(0, r[1] - b, b + 1 - r[3]))));
      const t = Math.max(0, 1 - jarak / (RADIUS_LANTAI + 0.5)), pekat = Math.round(t * t * (3 - 2 * t) * 20) / 20;
      if (pekat) hasil.set(pekat, [...(hasil.get(pekat) ?? []), [k, b]]);
    }
  return hasil;
}

const panjang = (t: XY[]) => t.reduce((n, p, i) => i ? n + Math.abs(p[0] - t[i - 1][0]) + Math.abs(p[1] - t[i - 1][1]) : 0, 0);

/** Titik-titik terpendek yang dilewati agen dari mejanya sampai ke samping agen tujuan, tanpa menembus meja atau ruangan lain. */
export function rute(T: Tata, dari: string, ke: string): XY[] | null {
  const a = T.letak[dari], b = T.letak[ke];
  if (!a?.laptop || !b || dari === TOWER) return null;
  const R = T.pelat[a.pelat], S = T.pelat[b.pelat], LUAR = -TENGAH_LORONG, bx = b.x + 0.9, mulai: XY[] = [[a.x, a.y], [a.x, a.lorong]];
  /** Kolom x untuk berjalan tegak di dalam ruangan dari y1 ke y2 tanpa menabrak meja. */
  const tegak = (n: number, x: number, y1: number, y2: number) => [x, T.pelat[n].x + 0.35, T.pelat[n].x + T.pelat[n].kolom * TILE - 0.35].filter((c) => !T.meja.some((m) =>
    m.pelat === n && c > m.x - 0.3 && c < m.x + m.belakang.length * KURSI + 0.3 && Math.min(y1, y2) < m.y + DALAM_MEJA && Math.max(y1, y2) > m.y));

  const calon: XY[][] = [];
  if (R === S) for (const c of tegak(a.pelat, a.x, a.lorong, b.lorong)) calon.push([...mulai, [c, a.lorong], [c, b.lorong], [bx, b.lorong]]);
  else for (const k of [R.atas, R.bawah]) for (const c of tegak(a.pelat, a.x, a.lorong, k)) {
    const keluar: XY[] = [...mulai, [c, a.lorong], [c, k]];
    if (ke === TOWER) {
      const masuk = Math.max(LUAR, b.x);
      calon.push([...keluar, ...(k === LUAR ? [] : [[LUAR, k], [LUAR, LUAR]] as XY[]), [masuk, LUAR], [masuk, b.lorong], [b.x, b.lorong]]);
    } else for (const q of [S.atas, S.bawah]) for (const e of tegak(b.pelat, bx, b.lorong, q))
      calon.push([...keluar, ...(k === q ? [] : [[LUAR, k], [LUAR, q]] as XY[]), [e, q], [e, b.lorong], [bx, b.lorong]]);
  }
  const pendek = calon.reduce((x, c) => panjang(c) < panjang(x) - 1e-9 ? c : x);
  return pendek.filter((p, i) => !i || p[0] !== pendek[i - 1][0] || p[1] !== pendek[i - 1][1]);
}
