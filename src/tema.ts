// Mode terang atau gelap, dan warna tema yang diturunkan dari satu warna dasar.
import { useSyncExternalStore } from "react";

export type Mode = "sistem" | "terang" | "gelap";
export const WARNA_AWAL = "#2e63ea";
/** Warna kartu di tiap mode. Harus sama dengan --putih di gaya.css. */
export const PERMUKAAN = { terang: "#ffffff", gelap: "#191d2b" };

const urai = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export function campur(a: string, b: string, t: number) {
  const p = urai(a), q = urai(b);
  return `#${p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}
const terang = (h: string) => urai(h).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
export const kontras = (a: string, b: string) => { const [p, q] = [terang(a), terang(b)].sort((x, y) => y - x); return (p + 0.05) / (q + 0.05); };
/** Menggeser warna ke arah `ke` sampai terbaca di atas `latar` (kontras 4,5 banding 1). */
function terbaca(w: string, latar: string, ke: string) {
  let h = w;
  for (let t = 0.04; kontras(h, latar) < 4.6 && t <= 1; t += 0.04) h = campur(w, ke, t);
  return h;
}

/** Seluruh warna tema dari satu warna dasar. Tulisan di atas `utama` selalu memakai warna permukaan. */
export function turunan(w: string, gelap: boolean) {
  const latar = gelap ? PERMUKAAN.gelap : PERMUKAAN.terang, ke = gelap ? "#ffffff" : "#000000";
  const muda = campur(w, latar, gelap ? 0.78 : 0.9), utama = terbaca(w, latar, ke);
  return { dasar: w, "dasar-tua": campur(w, "#000000", 0.24), utama, "utama-tua": terbaca(campur(utama, ke, 0.18), muda, ke), "utama-muda": muda };
}

// Pilihan mode disimpan di perangkat ini. index.html membacanya lebih dulu supaya halaman tidak berkedip putih.
let warnaKini = WARNA_AWAL, pilihan: Mode = "sistem";
const pendengar = new Set<() => void>();
const sistemGelap = () => matchMedia("(prefers-color-scheme: dark)");
const pasang = () => {
  const gelap = pilihan === "gelap" || (pilihan === "sistem" && sistemGelap().matches), akar = document.documentElement;
  akar.dataset.mode = gelap ? "gelap" : "terang";
  for (const [k, v] of Object.entries(turunan(warnaKini, gelap))) akar.style.setProperty(`--${k}`, v);
};
if (typeof document !== "undefined") {
  try { const m = localStorage.getItem("mode"); if (m === "terang" || m === "gelap") pilihan = m; } catch { /* penyimpanan diblokir: ikuti sistem */ }
  sistemGelap().addEventListener("change", pasang);
  pasang();
}

export function pakaiWarna(w: string) { warnaKini = w; pasang(); }
export function pilihMode(m: Mode) {
  pilihan = m;
  try { localStorage.setItem("mode", m); } catch { /* tetap berlaku sampai halaman ditutup */ }
  pasang();
  pendengar.forEach((f) => f());
}
export const useMode = () => useSyncExternalStore((f) => { pendengar.add(f); return () => pendengar.delete(f); }, () => pilihan);
