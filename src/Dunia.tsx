// Halaman kantor yang digambar isometrik dengan vektor 2D. Sudut pandangnya tetap, latarnya putih polos.
// Agen yang terhubung punya meja, berurutan menurut alur graph. Agen yang belum terhubung berdiri tanpa meja.
import { memo, useEffect, useImperativeHandle, useMemo, useReducer, useRef, useState, type Ref } from "react";
import { createPortal } from "react-dom";
import { TOWER, type StatusKerja } from "../bersama/tipe.ts";
import { Balok, bayangan, DindingKiri, garis, P, WARNA, type Titik } from "./iso.tsx";
import { Orang, type Arah } from "./orang.tsx";

export interface Penghuni { id: string; nama: string; status: StatusKerja; keterangan: string; proses: boolean; terhubung: boolean; gaya: number }
export interface KendaliDunia { serah(dari: string, ke: string): void }
/** Bagian layar yang tertutup kartu dan panel, dalam piksel. */
export interface Tepi { atas: number; kanan: number; bawah: number; kiri: number }

type XY = [number, number];
const PETAK = 4.2, PER_BARIS = 6, JARAK_BARIS = 7;
const MEJA_TOWER: XY = [0, 4.6];
const lorong = (baris: number) => baris * JARAK_BARIS + 5.4;

function tata(penghuni: Penghuni[]) {
  const letak: Record<string, { x: number; y: number; baris: number; meja: boolean }> = { [TOWER]: { x: MEJA_TOWER[0], y: MEJA_TOWER[1], baris: 0, meja: true } };
  const terhubung = penghuni.filter((p) => p.terhubung && p.id !== TOWER), lepas = penghuni.filter((p) => !p.terhubung && p.id !== TOWER);
  terhubung.forEach((p, i) => {
    const kolom = i % PER_BARIS, baris = Math.floor(i / PER_BARIS);
    letak[p.id] = { x: PETAK * (kolom + 1.5), y: baris * JARAK_BARIS + 1.5, baris, meja: true };
  });
  const baris = Math.max(1, Math.ceil(terhubung.length / PER_BARIS)), yTunggu = baris * JARAK_BARIS + 3.1;
  lepas.forEach((p, i) => { letak[p.id] = { x: 8.2 + (i % 5) * 4.4, y: yTunggu + Math.floor(i / 5) * 3, baris, meja: false }; });
  return { letak };
}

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

/** Bayangan tipis semua meja dalam satu lapisan, supaya tidak saling menggelap. */
const Bayangan = memo(function Bayangan({ meja }: { meja: string }) {
  return (
    <g filter="url(#lembut)" fill="#99a1cb" opacity=".34">
      {(JSON.parse(meja) as [number, number, number][]).map(([x, y, l], i) => <g key={i}><polygon points={bayangan({ x: x - l / 2, y: y + 0.65, l, d: 0.8, t: 0.85 })} /><polygon points={bayangan({ x: x - 0.4, y: y - 0.3, l: 0.8, d: 0.6, t: 1.8 })} /></g>)}
    </g>
  );
});

const Meja = memo(function Meja({ x, y, l }: { x: number; y: number; l: number }) {
  return (
    <g>
      <Balok x={x - l / 2 + 0.05} y={y} z={0} l={0.1} d={0.75} t={0.74} w={WARNA.dasar} />
      <Balok x={x + l / 2 - 0.15} y={y} z={0} l={0.1} d={0.75} t={0.74} w={WARNA.dasar} />
      <Balok x={x - l / 2} y={y - 0.05} z={0.74} l={l} d={0.85} t={0.09} w="color-mix(in srgb, var(--dasar), #fff 80%)" />
      <Balok x={x - 0.36} y={y + 0.04} z={0.83} l={0.72} d={0.44} t={0.03} w="#9aa3c8" />
      <Balok x={x - 0.36} y={y + 0.5} z={0.83} l={0.72} d={0.05} t={0.42} w={WARNA.navy} />
      <DindingKiri x={x - 0.09} y={y + 0.56} z={1.13}><rect width=".18" height=".16" rx=".04" fill="#fff" opacity=".75" /></DindingKiri>
      <Balok x={x + 0.5} y={y + 0.14} z={0.83} l={0.34} d={0.46} t={0.12} w={WARNA.putih} />
      <Balok x={x - 0.78} y={y + 0.4} z={0.83} l={0.17} d={0.17} t={0.17} w={WARNA.oranye} />
    </g>
  );
});

function KotakPilih({ x, y, z, l, d, t }: { x: number; y: number; z: number; l: number; d: number; t: number }) {
  const s: Titik[] = [[x, y], [x + l, y], [x + l, y + d], [x, y + d]];
  return <path className="kotak-pilih" d={garis(...s.flatMap(([a, b], i): [Titik, Titik][] => { const [c, e] = s[(i + 1) % 4]; return [[[a, b, z + t], [c, e, z + t]], [[a, b, z], [a, b, z + t]]]; }))} />;
}

const lebarMeja = (id: string) => id === TOWER ? 2.9 : 1.9;

// Perjalanan mengantar hasil

interface Perjalanan { titik: XY[]; ke: number; balik: boolean; henti: number; tujuan: string }
interface Gerak { arah: Arah; bawa: boolean; diam: boolean }
interface Terbang { el: SVGPolygonElement; dari: [number, number, number]; ke: [number, number, number]; t: number }

export function DuniaKantor({ penghuni, terpilih, pilih, tepi, ref }: {
  penghuni: Penghuni[]; terpilih?: string; pilih: (id: string) => void; tepi: Tepi; ref: Ref<KendaliDunia>;
}) {
  const wadah = useRef<HTMLDivElement>(null), udara = useRef<SVGGElement>(null);
  const [ukuran, setUkuran] = useState({ l: 0, t: 0 });
  const [, gambarUlang] = useReducer((n: number) => n + 1, 0);
  const T = useMemo(() => tata(penghuni), [penghuni]);

  const mutlak = useRef({
    jalan: new Map<string, Perjalanan>(), antre: new Map<string, string[]>(), pos: new Map<string, XY>(), gerak: new Map<string, Gerak>(),
    badan: new Map<string, SVGGElement>(), label: new Map<string, HTMLElement>(), terbang: [] as Terbang[], bingkai: 0, lalu: 0, urut: "",
  }).current;

  useEffect(() => {
    const o = new ResizeObserver(([e]) => setUkuran({ l: e.contentRect.width, t: e.contentRect.height }));
    o.observe(wadah.current!);
    return () => { o.disconnect(); cancelAnimationFrame(mutlak.bingkai); };
  }, [mutlak]);

  // Skala mengikuti lebar layar, dan mengecil hanya jika kantornya tidak muat.
  const pandang = useMemo(() => {
    const titik = Object.values(T.letak).flatMap((a) => [P(a.x - 2.1, a.y + 2.4), P(a.x + 2.1, a.y + 2.4), P(a.x, a.y - 1.5, 3.4)]);
    const x = titik.map((p) => p[0]), y = titik.map((p) => p[1]);
    const [kiri, kanan, atas, bawah] = [Math.min(...x) - 20, Math.max(...x) + 20, Math.min(...y), Math.max(...y) + 10];
    const l = Math.max(120, ukuran.l - tepi.kiri - tepi.kanan), t = Math.max(120, ukuran.t - tepi.atas - tepi.bawah);
    const s = Math.min(Math.max(0.68, Math.min(1.2, 0.82 * Math.min(ukuran.l / 1440, ukuran.t / 800))), l / (kanan - kiri), t / (bawah - atas));
    return { s, x: tepi.kiri + l / 2 - ((kiri + kanan) / 2) * s, y: tepi.atas + t / 2 - ((atas + bawah) / 2) * s };
  }, [T, ukuran, tepi.atas, tepi.kanan, tepi.bawah, tepi.kiri]);
  const kini = useRef({ T, pandang });
  kini.current = { T, pandang };

  const tempat = (id: string): XY => mutlak.pos.get(id) ?? [kini.current.T.letak[id].x, kini.current.T.letak[id].y];
  const letakLabel = (id: string) => {
    const { pandang: v } = kini.current, [x, y] = P(...tempat(id), id === TOWER ? 3 : 2.75);
    return `translate(-50%,-100%) translate(${(v.x + x * v.s).toFixed(1)}px,${(v.y + y * v.s).toFixed(1)}px)`;
  };

  // Benda berdiri digambar dari yang paling jauh.
  const benda = () => Object.entries(kini.current.T.letak).flatMap(([id, a]) => {
    const [x, y] = tempat(id);
    return [{ k: `o:${id}`, d: x + y }, ...(a.meja ? [{ k: `m:${id}`, d: a.x + a.y + 1.1 }] : [])];
  }).sort((a, b) => a.d - b.d || a.k.localeCompare(b.k)).map((b) => b.k);

  const langkah = (id: string, j: Perjalanan, dt: number): boolean => {
    const p = tempat(id), g = mutlak.gerak.get(id)!, ubah = (x: Partial<Gerak>) => { mutlak.gerak.set(id, { ...mutlak.gerak.get(id)!, ...x }); gambarUlang(); };
    if (j.henti > 0) {
      j.henti -= dt;
      if (j.henti > 0) return true;
      Object.assign(j, { balik: true, ke: j.titik.length - 2 });
      ubah({ bawa: false, diam: false });
      return true;
    }
    const t = j.titik[j.ke], dx = t[0] - p[0], dy = t[1] - p[1], sisa = Math.hypot(dx, dy), maju = dt * 4.6;
    if (sisa > 0.01) {
      const arah: Arah = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "x" : "-x") : dy > 0 ? "y" : "-y";
      if (arah !== g.arah) ubah({ arah });
    }
    if (sisa > maju) { mutlak.pos.set(id, [p[0] + (dx / sisa) * maju, p[1] + (dy / sisa) * maju]); return true; }
    mutlak.pos.set(id, [...t]);
    if (!j.balik && j.ke === j.titik.length - 1) { j.henti = 0.6; ubah({ diam: true, arah: "-y" }); return true; }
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
      mutlak.badan.get(id)?.setAttribute("transform", `translate(${P(...tempat(id)).join()})`);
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
    const a = kini.current.T.letak[id], b = kini.current.T.letak[tujuan];
    if (!a?.meja || !b) return;
    // Lewat sela antar petak, lalu lorong di depan, sehingga tidak pernah menembus meja.
    const sela = a.x + (tujuan === TOWER || b.x < a.x ? -PETAK / 2 : PETAK / 2), titik: XY[] = [[a.x, a.y], [sela, a.y], [sela, lorong(a.baris)]];
    if (tujuan === TOWER) titik.push([2.7, lorong(a.baris)], [2.7, b.y + 2.5], [b.x, b.y + 2.5]);
    else titik.push([sela, lorong(b.baris)], [b.x, lorong(b.baris)], [b.x, b.y + 2.5]);
    mutlak.jalan.set(id, { titik, ke: 1, balik: false, henti: 0, tujuan });
    mutlak.pos.set(id, [a.x, a.y]);
    mutlak.gerak.set(id, { arah: "y", bawa: true, diam: false });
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
    const jenis = kunci[0], id = kunci.slice(2), p = orang[id], a = letak[id];
    if (jenis === "m") return <g key={kunci} className="bisa-klik" onClick={() => pilih(id)}><Meja x={a.x} y={a.y + 0.7} l={lebarMeja(id)} /></g>;
    if (!p) return null;
    const g = mutlak.gerak.get(id), [x, y] = P(...tempat(id)), ada = terpilih === id;
    const badan = (
      <g ref={(el) => { if (el) mutlak.badan.set(id, el); else mutlak.badan.delete(id); }} transform={`translate(${x},${y})`}>
        {(g || !a.meja) && <ellipse cx="6" cy="2" rx="20" ry="10" fill="#8f98cb" opacity=".26" />}
        <Orang gaya={p.gaya} tower={id === TOWER} status={p.status} arah={g?.arah ?? "y"} jalan={!!g && !g.diam} bawa={!!g?.bawa} />
      </g>
    );
    return (
      <g key={kunci} className="bisa-klik" onClick={() => pilih(id)}>
        {ada && !g && <ellipse cx={P(a.x, a.y + 0.7)[0]} cy={P(a.x, a.y + 0.7)[1]} rx="120" ry="62" fill="url(#sorot)" />}
        {badan}
        {ada && !g && <KotakPilih x={a.x - lebarMeja(id) / 2 - 0.15} y={a.y - 0.6} z={0} l={lebarMeja(id) + 0.3} d={a.meja ? 2.3 : 1.2} t={2.45} />}
      </g>
    );
  };

  return (
    <div className="dunia" ref={wadah}>
      <svg width="100%" height="100%" aria-hidden="true">
        <defs>
          <filter id="lembut" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="3.2" /></filter>
          <radialGradient id="sorot"><stop offset="0" style={{ stopColor: "var(--dasar)" }} stopOpacity=".28" /><stop offset="1" style={{ stopColor: "var(--dasar)" }} stopOpacity="0" /></radialGradient>
        </defs>
        {ukuran.l > 0 && (
          <g transform={`translate(${pandang.x.toFixed(1)},${pandang.y.toFixed(1)}) scale(${pandang.s.toFixed(4)})`}>
            <Bayangan meja={JSON.stringify(Object.entries(letak).flatMap(([id, a]) => a.meja ? [[a.x, a.y, lebarMeja(id)]] : []))} />
            {benda().map(gambar)}
            <g ref={udara} />
          </g>
        )}
      </svg>
      {ukuran.l > 0 && penghuni.map((p) => (
        <button key={p.id} className="label" aria-pressed={terpilih === p.id} onClick={() => pilih(p.id)}
          ref={(el) => { if (el) mutlak.label.set(p.id, el); else mutlak.label.delete(p.id); }} style={{ transform: letakLabel(p.id), zIndex: Math.round(100 + letak[p.id].x + letak[p.id].y) }}>
          <TitikStatus status={p.status} info={p.keterangan} proses={p.proses} /><b>{p.nama}</b>
        </button>
      ))}
    </div>
  );
}
