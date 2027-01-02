// Kamera Denah: seret untuk bergeser, roda atau cubit untuk memperbesar, dan tombol papan ketik.
// Posisi dasarnya selalu pas layar; gerakan pengguna disimpan sebagai selisih dari situ, jadi tetap masuk akal saat layar atau isi kantor berubah.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { Pandang, Persegi, Titik2 } from "./muat.ts";

export const SKALA_MAKS = 3;
/** Gambar tidak bisa digeser sampai hilang: sebanyak ini, dalam piksel, selalu tersisa di layar. */
const SISA = 120;

/** `pandang` baru dengan skala `s`, dengan titik layar (px, py) tetap di tempatnya. */
export function perbesar(p: Pandang, s: number, px: number, py: number): Pandang {
  const r = s / p.s;
  return { s, x: px - (px - p.x) * r, y: py - (py - p.y) * r };
}
/** Menjaga skala dalam batas dan gambar tetap terlihat. `isi`: batas gambar pada skala 1. */
export function batasi(p: Pandang, dasar: Pandang, isi: Persegi, l: number, t: number): Pandang {
  const s = Math.min(SKALA_MAKS, Math.max(Math.min(0.35, dasar.s * 0.7), p.s)), q = s === p.s ? p : perbesar(p, s, l / 2, t / 2);
  const jepit = (v: number, a: number, b: number) => Math.min(Math.max(v, Math.min(a, b)), Math.max(a, b));
  return { s, x: jepit(q.x, SISA - isi.kanan * s, l - SISA - isi.kiri * s), y: jepit(q.y, SISA - isi.bawah * s, t - SISA - isi.atas * s) };
}

const PAS = { z: 1, x: 0, y: 0 };

export function useKamera(wadah: RefObject<HTMLDivElement | null>, dasar: Pandang, isi: Persegi, l: number, t: number) {
  const [geser, setGeser] = useState(PAS), [antara, setAntara] = useState<Pandang | null>(null), [menyeret, setMenyeret] = useState(false);
  const diubah = geser !== PAS;
  const tuju = diubah ? batasi({ s: dasar.s * geser.z, x: dasar.x * geser.z + geser.x, y: dasar.y * geser.z + geser.y }, dasar, isi, l, t) : dasar;
  const kini = useRef({ dasar, isi, l, t, tuju });
  Object.assign(kini.current, { dasar, isi, l, t, tuju });
  const langsung = useRef(true), terakhir = useRef(tuju), bingkai = useRef(0), dibuka = useRef(performance.now());

  // Perpindahan yang tidak berasal dari jari atau tetikus (panel dibuka, tombol ditekan) dibuat halus.
  const kunci = `${tuju.s},${tuju.x},${tuju.y}`;
  useLayoutEffect(() => {
    const dari = terakhir.current, seketika = langsung.current || !l || performance.now() - dibuka.current < 1000 || matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (l) langsung.current = false;
    cancelAnimationFrame(bingkai.current);
    if (seketika) { terakhir.current = tuju; setAntara(null); return; }
    const mulai = performance.now();
    setAntara(dari);
    const maju = () => {
      const u = Math.min(1, (performance.now() - mulai) / 320), e = 1 - (1 - u) ** 3;
      const p = { s: dari.s + (tuju.s - dari.s) * e, x: dari.x + (tuju.x - dari.x) * e, y: dari.y + (tuju.y - dari.y) * e };
      terakhir.current = p;
      setAntara(u < 1 ? p : null);
      if (u < 1) bingkai.current = requestAnimationFrame(maju);
    };
    bingkai.current = requestAnimationFrame(maju);
  }, [kunci]);
  useEffect(() => () => cancelAnimationFrame(bingkai.current), []);

  const atur = (f: (p: Pandang) => Pandang, seketika: boolean) => {
    const k = kini.current, p = batasi(f(seketika ? terakhir.current : k.tuju), k.dasar, k.isi, k.l, k.t), z = p.s / k.dasar.s;
    langsung.current = seketika;
    // Beberapa peristiwa bisa datang dalam satu bingkai, jadi acuannya diperbarui sekarang juga.
    k.tuju = p;
    if (seketika) terakhir.current = p;
    setGeser({ z, x: p.x - k.dasar.x * z, y: p.y - k.dasar.y * z });
  };
  const aksi = useRef({
    zoom: (kali: number) => atur((p) => perbesar(p, p.s * kali, kini.current.l / 2, kini.current.t / 2), false),
    geser: (x: number, y: number) => atur((p) => ({ ...p, x: p.x + x, y: p.y + y }), false),
    pas: () => { langsung.current = false; setGeser(PAS); },
    /** Membawa satu titik gambar ke titik layar tertentu tanpa mengubah skala. */
    keTitik: ([gx, gy]: Titik2, [x, y]: Titik2) => atur((p) => ({ s: p.s, x: x - gx * p.s, y: y - gy * p.s }), false),
  }).current;

  useEffect(() => {
    const el = wadah.current!, jari = new Map<number, Titik2>();
    let awal: Titik2 | null = null, bergerak = false, abaikanKlik = false;
    const di = (e: { clientX: number; clientY: number }): Titik2 => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const ukur = () => { const [a, b] = [...jari.values()]; return b ? { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1 } : { x: a[0], y: a[1], d: 0 }; };

    const roda = (e: WheelEvent) => {
      e.preventDefault();
      const [x, y] = di(e), n = e.deltaY * (e.deltaMode ? 20 : 1);
      // Cubitan di trackpad datang sebagai roda dengan ctrlKey dan nilainya kecil.
      atur((p) => perbesar(p, Math.min(SKALA_MAKS, p.s * Math.exp(-Math.max(-120, Math.min(120, n)) * (e.ctrlKey ? 0.01 : 0.002))), x, y), true);
    };
    const turun = (e: PointerEvent) => {
      if (e.button || (e.target as Element).closest(".kendali-kamera")) return;
      if (!jari.size) { awal = di(e); bergerak = false; abaikanKlik = false; }
      jari.set(e.pointerId, di(e));
    };
    const jalan = (e: PointerEvent) => {
      if (!jari.has(e.pointerId)) return;
      if (e.pointerType === "mouse" && !e.buttons) { lepas(e); return; }
      const lama = ukur(), kiniDi = di(e);
      if (!bergerak) {
        if (jari.size < 2 && Math.hypot(kiniDi[0] - awal![0], kiniDi[1] - awal![1]) < 5) return;
        bergerak = abaikanKlik = true;
        setMenyeret(true);
      }
      if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
      jari.set(e.pointerId, kiniDi);
      const baru = ukur();
      atur((p) => {
        const q = { ...p, x: p.x + baru.x - lama.x, y: p.y + baru.y - lama.y };
        return lama.d && baru.d ? perbesar(q, Math.min(SKALA_MAKS, q.s * baru.d / lama.d), baru.x, baru.y) : q;
      }, true);
    };
    const lepas = (e: PointerEvent) => { if (jari.delete(e.pointerId) && !jari.size) { bergerak = false; setMenyeret(false); } };
    // Melepas seretan di atas agen tidak boleh dianggap memilih agen itu.
    const klik = (e: MouseEvent) => { if (abaikanKlik && e.detail) { e.stopPropagation(); e.preventDefault(); } abaikanKlik = false; };
    const tombol = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.("input, textarea, select, dialog, [popover], .panel, .daftar-kartu")) return;
      const f = ({ "+": () => aksi.zoom(1.25), "=": () => aksi.zoom(1.25), "-": () => aksi.zoom(0.8), "0": aksi.pas, ArrowLeft: () => aksi.geser(80, 0), ArrowRight: () => aksi.geser(-80, 0), ArrowUp: () => aksi.geser(0, 80), ArrowDown: () => aksi.geser(0, -80) } as Record<string, () => void>)[e.key];
      if (f) { e.preventDefault(); f(); }
    };
    el.addEventListener("wheel", roda, { passive: false });
    el.addEventListener("pointerdown", turun);
    el.addEventListener("pointermove", jalan);
    el.addEventListener("pointerup", lepas);
    el.addEventListener("pointercancel", lepas);
    el.addEventListener("click", klik, true);
    addEventListener("keydown", tombol);
    return () => {
      el.removeEventListener("wheel", roda);
      el.removeEventListener("pointerdown", turun);
      el.removeEventListener("pointermove", jalan);
      el.removeEventListener("pointerup", lepas);
      el.removeEventListener("pointercancel", lepas);
      el.removeEventListener("click", klik, true);
      removeEventListener("keydown", tombol);
    };
  }, []);

  return { pandang: antara ?? tuju, diubah, menyeret, aksi };
}

/** Tepi gambar di luar layar yang ikut digambar, sebagai bagian dari ukuran layar, supaya geseran pendek tidak menyingkap bagian kosong. */
export const LEBIH = 0.35;
/**
 * Menggambar ulang seluruh SVG terlalu berat untuk tiap bingkai. Selama kamera bergerak, gambar terakhir digeser dan diskalakan sebagai satu lapisan;
 * gambar yang tajam dibuat lagi setelah kamera diam, atau lebih awal bila tepinya mulai terlihat.
 */
export function useGambarMatang(pandang: Pandang, l: number, t: number, menyeret: boolean) {
  const [m, setM] = useState({ matang: pandang, l, t }), biaya = useRef(0), selesai = useRef(0);
  // Ukuran layar berubah (termasuk dari nol saat pertama dibuka): langsung gambar ulang, jangan menskalakan gambar lama.
  const basi = m.l !== l || m.t !== t, matang = basi ? pandang : m.matang;
  if (basi) setM({ matang: pandang, l, t });
  const r = pandang.s / matang.s, x = pandang.x - matang.x * r, y = pandang.y - matang.y * r, sama = r === 1 && !x && !y;
  useEffect(() => {
    if (sama) return;
    const tersingkap = r > 2.5 || x > l * LEBIH * r || y > t * LEBIH * r || x + l * (1 + LEBIH) * r < l || y + t * (1 + LEBIH) * r < t;
    if (menyeret && !tersingkap) return;
    // Di komputer yang lambat jedanya lebih panjang, supaya gambar ulang tidak menyela gerakan yang belum selesai.
    const jeda = Math.min(700, Math.max(130, biaya.current * 3));
    const id = setTimeout(() => {
      const mulai = performance.now();
      setM({ matang: pandang, l, t });
      requestAnimationFrame(() => requestAnimationFrame(() => { selesai.current = performance.now(); biaya.current = selesai.current - mulai; }));
    }, tersingkap ? Math.max(0, jeda - (performance.now() - selesai.current)) : jeda);
    return () => clearTimeout(id);
  }, [pandang.s, pandang.x, pandang.y, sama, l, t, menyeret]);
  return { matang, lapisan: sama ? "none" : `translate(${x}px,${y}px) scale(${r})` };
}
