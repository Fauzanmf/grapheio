// Larangan kantor, catatan perbaikan, model, dan aturan dasar yang dibaca semua agen.
import { useEffect, useRef, useState } from "react";
import type { Catatan, Keadaan, Model } from "../bersama/tipe.ts";
import { namaAgen, panggil, useAksi } from "./api.ts";
import { pakaiWarna, pilihMode, useMode, WARNA_AWAL, type Mode } from "./tema.ts";

const MODEL: Record<Model, string> = {
  haiku: "Haiku, paling cepat dan paling hemat kuota",
  sonnet: "Sonnet, seimbang",
  opus: "Opus, paling teliti dan paling banyak memakai kuota",
};

const PILIHAN: [string, string][] = [["Biru", WARNA_AWAL], ["Toska", "#0f9a8a"], ["Hijau", "#2f9e4f"], ["Oranye", "#ea7317"], ["Merah", "#dc3f4d"], ["Merah muda", "#dd4f97"], ["Ungu", "#7b52d9"], ["Abu tua", "#4a5268"]];

const MODE: [Mode, string][] = [["sistem", "Ikuti sistem"], ["terang", "Terang"], ["gelap", "Gelap"]];

/** Mode terang atau gelap, dan warna dasar. Warna langsung terlihat saat dipilih, lalu disimpan setelah berhenti digeser. */
export function PilihTampilan({ warna }: { warna: string }) {
  const [w, setW] = useState(warna), mode = useMode();
  const [, jalankan] = useAksi();
  const tunda = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => setW(warna), [warna]);
  const pilih = (x: string) => {
    setW(x);
    pakaiWarna(x);
    clearTimeout(tunda.current);
    tunda.current = setTimeout(() => void jalankan(() => panggil("PUT", "setelan", { warna: x })), 350);
  };
  return (
    <div className="pilih-warna">
      <b>Mode</b>
      <div className="saklar" role="group" aria-label="Mode">{MODE.map(([m, nama]) => <button type="button" key={m} aria-pressed={mode === m} onClick={() => pilihMode(m)}>{nama}</button>)}</div>
      <b>Warna dasar</b>
      <div className="deret-warna">{PILIHAN.map(([nama, x]) => <button type="button" key={x} style={{ background: x }} title={nama} aria-label={nama} aria-pressed={w === x} onClick={() => pilih(x)} />)}</div>
      <label>Warna lain <input type="color" value={w} onChange={(e) => pilih(e.target.value)} /></label>
    </div>
  );
}

export function HalamanAturan({ k }: { k: Keadaan }) {
  const [baru, setBaru] = useState("");
  const [sibuk, jalankan] = useAksi();
  const simpan = (larangan: string[]) => jalankan(() => panggil("PUT", "setelan", { larangan }));
  const namaGraph = (id: string) => id === "semua" ? "semua graph" : k.graph.find((g) => g.graph.id === id)?.graph.nama ?? id;
  const Butir = ({ c }: { c: Catatan }) => (
    <li>
      <b>{c.perbaikan}</b>
      <small>{namaAgen(k, c.agen)}, {namaGraph(c.graph)}, {c.tanggal}</small>
      <p>{c.masalah}</p>
      <div className="baris-alat">
        <button className="polos" disabled={sibuk} onClick={() => jalankan(() => panggil("PUT", `catatan/${c.id}`, { status: c.status === "aktif" ? "diarsipkan" : "aktif" }))}>{c.status === "aktif" ? "Arsipkan" : "Pakai lagi"}</button>
        <button className="polos bahaya" disabled={sibuk} onClick={() => { if (confirm("Hapus catatan ini? Agen tidak akan mengingatnya lagi.")) void jalankan(() => panggil("DELETE", `catatan/${c.id}`)); }}>Hapus</button>
      </div>
    </li>
  );
  const aktif = k.catatan.filter((c) => c.status === "aktif"), arsip = k.catatan.filter((c) => c.status !== "aktif");
  return (
    <main className="halaman">
      <section>
        <h1>Larangan kantor</h1>
        <p>Berlaku untuk semua agen. Agen dan graph bisa menambah larangan sendiri, tetapi tidak bisa melonggarkan yang di sini.</p>
        {k.laranganKantor.length ? <ul className="daftar-larangan">{k.laranganKantor.map((l, i) => <li key={l + i}><span>{l}</span><button className="polos bahaya" disabled={sibuk} onClick={() => simpan(k.laranganKantor.filter((_, n) => n !== i))}>Hapus</button></li>)}</ul> : <p className="kosong">Belum ada larangan.</p>}
        <form className="tambah" onSubmit={(e) => { e.preventDefault(); void simpan([...k.laranganKantor, baru]).then((ok) => ok && setBaru("")); }}>
          <input aria-label="Larangan baru" placeholder="Jangan [tindakan] pada [data atau keadaan]. Jika diperlukan, tanya pengguna." value={baru} onChange={(e) => setBaru(e.target.value)} />
          <button className="tombol" disabled={sibuk || !baru.trim()}>Tambah</button>
        </form>
      </section>
      <section>
        <h2>Pelajaran yang diingat</h2>
        <p>Dicatat ketika hasil dikembalikan atau kamu mengoreksinya, lalu dibaca agen sebelum pekerjaan serupa.</p>
        {aktif.length ? <ul className="laporan">{aktif.map((c) => <Butir key={c.id} c={c} />)}</ul> : <p className="kosong">Belum ada pelajaran.</p>}
        {!!arsip.length && <details><summary>Diarsipkan ({arsip.length})</summary><ul className="laporan">{arsip.map((c) => <Butir key={c.id} c={c} />)}</ul></details>}
      </section>
      <section>
        <h2>Tampilan</h2>
        <PilihTampilan warna={k.warna} />
      </section>
      <section>
        <h2>Model Claude</h2>
        <p>Dipakai semua agen lewat akun Claude yang masuk di komputer ini.</p>
        <fieldset className="tanya"><legend className="tersembunyi">Model Claude</legend>
          {(Object.keys(MODEL) as Model[]).map((m) => <label className="centang" key={m}><input type="radio" name="model" checked={k.model === m} disabled={sibuk} onChange={() => jalankan(() => panggil("PUT", "setelan", { model: m }))} /><span>{MODEL[m]}</span></label>)}
        </fieldset>
      </section>
      <section>
        <h2>Aturan dasar</h2>
        <details><summary>Baca ATURAN-DASAR.md</summary><pre>{k.aturan}</pre></details>
      </section>
    </main>
  );
}
