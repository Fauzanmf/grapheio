// Halaman kantor yang digambar isometrik dengan vektor 2D. Sudut pandangnya tetap, latarnya putih polos.
// Lantainya satu hamparan tile yang memudar di tepi. Setiap ruangan ditandai dinding bayangan dan berisi meja panjang bersama, dan Archon berada di puncaknya. Agen yang belum terhubung belum punya laptop.
import { memo, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useReducer, useRef, useState, type Ref } from "react";
import { createPortal } from "react-dom";
import { TOWER, type Ruangan, type StatusKerja } from "../bersama/tipe.ts";
import { B, Balok, bayangan, DindingKanan, DindingKiri, P, poli, Rebah, WARNA } from "./iso.tsx";
import { LEBIH, useGambarMatang, useKamera } from "./kamera.ts";
import { muatkan, type Persegi } from "./muat.ts";
import { Orang, type Arah } from "./orang.tsx";
import { DALAM_MEJA, KURSI, lantai, rute, tata, TILE, type Pelat, type Tata, type XY } from "./tata.ts";

export interface Penghuni { id: string; nama: string; status: StatusKerja; keterangan: string; proses: boolean; terhubung: boolean; gaya: number }
export interface KendaliDunia { serah(dari: string, ke: string): void }
/** Bagian layar yang tertutup kartu dan panel, dalam piksel. */
export interface Tepi { atas: number; kanan: number; bawah: number; kiri: number }

/** Titik status di kiri nama. Berkedip pelan selama ada proses berjalan; penjelasannya muncul saat titiknya disorot. */
export function TitikStatus({ status, info, proses }: { status: StatusKerja; info: string; proses: boolean }) {
  const [di, setDi] = useState<{ x: number; y: number } | null>(null);
  return (
    <span className="titik" data-status={status} data-proses={proses || undefined}
      onPointerEnter={(e) => { const r = e.currentTarget.getBoundingClientRect(); setDi({ x: r.left + r.width / 2, y: r.top }); }} onPointerLeave={() => setDi(null)}>
      <span className="tersembunyi">{info}. </span>
      {di && createPortal(<span className="info-status" aria-hidden="true" style={{ left: di.x, top: di.y }}>{info}</span>, document.body)}
    </span>
  );
}

// Lantai

/** Tinggi dinding bayangan. */
const LANGIT = 2;

/** Hamparan tile seluruh dunia. Tile yang sama pekat menjadi satu path, jadi elemennya sedikit dan garis bersamanya tidak menebal. */
const Hamparan = memo(function Hamparan({ T }: { T: Tata }) {
  const kotak = ([k, b]: XY) => { const x = k * TILE, y = b * TILE; return `M${poli([x, y], [x + TILE, y], [x + TILE, y + TILE], [x, y + TILE])}Z`; };
  return [...lantai(T)].map(([pekat, tile]) => <path key={pekat} className="tile" strokeOpacity={0.3 * pekat} d={tile.map(kotak).join("")} />);
});

/** Lebar bayangan yang jatuh dari dinding ke lantai. */
const KAKI_DINDING = 1.5;

/**
 * Satu ruangan di atas hamparan. Batasnya bayangan yang naik dari dua tepi belakang lalu memudar. Area terbuka tidak berdinding.
 * Supaya terbaca sebagai pojok ruangan dan bukan langit-langit: dinding menutupi garis lantai di belakangnya, sisi kanannya lebih teduh, dan kakinya berbayang di lantai.
 */
const Bidang = memo(function Bidang({ p, dipilih, pilih }: { p: Pelat; dipilih: boolean; pilih?: (id: string) => void }) {
  const l = p.kolom * TILE, d = p.baris * TILE;
  return (
    <g className={`pelat ${p.jenis}${pilih ? " bisa-klik" : ""}`} data-terpilih={dipilih || undefined} onClick={pilih && (() => pilih(p.id))}>
      <polygon className="alas" points={poli([p.x, p.y], [p.x + l, p.y], [p.x + l, p.y + d], [p.x, p.y + d])} />
      {p.jenis !== "terbuka" && <>
        <Rebah x={p.x} y={p.y} z={0}><rect width={l} height={KAKI_DINDING} fill="url(#kaki-x)" /><rect width={KAKI_DINDING} height={d} fill="url(#kaki-y)" /></Rebah>
        <DindingKiri x={p.x} y={p.y} z={LANGIT}><rect width={l} height={LANGIT} fill="url(#tutup)" /><rect width={l} height={LANGIT} fill="url(#naik)" /></DindingKiri>
        <DindingKanan x={p.x} y={p.y} z={LANGIT}><rect width={d} height={LANGIT} fill="url(#tutup)" /><rect width={d} height={LANGIT} fill="url(#naik)" opacity=".5" /></DindingKanan>
      </>}
    </g>
  );
});

/** Nama ruangan di lantai. Digambar setelah semua dinding, supaya tidak tertutup dinding ruangan di depannya. */
const NamaRuangan = memo(function NamaRuangan({ p, pilih }: { p: Pelat; pilih?: (id: string) => void }) {
  const muat = Math.floor((p.kolom * TILE - 0.8) / 0.5);
  return (
    <g className={`${p.jenis}${pilih ? " bisa-klik" : ""}`} onClick={pilih && (() => pilih(p.id))}>
      <Rebah x={p.x + 0.35} y={p.y + p.baris * TILE - 0.3} z={0}><text className="nama-ruangan" fontSize=".8">{p.nama.length > muat ? `${p.nama.slice(0, muat - 1).trimEnd()}…` : p.nama}</text></Rebah>
    </g>
  );
});

// Meja

/** Bayangan meja dan agen di atas lantai, dalam satu lapisan. */
const BayanganMeja = memo(function BayanganMeja({ T }: { T: Tata }) {
  const t = T.letak[TOWER];
  return (
    <g filter="url(#lembut)" className="bayang">
      {T.meja.map((m) => <polygon key={`${m.pelat},${m.y}`} points={bayangan({ x: m.x, y: m.y, l: m.belakang.length * KURSI, d: DALAM_MEJA, t: 0.8 })} />)}
      <polygon points={bayangan({ x: t.x - 1.45, y: t.y + 0.65, l: 2.9, d: 0.8, t: 0.85 })} />
      {Object.entries(T.letak).map(([id, a]) => <polygon key={id} points={bayangan({ x: a.x - 0.4, y: a.y - 0.3, l: 0.8, d: 0.6, t: 0.9 })} />)}
    </g>
  );
});

const PAPAN = "var(--papan)";
/** Laptop di meja. `balik`: dipakai agen di sisi depan, jadi layarnya yang terlihat. */
function Laptop({ x, y, balik }: { x: number; y: number; balik?: boolean }) {
  const layar = <Balok x={x - 0.36} y={balik ? y : y + 0.46} z={0.83} l={0.72} d={0.05} t={0.42} w={WARNA.navy} />;
  const alas = <Balok x={x - 0.36} y={y + (balik ? 0.05 : 0)} z={0.83} l={0.72} d={0.46} t={0.03} w="#9aa3c8" />;
  return balik
    ? <>{layar}<DindingKiri x={x - 0.31} y={y + 0.05} z={1.2}><rect width=".62" height=".32" fill="#dfe8ff" /><path d="M.07 .1H.4M.07 .18H.52M.07 .26H.32" style={{ stroke: "var(--dasar)" }} strokeWidth=".035" /></DindingKiri>{alas}</>
    : <>{alas}{layar}<DindingKiri x={x - 0.09} y={y + 0.51} z={1.13}><rect width=".18" height=".16" rx=".04" fill="#fff" opacity=".75" /></DindingKiri></>;
}
const Cangkir = ({ x, y, w }: { x: number; y: number; w: string }) => <Balok x={x} y={y} z={0.83} l={0.17} d={0.17} t={0.17} w={w} />;
const Kertas = ({ x, y }: { x: number; y: number }) => <Balok x={x} y={y} z={0.83} l={0.36} d={0.46} t={0.05} w={WARNA.putih} />;

interface PotonganProps { x: number; y: number; awal: boolean; akhir: boolean; belakang?: number; depan?: number; ragam: number }
/** Sepotong meja panjang selebar satu kursi per sisi. Potongannya menyambung tanpa celah, dan tiap potong diurutkan sendiri di antara agen. */
const PotonganMeja = memo(function PotonganMeja({ x, y, awal, akhir, belakang, depan, ragam }: PotonganProps) {
  const tengah = x + KURSI / 2, sisi = y + DALAM_MEJA;
  return (
    <g>
      {awal && <Balok x={x + 0.12} y={y + 0.15} z={0} l={0.12} d={DALAM_MEJA - 0.3} t={0.74} w={WARNA.dasar} />}
      {akhir && <Balok x={x + KURSI - 0.24} y={y + 0.15} z={0} l={0.12} d={DALAM_MEJA - 0.3} t={0.74} w={WARNA.dasar} />}
      <Balok x={x} y={y} z={0.74} l={KURSI} d={DALAM_MEJA} t={0.09} w={PAPAN} tumpul={0.8} />
      {belakang !== undefined && <Laptop x={belakang} y={y + 0.12} />}
      {ragam % 3 === 0 && <><Balok x={tengah + 0.95} y={y + 0.84} z={0.83} l={0.3} d={0.3} t={0.2} w={WARNA.putih} /><Balok x={tengah + 0.99} y={y + 0.88} z={1.03} l={0.22} d={0.22} t={0.26} w={WARNA.toska} /></>}
      {ragam % 3 === 1 && <Kertas x={tengah + 0.6} y={y + 0.3} />}
      <Cangkir x={tengah - 0.75} y={y + (ragam % 2 ? 0.3 : 0.55)} w={ragam % 2 ? WARNA.putih : WARNA.oranye} />
      {ragam % 3 === 2 && <Kertas x={tengah - 0.95} y={sisi - 0.7} />}
      {depan !== undefined && <Laptop x={depan} y={sisi - 0.63} balik />}
      <Cangkir x={tengah + 0.62} y={sisi - 0.5} w={ragam % 2 ? WARNA.oranye : WARNA.toska} />
    </g>
  );
});

const MejaArchon = memo(function MejaArchon({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <Balok x={x - 1.4} y={y} z={0} l={0.1} d={0.75} t={0.74} w={WARNA.dasar} />
      <Balok x={x + 1.3} y={y} z={0} l={0.1} d={0.75} t={0.74} w={WARNA.dasar} />
      <Balok x={x - 1.45} y={y - 0.05} z={0.74} l={2.9} d={0.85} t={0.09} w={PAPAN} />
      <Laptop x={x} y={y + 0.04} />
      <Kertas x={x + 0.55} y={y + 0.14} />
      <Cangkir x={x - 0.8} y={y + 0.4} w={WARNA.oranye} />
    </g>
  );
});

// Perjalanan mengantar hasil

interface Perjalanan { titik: XY[]; ke: number; balik: boolean; henti: number; tujuan: string; kunci: string }
interface Gerak { arah: Arah; bawa: boolean; diam: boolean }
interface Terbang { el: SVGPolygonElement; dari: [number, number, number]; ke: [number, number, number]; t: number }

export function DuniaKantor({ penghuni, ruangan, terpilih, ruanganTerpilih, pilih, pilihRuangan, tepi, ref }: {
  penghuni: Penghuni[]; ruangan: Ruangan[]; terpilih?: string; ruanganTerpilih?: string; pilih: (id: string) => void; pilihRuangan: (id: string) => void; tepi: Tepi; ref: Ref<KendaliDunia>;
}) {
  const wadah = useRef<HTMLDivElement>(null), udara = useRef<SVGGElement>(null);
  const [ukuran, setUkuran] = useState({ l: 0, t: 0 });
  const [, gambarUlang] = useReducer((n: number) => n + 1, 0);
  const T: Tata = useMemo(() => tata(penghuni, ruangan), [penghuni, ruangan]);
  const potongan = useMemo(() => new Map<string, PotonganProps>(T.meja.flatMap((m, n) => m.belakang.map((b, i) => {
    const laptop = (id: string | null) => id && T.letak[id].laptop ? T.letak[id].x : undefined;
    return [`m:${n}:${i}`, { x: m.x + i * KURSI, y: m.y, awal: !i, akhir: i === m.belakang.length - 1, belakang: laptop(b), depan: laptop(m.depan[i]), ragam: n * 2 + i }] as const;
  }))), [T]);

  const mutlak = useRef({
    jalan: new Map<string, Perjalanan>(), antre: new Map<string, string[]>(), pos: new Map<string, XY>(), gerak: new Map<string, Gerak>(),
    badan: new Map<string, SVGGElement>(), label: new Map<string, HTMLElement>(), terbang: [] as Terbang[], bingkai: 0, lalu: 0, urut: "",
  }).current;

  useEffect(() => {
    const o = new ResizeObserver(([e]) => setUkuran({ l: e.contentRect.width, t: e.contentRect.height }));
    o.observe(wadah.current!);
    return () => { o.disconnect(); cancelAnimationFrame(mutlak.bingkai); };
  }, [mutlak]);

  // Kartu yang melayang di atas Denah diukur langsung, karena tingginya berubah mengikuti isinya.
  const [halangan, setHalangan] = useState<Persegi[]>([]);
  useLayoutEffect(() => {
    const kartu = [...wadah.current!.parentElement!.querySelectorAll("[data-halang]")];
    const ukur = () => {
      const o = wadah.current!.getBoundingClientRect(), baru = kartu.map((e) => e.getBoundingClientRect()).filter((r) => r.width)
        .map((r) => ({ kiri: Math.round(r.left - o.left) - 16, atas: Math.round(r.top - o.top) - 16, kanan: Math.round(r.right - o.left) + 16, bawah: Math.round(r.bottom - o.top) + 16 }));
      setHalangan((h) => JSON.stringify(h) === JSON.stringify(baru) ? h : baru);
    };
    ukur();
    const o = new ResizeObserver(ukur);
    kartu.forEach((e) => o.observe(e));
    return () => o.disconnect();
  }, [ukuran, tepi.atas, tepi.kanan, tepi.bawah, tepi.kiri]);

  const isi = useMemo(() => {
    const lantai = T.pelat.map((p) => { const X = p.x + p.kolom * TILE, Y = p.y + p.baris * TILE; return [P(p.x, p.y, 1), P(X, p.y), P(X, Y), P(p.x, Y)]; });
    const titik = lantai.flat().concat(Object.values(T.letak).map((a) => P(a.x, a.y, 4))), x = titik.map((p) => p[0]), y = titik.map((p) => p[1]);
    return { lantai, batas: { kiri: Math.min(...x) - 12, kanan: Math.max(...x) + 12, atas: Math.min(...y), bawah: Math.max(...y) + 14 } };
  }, [T]);
  const pas = useMemo(() => muatkan(isi.batas, isi.lantai, { kiri: tepi.kiri, atas: tepi.atas, kanan: ukuran.l - tepi.kanan, bawah: ukuran.t - tepi.bawah }, halangan,
    Math.max(0.68, Math.min(1.5, 1.2 * Math.min(ukuran.l / 1440, ukuran.t / 800)))), [isi, ukuran, halangan, tepi.atas, tepi.kanan, tepi.bawah, tepi.kiri]);
  const { pandang, diubah, menyeret, aksi } = useKamera(wadah, pas, isi.batas, ukuran.l, ukuran.t);
  const { matang, lapisan } = useGambarMatang(pandang, ukuran.l, ukuran.t, menyeret), lx = ukuran.l * LEBIH, ly = ukuran.t * LEBIH;

  // Kalau kamera sudah digeser pengguna, yang baru dipilih dibawa ke tengah bagian layar yang kosong.
  useEffect(() => {
    if (!diubah) return;
    const a = terpilih && T.letak[terpilih], r = ruanganTerpilih && T.pelat.find((p) => p.jenis === "ruangan" && p.id === ruanganTerpilih);
    const titik = a ? P(a.x, a.y, 1) : r ? P(r.x + (r.kolom * TILE) / 2, r.y + (r.baris * TILE) / 2) : null;
    if (titik) aksi.keTitik(titik, [(tepi.kiri + ukuran.l - tepi.kanan) / 2, (tepi.atas + ukuran.t - tepi.bawah) / 2]);
  }, [terpilih, ruanganTerpilih]);

  const kini = useRef({ T, pandang, potongan });
  kini.current = { T, pandang, potongan };

  // Tata letak bisa berubah saat agen sedang berjalan. Perjalanan yang jalurnya tidak berlaku lagi dibatalkan.
  useLayoutEffect(() => {
    let batal = false;
    for (const [id, j] of [...mutlak.jalan]) {
      if (JSON.stringify(rute(T, id, j.tujuan)) === j.kunci) continue;
      for (const m of [mutlak.jalan, mutlak.pos, mutlak.gerak, mutlak.antre]) m.delete(id);
      batal = true;
    }
    if (batal) gambarUlang();
  }, [T, mutlak]);

  const tempat = (id: string): XY => mutlak.pos.get(id) ?? [kini.current.T.letak[id].x, kini.current.T.letak[id].y];
  const kaki = (id: string) => { const [x, y] = tempat(id); return P(x, y); };
  const letakLabel = (id: string) => {
    const { pandang: v } = kini.current, [x, y] = kaki(id);
    return `translate(-50%,-100%) translate(${(v.x + x * v.s).toFixed(1)}px,${(v.y + (y - (id === TOWER ? 2.95 : 2.6) * B) * v.s).toFixed(1)}px)`;
  };

  // Benda berdiri digambar dari yang paling jauh.
  const benda = () => [
    ...[...kini.current.potongan].map(([k, m]) => ({ k, d: m.x + KURSI / 2 + m.y + DALAM_MEJA / 2 })),
    { k: "archon", d: kini.current.T.letak[TOWER].x + kini.current.T.letak[TOWER].y + 1.1 },
    ...Object.keys(kini.current.T.letak).map((id) => { const [x, y] = tempat(id); return { k: `o:${id}`, d: x + y }; }),
  ].sort((a, b) => a.d - b.d || a.k.localeCompare(b.k)).map((b) => b.k);

  const langkah = (id: string, j: Perjalanan, dt: number): boolean => {
    const p = tempat(id), g = mutlak.gerak.get(id)!, ubah = (x: Partial<Gerak>) => { mutlak.gerak.set(id, { ...mutlak.gerak.get(id)!, ...x }); gambarUlang(); };
    if (j.henti > 0) {
      j.henti -= dt;
      if (j.henti > 0) return true;
      Object.assign(j, { balik: true, ke: j.titik.length - 2 });
      ubah({ bawa: false, diam: false });
      return true;
    }
    const t = j.titik[j.ke], dx = t[0] - p[0], dy = t[1] - p[1], sisa = Math.hypot(dx, dy), maju = dt * 6;
    if (sisa > 0.01) {
      const arah: Arah = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "x" : "-x") : dy > 0 ? "y" : "-y";
      if (arah !== g.arah) ubah({ arah });
    }
    if (sisa > maju) { mutlak.pos.set(id, [p[0] + (dx / sisa) * maju, p[1] + (dy / sisa) * maju]); return true; }
    mutlak.pos.set(id, [...t]);
    if (!j.balik && j.ke === j.titik.length - 1) { j.henti = 0.6; ubah({ diam: true, arah: j.tujuan === TOWER ? "-y" : kini.current.T.letak[j.tujuan]?.hadap ?? "-y" }); return true; }
    if (j.balik && j.ke === 0) {
      for (const m of [mutlak.jalan, mutlak.pos, mutlak.gerak]) m.delete(id);
      gambarUlang();
      const lagi = mutlak.antre.get(id)?.shift();
      if (lagi) berangkat(id, lagi);
      return true;
    }
    j.ke += j.balik ? -1 : 1;
    return true;
  };

  const putar = (waktu: number) => {
    const dt = Math.min(0.05, (waktu - mutlak.lalu) / 1000);
    mutlak.lalu = waktu;
    for (const [id, j] of [...mutlak.jalan]) {
      if (!kini.current.T.letak[id]) { for (const m of [mutlak.jalan, mutlak.pos, mutlak.gerak]) m.delete(id); continue; }
      langkah(id, j, dt);
      mutlak.badan.get(id)?.setAttribute("transform", `translate(${kaki(id).join()})`);
      const el = mutlak.label.get(id);
      if (el) el.style.transform = letakLabel(id);
    }
    mutlak.terbang = mutlak.terbang.filter((f) => {
      f.t += dt / 0.85;
      if (f.t >= 1) { f.el.remove(); return false; }
      const di = (i: number) => f.dari[i] + (f.ke[i] - f.dari[i]) * f.t, [x, y] = P(di(0), di(1), di(2) + Math.sin(f.t * Math.PI) * 1.8);
      f.el.setAttribute("transform", `translate(${x},${y}) rotate(${f.t * 380})`);
      return true;
    });
    const urut = benda().join();
    if (urut !== mutlak.urut) { mutlak.urut = urut; gambarUlang(); }
    mutlak.bingkai = mutlak.jalan.size || mutlak.terbang.length ? requestAnimationFrame(putar) : 0;
  };
  const hidupkan = () => { if (!mutlak.bingkai) { mutlak.lalu = performance.now(); mutlak.bingkai = requestAnimationFrame(putar); } };

  const lempar = (dari: Terbang["dari"], ke: Terbang["ke"]) => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    el.setAttribute("points", "-7,-6 6,-9 7,6 -6,9");
    el.setAttribute("class", "lembar");
    udara.current?.append(el);
    mutlak.terbang.push({ el, dari, ke, t: 0 });
    hidupkan();
  };

  const berangkat = (id: string, tujuan: string) => {
    const titik = rute(kini.current.T, id, tujuan);
    if (!titik) return;
    mutlak.jalan.set(id, { titik, ke: 1, balik: false, henti: 0, tujuan, kunci: JSON.stringify(titik) });
    mutlak.pos.set(id, titik[0]);
    mutlak.gerak.set(id, { arah: titik[1][1] < titik[0][1] ? "-y" : "y", bawa: true, diam: false });
    gambarUlang();
    hidupkan();
  };

  useImperativeHandle(ref, () => ({
    serah(dari, tujuan) {
      const { letak } = kini.current.T, a = letak[dari], b = letak[tujuan];
      if (!a || !b || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      if (dari === TOWER) lempar([a.x, a.y + 0.6, 1.2], [b.x, b.y + 0.9, 1]);
      else if (mutlak.jalan.has(dari)) mutlak.antre.set(dari, [...(mutlak.antre.get(dari) ?? []), tujuan]);
      else berangkat(dari, tujuan);
    },
  }));

  const { letak } = T;
  const orang = Object.fromEntries(penghuni.map((p) => [p.id, p]));
  const gambar = (kunci: string) => {
    if (kunci === "archon") return <g key={kunci} className="bisa-klik" onClick={() => pilih(TOWER)}><MejaArchon x={letak[TOWER].x} y={letak[TOWER].y + 0.7} /></g>;
    const meja = potongan.get(kunci);
    if (meja) {
      const { id, jenis } = T.pelat[T.meja[Number(kunci.split(":")[1])].pelat];
      return <g key={kunci} className={jenis === "ruangan" ? "bisa-klik" : undefined} onClick={jenis === "ruangan" ? () => pilihRuangan(id) : undefined}><PotonganMeja {...meja} /></g>;
    }
    const id = kunci.slice(2), p = orang[id], a = letak[id];
    if (!p) return null;
    const g = mutlak.gerak.get(id), [x, y] = kaki(id), ada = terpilih === id;
    const badan = (
      <g ref={(el) => { if (el) mutlak.badan.set(id, el); else mutlak.badan.delete(id); }} transform={`translate(${x},${y})`}>
        {g && <ellipse cx="6" cy="2" rx="20" ry="10" className="bayang" />}
        <Orang gaya={p.gaya} tower={id === TOWER} status={p.status} arah={g?.arah ?? a.hadap} jalan={!!g && !g.diam} bawa={!!g?.bawa} />
      </g>
    );
    return (
      <g key={kunci} className="bisa-klik" onClick={() => pilih(id)}>
        {ada && !g && <ellipse cx={x} cy={y} rx="58" ry="38" fill="url(#sorot)" />}
        {badan}
      </g>
    );
  };

  return (
    <div className="dunia" ref={wadah} data-ringkas={pandang.s < 0.85 || undefined} data-seret={menyeret || undefined}>
      <svg className="gambar" width={ukuran.l + lx * 2} height={ukuran.t + ly * 2} aria-hidden="true" style={{ left: -lx, top: -ly, transformOrigin: `${lx}px ${ly}px`, transform: lapisan }}>
        <defs>
          <filter id="lembut" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="3.2" /></filter>
          <linearGradient id="naik" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: "var(--dasar)" }} stopOpacity="0" /><stop offset="1" style={{ stopColor: "var(--dasar)" }} stopOpacity=".34" /></linearGradient>
          <linearGradient id="tutup" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: "var(--lantai)" }} stopOpacity="0" /><stop offset=".45" style={{ stopColor: "var(--lantai)" }} stopOpacity="1" /></linearGradient>
          {(["x", "y"] as const).map((a) => <linearGradient key={a} id={`kaki-${a}`} x1="0" y1="0" x2={a === "y" ? 1 : 0} y2={a === "x" ? 1 : 0}><stop offset="0" style={{ stopColor: "var(--kaki)", stopOpacity: "var(--pekat-kaki)" }} /><stop offset="1" style={{ stopColor: "var(--kaki)" }} stopOpacity="0" /></linearGradient>)}
          <radialGradient id="sorot"><stop offset="0" style={{ stopColor: "var(--dasar)" }} stopOpacity=".28" /><stop offset="1" style={{ stopColor: "var(--dasar)" }} stopOpacity="0" /></radialGradient>
        </defs>
        {ukuran.l > 0 && (
          <g transform={`translate(${(lx + matang.x).toFixed(2)},${(ly + matang.y).toFixed(2)}) scale(${matang.s.toFixed(4)})`} strokeWidth={0.75 / matang.s}>
            <Hamparan T={T} />
            {T.pelat.map((r) => <Bidang key={r.id} p={r} dipilih={r.jenis === "ruangan" && ruanganTerpilih === r.id} pilih={r.jenis === "ruangan" ? pilihRuangan : undefined} />)}
            {T.pelat.map((r) => r.nama && <NamaRuangan key={r.id} p={r} pilih={r.jenis === "ruangan" ? pilihRuangan : undefined} />)}
            <BayanganMeja T={T} />
            {benda().map(gambar)}
            <g ref={udara} />
          </g>
        )}
      </svg>
      {ukuran.l > 0 && penghuni.map((p) => (
        <button key={p.id} className="label" data-tampil={p.id === TOWER || !["menganggur", "selesai"].includes(p.status) || undefined} aria-pressed={terpilih === p.id} onClick={() => pilih(p.id)}
          ref={(el) => { if (el) mutlak.label.set(p.id, el); else mutlak.label.delete(p.id); }} style={{ transform: letakLabel(p.id), zIndex: Math.round(100 + letak[p.id].x + letak[p.id].y) }}>
          <TitikStatus status={p.status} info={p.keterangan} proses={p.proses} /><b>{p.nama}</b>
        </button>
      ))}
      <div className="kendali-kamera" role="group" aria-label="Kamera" style={{ right: tepi.kanan }}>
        <button onClick={() => aksi.zoom(1.25)} aria-label="Perbesar" title="Perbesar (+)"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg></button>
        <button onClick={() => aksi.zoom(0.8)} aria-label="Perkecil" title="Perkecil (-)"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10" /></svg></button>
        <button onClick={aksi.pas} disabled={!diubah} aria-label="Paskan ke layar" title="Paskan ke layar (0)"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" /></svg></button>
      </div>
    </div>
  );
}
