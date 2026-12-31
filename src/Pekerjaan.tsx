// Memberi tugas ke Archon, menyetujui rencana, mengikuti jalannya, dan membaca hasil.
import { useEffect, useRef, useState } from "react";
import type { Keadaan, PekerjaanTampil, Tertahan } from "../bersama/tipe.ts";
import { Isian } from "./Agen.tsx";
import { butuhKamu, jam, ke, NAMA_STATUS, NAMA_TAHAP, namaAgen, namaNode, panggil, urutNode, useAksi } from "./api.ts";

export function KotakTugas({ k }: { k: Keadaan }) {
  const [teks, setTeks] = useState("");
  const [berkas, setBerkas] = useState<{ id: string; nama: string }[]>([]);
  const [graph, setGraph] = useState("");
  const [seret, setSeret] = useState(false);
  const [sibuk, jalankan] = useAksi();
  const pilihBerkas = useRef<HTMLInputElement>(null);
  const siap = k.graph.filter((g) => g.tersimpan && !g.adaDraf && !g.salah.length);
  const unggah = (f: FileList | null) => jalankan(async () => {
    for (const x of f ?? []) {
      const b = await panggil<{ id: string; nama: string }>("POST", `berkas?nama=${encodeURIComponent(x.name)}`, x);
      setBerkas((lama) => [...lama, b]);
    }
  });
  const kirim = () => jalankan(async () => {
    const { id } = await panggil<{ id: string }>("POST", "pekerjaan", { permintaan: teks, berkas: berkas.map((b) => b.id), graph });
    setTeks(""); setBerkas([]);
    ke("pekerjaan", id);
  });
  return (
    <form className="kotak-tugas" data-seret={seret || undefined}
      onSubmit={(e) => { e.preventDefault(); void kirim(); }}
      onDragOver={(e) => { e.preventDefault(); setSeret(true); }} onDragLeave={() => setSeret(false)}
      onDrop={(e) => { e.preventDefault(); setSeret(false); void unggah(e.dataTransfer.files); }}>
      <textarea rows={2} aria-label="Tugas untuk Archon" placeholder="Beri tugas ke Archon" value={teks} onChange={(e) => setTeks(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && teks.trim() && !sibuk) { e.preventDefault(); void kirim(); } }} />
      {!!berkas.length && <ul className="lampiran">{berkas.map((b) => <li key={b.id}>{b.nama}<button type="button" className="polos" aria-label={`Lepas ${b.nama}`} onClick={() => setBerkas(berkas.filter((x) => x.id !== b.id))}>Lepas</button></li>)}</ul>}
      <div className="baris-alat">
        <input ref={pilihBerkas} type="file" multiple hidden onChange={(e) => { void unggah(e.target.files).then(() => { e.target.value = ""; }); }} />
        <button type="button" className="tepi" disabled={sibuk} onClick={() => pilihBerkas.current?.click()}>Lampirkan</button>
        <select aria-label="Alur kerja" value={graph} onChange={(e) => setGraph(e.target.value)}>
          <option value="">Alur dipilih Archon</option>
          {siap.map((g) => <option key={g.graph.id} value={g.graph.id}>{g.graph.nama}</option>)}
        </select>
        <button className="tombol" disabled={sibuk || (!teks.trim() && !berkas.length)}>Kirim</button>
      </div>
    </form>
  );
}

/** Langkah pekerjaan yang sedang berjalan, menurut urutan graph. */
export function Pelacakan({ k, p }: { k: Keadaan; p: PekerjaanTampil }) {
  return (
    <a className="kartu pelacakan" href={`#/pekerjaan/${p.id}`}>
      <header><b>{p.rencana!.nama}</b><small data-mendesak={butuhKamu(p) || undefined}>{p.tahap === "berjalan" && p.tertahan.length ? "Butuh keputusanmu" : NAMA_TAHAP[p.tahap]}</small></header>
      <ol>{urutNode(p.rencana!.graph).filter((n) => n.agen).map((n) => {
        const s = p.status[n.id] ?? "menganggur";
        return <li key={n.id} data-status={s}><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" />{s === "selesai" ? <path d="m6.5 10.2 2.4 2.4 4.6-5" /> : <circle className="inti" cx="10" cy="10" r="3" />}</svg><b>{namaAgen(k, n.agen)}</b><small>{s === "menganggur" ? "Belum mulai" : NAMA_STATUS[s]}</small></li>;
      })}</ol>
    </a>
  );
}

export function DaftarPekerjaan({ k }: { k: Keadaan }) {
  return (
    <div className="isi-panel">
      <h1>Pekerjaan</h1>
      {!k.pekerjaan.length && <p>Belum ada pekerjaan. <a href="#/">Beri tugas pertama</a> ke Archon, lalu setujui rencananya.</p>}
      <ul className="daftar">
        {k.pekerjaan.map((p) => (
          <li key={p.id}><a href={`#/pekerjaan/${p.id}`}>
            <b>{p.rencana?.nama || p.permintaan.slice(0, 80) || p.berkas.join(", ")}</b>
            <small data-mendesak={butuhKamu(p) || undefined}>{p.tahap === "berjalan" && p.tertahan.length ? "Butuh keputusanmu" : NAMA_TAHAP[p.tahap]}</small>
            <small>{jam(p.dibuat)}</small>
          </a></li>
        ))}
      </ul>
    </div>
  );
}

// Berkas hasil

function bacaCsv(t: string): string[][] {
  const hasil: string[][] = [[]];
  let sel = "", kutip = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (kutip) { if (c === '"') { if (t[i + 1] === '"') { sel += '"'; i++; } else kutip = false; } else sel += c; }
    else if (c === '"') kutip = true;
    else if (c === ",") { hasil.at(-1)!.push(sel); sel = ""; }
    else if (c === "\n") { hasil.at(-1)!.push(sel.replace(/\r$/, "")); hasil.push([]); sel = ""; }
    else sel += c;
  }
  hasil.at(-1)!.push(sel);
  return hasil.filter((b) => b.some((x) => x.trim()));
}

function LihatBerkas({ url, nama, tutup }: { url: string; nama: string; tutup: () => void }) {
  const d = useRef<HTMLDialogElement>(null);
  const [isi, setIsi] = useState<string | null>(null);
  const gambar = /\.(png|jpe?g|gif|webp)$/i.test(nama), pdf = /\.pdf$/i.test(nama);
  useEffect(() => { d.current?.showModal(); }, []);
  useEffect(() => { if (!gambar && !pdf) fetch(url).then((r) => r.ok ? r.text() : Promise.reject()).then(setIsi, () => setIsi("Berkas ini tidak bisa dibuka.")); }, [url, gambar, pdf]);
  const tabel = isi !== null && nama.endsWith(".csv") ? bacaCsv(isi) : null;
  return (
    <dialog ref={d} className="lihat" onClose={tutup}>
      <header><h2>{nama}</h2><a className="tepi" href={`${url}&unduh`}>Unduh</a><button className="polos" onClick={() => d.current?.close()}>Tutup</button></header>
      <div className="lihat-isi" tabIndex={0}>
        {gambar ? <img src={url} alt={nama} /> : pdf ? <p>PDF dibuka dengan mengunduhnya.</p> : isi === null ? <p>Membuka berkas</p>
          : tabel ? <table><thead><tr>{tabel[0]?.map((x, i) => <th key={i}>{x}</th>)}</tr></thead><tbody>{tabel.slice(1).map((b, i) => <tr key={i}>{b.map((x, j) => <td key={j}>{x}</td>)}</tr>)}</tbody></table>
          : <pre>{isi}</pre>}
      </div>
    </dialog>
  );
}

function Hasil({ id, hasil }: { id: string; hasil: Record<string, string[]> }) {
  const [buka, setBuka] = useState<string | null>(null);
  const url = (f: string) => `/api/pekerjaan/${id}/berkas?path=${encodeURIComponent(f)}`;
  return (
    <>
      <ul className="hasil">{Object.entries(hasil).flatMap(([nama, isi]) => isi.map((f) => (
        <li key={nama + f}><button className="tautan" onClick={() => setBuka(f)}>{nama}</button> <a href={`${url(f)}&unduh`}>Unduh {f.split(".").at(-1)}</a></li>
      )))}</ul>
      {buka && <LihatBerkas url={url(buka)} nama={buka.split("/").at(-1)!} tutup={() => setBuka(null)} />}
    </>
  );
}

// Rincian satu pekerjaan

function Balasan({ id, label, tombol, wajib, lain }: { id: string; label: string; tombol: string; wajib?: boolean; lain?: React.ReactNode }) {
  const [t, setT] = useState("");
  const [sibuk, jalankan] = useAksi();
  return (
    <form onSubmit={(e) => { e.preventDefault(); void jalankan(() => panggil("POST", `pekerjaan/${id}/balas`, { pesan: t })); }}>
      <Isian label={label}><textarea rows={3} value={t} onChange={(e) => setT(e.target.value)} /></Isian>
      <div className="kaki">{lain}<button className={lain ? "tepi" : "tombol"} disabled={sibuk || (wajib && !t.trim())}>{tombol}</button></div>
    </form>
  );
}

function Rencana({ k, p }: { k: Keadaan; p: PekerjaanTampil }) {
  const r = p.rencana!, menunggu = p.tahap === "menunggu_persetujuan";
  const [sibuk, jalankan] = useAksi();
  const isi = (
    <>
      <p>{r.hasil}</p>
      <ol className="langkah">{r.langkah.map((l, i) => <li key={i}><b>{l.agen}</b> {l.kerja}<small>Menghasilkan {l.output}</small></li>)}</ol>
      <dl>
        <dt>Jalur</dt><dd>{r.jalur === "graph" ? <a href={`#/graph/${r.graph.id}`}>{r.graph.nama}</a> : "Arahan langsung, hanya untuk pekerjaan ini"}</dd>
        <dt>Tindakan ke luar, berbiaya, atau tidak bisa dibatalkan</dt><dd>{r.tindakan.length ? <ul>{r.tindakan.map((x) => <li key={x}>{x}</li>)}</ul> : "Tidak ada"}</dd>
        {!!r.asumsi.length && <><dt>Asumsi</dt><dd><ul>{r.asumsi.map((x) => <li key={x}>{x}</li>)}</ul></dd></>}
        {!!r.perbaikan.length && <><dt>Pelajaran yang dipakai</dt><dd><ul>{r.perbaikan.map((x) => <li key={x}>{x}</li>)}</ul></dd></>}
      </dl>
    </>
  );
  if (!menunggu) return <details><summary>Rencana yang disetujui</summary>{isi}</details>;
  const agen = new Set(r.graph.node.flatMap((n) => n.agen ?? [])).size;
  return (
    <section>
      <h2>Rencana</h2>
      {isi}
      <p><small>{agen} agen akan bekerja memakai kuota akun Claude di komputer ini, model {k.model}.</small></p>
      <Balasan key={JSON.stringify(r)} id={p.id} label="Yang perlu diubah" tombol="Minta perubahan" wajib
        lain={<button type="button" className="tombol" disabled={sibuk} onClick={() => jalankan(() => panggil("POST", `pekerjaan/${p.id}/setujui`))}>Setujui dan mulai</button>} />
    </section>
  );
}

function Keputusan({ k, p, t }: { k: Keadaan; p: PekerjaanTampil; t: Tertahan }) {
  const [teks, setTeks] = useState("");
  const [sibuk, jalankan] = useAksi();
  const kirim = (x: object) => jalankan(() => panggil("POST", `pekerjaan/${p.id}/putuskan`, { node: t.node, ...x }));
  const keluar = p.rencana!.graph.sambungan.filter((s) => s.dari === t.node);
  const cabang = t.sebab === "tanpa_syarat" || t.sebab === "putaran_habis";
  return (
    <section className="keputusan">
      <h2>{namaNode(k, p, t.node)} butuh keputusanmu</h2>
      <p>{t.alasan}</p>
      {cabang ? (
        <>
          <p>Pilih kelanjutannya:</p>
          <div className="pilihan">
            {t.sambungan && <button className="tepi" disabled={sibuk} onClick={() => kirim({ sambungan: t.sambungan, tambahPutaran: true })}>Izinkan satu putaran lagi ke {namaNode(k, p, keluar.find((s) => s.id === t.sambungan)!.ke)}</button>}
            {keluar.filter((s) => s.id !== t.sambungan && !(t.sebab === "putaran_habis" && s.putaran_maks)).map((s) => (
              <button key={s.id} className="tepi" disabled={sibuk} onClick={() => kirim({ sambungan: s.id })}>Lanjut ke {namaNode(k, p, s.ke)}: {s.nama}</button>
            ))}
          </div>
        </>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void kirim({ keterangan: teks }); }}>
          <Isian label={t.sebab === "gagal" ? "Keterangan tambahan (opsional)" : "Jawabanmu"}><textarea rows={3} value={teks} onChange={(e) => setTeks(e.target.value)} /></Isian>
          <div className="kaki"><button className="tombol" disabled={sibuk || (t.sebab !== "gagal" && !teks.trim())}>{t.sebab === "gagal" ? "Coba lagi" : "Kirim jawaban"}</button></div>
        </form>
      )}
    </section>
  );
}

function Koreksi({ k, p }: { k: Keadaan; p: PekerjaanTampil }) {
  const node = [...new Set(p.laporan.map((l) => l.node))];
  const pembuat = [...p.laporan].reverse().find((l) => Object.keys(l.hasil).some((h) => p.hasil?.[h]))?.node ?? node[0];
  const [tujuan, setTujuan] = useState(pembuat);
  const [teks, setTeks] = useState("");
  const [sibuk, jalankan] = useAksi();
  return (
    <details className="koreksi"><summary>Koreksi hasil ini</summary>
      <form onSubmit={(e) => { e.preventDefault(); void jalankan(() => panggil("POST", `pekerjaan/${p.id}/koreksi`, { node: tujuan, pesan: teks })); }}>
        <Isian label="Dikerjakan ulang oleh"><select value={tujuan} onChange={(e) => setTujuan(e.target.value)}>{node.map((n) => <option key={n} value={n}>{namaNode(k, p, n)}</option>)}</select></Isian>
        <Isian label="Yang perlu diperbaiki" bantu="Agen sesudahnya ikut memeriksa ulang, dan pelajarannya dicatat."><textarea required rows={3} value={teks} onChange={(e) => setTeks(e.target.value)} /></Isian>
        <div className="kaki"><button className="tombol" disabled={sibuk || !teks.trim()}>Kirim koreksi</button></div>
      </form>
    </details>
  );
}

export function DetailPekerjaan({ k, id }: { k: Keadaan; id: string }) {
  const p = k.pekerjaan.find((x) => x.id === id);
  const [sibuk, jalankan] = useAksi();
  if (!p) return <div className="isi-panel"><h1>Pekerjaan tidak ditemukan</h1><p>Mungkin sudah dihapus. <a href="#/pekerjaan">Lihat semua pekerjaan</a></p></div>;
  const samb = (i: string) => p.rencana?.graph.sambungan.find((s) => s.id === i);
  const kerja = p.rencana && p.tahap === "berjalan" ? p.rencana.graph.node.filter((n) => n.agen && ["bekerja", "merevisi"].includes(p.status[n.id])) : [];
  const hidup = ["merencanakan", "berjalan", "terhenti", "menunggu_persetujuan", "perlu_jawaban"].includes(p.tahap);
  const penutup = p.laporan.at(-1), asumsi = penutup?.asumsi ?? [];
  return (
    <div className="isi-panel">
      <h1>{p.rencana?.nama || "Pekerjaan baru"}</h1>
      <p className="status"><span className="pil" data-status={butuhKamu(p) ? "menunggu_pengguna" : p.tahap === "selesai" ? "selesai" : p.tahap === "dibatalkan" ? "menganggur" : "bekerja"}>{p.tahap === "berjalan" && p.tertahan.length ? "Butuh keputusanmu" : NAMA_TAHAP[p.tahap]}</span></p>
      <p className="permintaan">{p.permintaan}</p>
      {!!p.berkas.length && <Hasil id={id} hasil={Object.fromEntries(p.berkas.map((b) => [b, [`masuk/${b}`]]))} />}
      {p.galat && <p className="galat">{p.galat}</p>}

      {p.tahap === "merencanakan" && <p role="status">Archon sedang membaca permintaanmu dan menyusun rencana. Pekerjaan belum dimulai sampai kamu menyetujuinya.</p>}
      {p.tahap === "perlu_jawaban" && <section><h2>Archon bertanya</h2><ul>{p.pertanyaan.map((q) => <li key={q}>{q}</li>)}</ul><Balasan key={p.pertanyaan.join()} id={id} label="Jawabanmu" tombol="Kirim jawaban" wajib /></section>}
      {p.tahap === "gagal" && <Balasan id={id} label="Keterangan tambahan (opsional)" tombol="Coba lagi" />}
      {p.tahap === "terhenti" && <section><p>Aplikasi ditutup saat pekerjaan ini berjalan. Hasil yang sudah jadi masih ada.</p><div className="kaki"><button className="tombol" disabled={sibuk} onClick={() => jalankan(() => panggil("POST", `pekerjaan/${id}/teruskan`))}>Lanjutkan</button></div></section>}

      {p.tertahan.map((t) => p.tahap === "berjalan" && <Keputusan key={t.node + t.alasan} k={k} p={p} t={t} />)}
      {p.hasil && p.tahap === "selesai" && (
        <section className="jadi"><h2>Hasil</h2><Hasil id={id} hasil={p.hasil} />
          {penutup && <p>{penutup.ringkasan}</p>}
          {!!asumsi.length && <details><summary>{asumsi.length} asumsi yang dipakai</summary><ul>{asumsi.map((a) => <li key={a}>{a}</li>)}</ul></details>}
          <Koreksi k={k} p={p} /></section>
      )}

      {p.rencana && <Rencana k={k} p={p} />}

      {(!!p.laporan.length || !!kerja.length) && (
        <section><h2>Jalannya pekerjaan</h2>
          <ol className="laporan">
            {p.laporan.map((l) => (
              <li key={l.langkah + l.waktu}><b>{namaAgen(k, l.agen)}</b><small>{l.status !== "selesai" && `${NAMA_STATUS[l.status]}, `}{jam(l.waktu)}</small>
                <p>{l.ringkasan}</p>
                {!!l.kendala && <p><small>Kendala: {l.kendala}</small></p>}
                {!!l.asumsi?.length && <details><summary>{l.asumsi.length} asumsi</summary><ul>{l.asumsi.map((a) => <li key={a}>{a}</li>)}</ul></details>}
                {l.sambungan_dipilih.map((i) => samb(i)).map((s) => s && <p key={s.id}><small>{s.putaran_maks ? "Dikembalikan" : "Diteruskan"} ke {namaNode(k, p, s.ke)}: {s.nama}</small></p>)}
                <Hasil id={id} hasil={l.hasil} /></li>
            ))}
            {kerja.map((n) => <li key={`kini-${n.id}`} role="status"><b>{namaAgen(k, n.agen)}</b><small>{NAMA_STATUS[p.status[n.id]]}</small></li>)}
          </ol>
        </section>
      )}

      <div className="kaki">
        {hidup && <button className="polos bahaya" disabled={sibuk} onClick={() => { if (p.tahap !== "berjalan" || confirm("Hentikan pekerjaan ini? Agen yang sedang bekerja langsung berhenti.")) void jalankan(() => panggil("POST", `pekerjaan/${id}/batalkan`)); }}>Hentikan pekerjaan</button>}
        {!hidup && <button className="polos bahaya" disabled={sibuk} onClick={() => { if (confirm("Hapus pekerjaan ini beserta semua berkas hasilnya? Ini tidak bisa dibatalkan.")) void jalankan(async () => { await panggil("DELETE", `pekerjaan/${id}`); ke("pekerjaan"); }); }}>Hapus pekerjaan</button>}
      </div>
    </div>
  );
}
