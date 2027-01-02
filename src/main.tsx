import "@fontsource-variable/inter/index.css";
import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { TOWER, type Keadaan, type StatusKerja } from "../bersama/tipe.ts";
import { DetailAgen, FormAgen } from "./Agen.tsx";
import { HalamanAturan, PilihTampilan } from "./Aturan.tsx";
import { DuniaKantor, TitikStatus, type KendaliDunia, type Penghuni, type Tepi } from "./Dunia.tsx";
import { LayarKunci } from "./Kunci.tsx";
import { pakaiWarna } from "./tema.ts";
import { pilihGaya, Potret } from "./orang.tsx";
import "./gaya.css";
import { DaftarPekerjaan, DetailPekerjaan, KotakTugas, Pelacakan } from "./Pekerjaan.tsx";
import { DetailRuangan, FormRuangan } from "./Ruangan.tsx";
import { butuhKamu, ke, keteranganAgen, NAMA_STATUS, NAMA_TAHAP, statusAgen, urutNode, useJalur, panggil, useAksi, useKeadaan, usePesan } from "./api.ts";

const HalamanGraph = lazy(() => import("./Graph.tsx"));

/** Urutan meja mengikuti alur graph: dari yang paling dekat dengan Input. */
function urutanAgen(k: Keadaan) {
  const graf = [...k.graph.filter((g) => g.tersimpan).map((g) => g.graph), ...k.pekerjaan.filter((p) => p.tahap === "berjalan" && p.rencana?.jalur === "arahan_langsung").map((p) => p.rencana!.graph)];
  return [...new Set(graf.flatMap((g) => urutNode(g).flatMap((n) => n.agen ?? [])))];
}

/** Daftar agen atau pekerjaan di pojok kanan bawah, supaya semuanya bisa dibuka tanpa mencari di gambar. */
function KartuDaftar({ k, penghuni }: { k: Keadaan; penghuni: Penghuni[] }) {
  const [tab, setTab] = useState<"agen" | "pekerjaan">("agen");
  const kelompok = [
    { id: TOWER, nama: "", isi: penghuni.filter((p) => p.id === TOWER) },
    { id: "", nama: "Area terbuka", isi: penghuni.filter((p) => p.id !== TOWER && !k.ruangan.some((r) => r.agen.includes(p.id))) },
    ...k.ruangan.map((r) => ({ id: r.id, nama: r.nama, isi: penghuni.filter((p) => r.agen.includes(p.id)) })),
  ];
  return (
    <section className="kartu daftar-kartu" data-halang aria-label="Daftar kantor">
      <div className="saklar" role="group" aria-label="Isi daftar">
        <button aria-pressed={tab === "agen"} onClick={() => setTab("agen")}>Agen <i>{penghuni.length}</i></button>
        <button aria-pressed={tab === "pekerjaan"} onClick={() => setTab("pekerjaan")}>Pekerjaan <i>{k.pekerjaan.length}</i></button>
      </div>
      <ul>
        {tab === "agen" ? kelompok.flatMap((g) => [
          ...(k.ruangan.length && g.nama && (g.id || g.isi.length) ? [<li key={`r:${g.id}`} className="judul-ruangan">{g.id ? <a href={`#/ruangan/${g.id}`}><b>{g.nama}</b><i>{g.isi.length || "Kosong"}</i></a> : <span>{g.nama}</span>}</li>] : []),
          ...g.isi.map((p) => (
            <li key={p.id}><a href={`#/agen/${p.id}`}><Potret gaya={p.gaya} tower={p.id === TOWER} /><TitikStatus status={p.status} info={p.keterangan} proses={p.proses} /><b>{p.nama}</b></a></li>
          )),
        ]) : k.pekerjaan.map((p) => (
          <li key={p.id}><a href={`#/pekerjaan/${p.id}`}><b>{p.rencana?.nama || p.permintaan.slice(0, 80) || p.berkas.join(", ")}</b><span className="pil" data-status={statusPekerjaan(p)}>{NAMA_TAHAP[p.tahap]}</span></a></li>
        ))}
        {tab === "pekerjaan" && !k.pekerjaan.length && <li className="kosong">Belum ada pekerjaan. Beri tugas ke Archon untuk memulai.</li>}
      </ul>
      {tab === "agen" && <a className="tepi" href="#/ruangan-baru">Buat ruangan</a>}
    </section>
  );
}
const statusPekerjaan = (p: Keadaan["pekerjaan"][number]): StatusKerja => butuhKamu(p) ? "menunggu_pengguna" : p.tahap === "selesai" ? "selesai" : p.tahap === "dibatalkan" ? "menganggur" : "bekerja";

function useLebar() {
  const [l, setL] = useState(innerWidth);
  useEffect(() => { const f = () => setL(innerWidth); addEventListener("resize", f); return () => removeEventListener("resize", f); }, []);
  return l;
}

function Aplikasi() {
  const dunia = useRef<KendaliDunia>(null);
  const { k, putus, terkunci } = useKeadaan((p) => dunia.current?.serah(p.dari, p.ke));
  const [bagian = "", id] = useJalur();
  const pesan = usePesan();
  const [mengunci, aksiKunci] = useAksi();
  const [luas, setLuas] = useState(false);
  const lebar = useLebar();

  const warna = k?.warna;
  useLayoutEffect(() => { if (warna) pakaiWarna(warna); }, [warna]);

  const isi = useMemo(() => {
    if (!k) return null;
    const status = statusAgen(k), urutan = urutanAgen(k);
    const gaya = pilihGaya(k.agen.map((a) => a.id));
    const tempat = (x: string) => { const i = urutan.indexOf(x); return i < 0 ? 999 : i; };
    const penghuni: Penghuni[] = [...k.agen].sort((a, b) => tempat(a.id) - tempat(b.id)).map((a) => {
      const s = status[a.id] ?? "menganggur", ket = keteranganAgen(a);
      return {
        id: a.id, gaya: gaya[a.id], nama: a.bawaan ? "Archon" : a.agen?.nama ?? a.usulan!.definisi.nama, status: s,
        keterangan: s === "menganggur" || a.usulan ? ket || NAMA_STATUS[s] : NAMA_STATUS[s],
        proses: s === "bekerja" || s === "merevisi" || a.usulan?.tahap === "diperiksa",
        terhubung: a.bawaan || a.agen?.status === "aktif",
      };
    });
    return { penghuni };
  }, [k]);

  if (terkunci) return <LayarKunci />;
  if (!k || !isi) return <p className="memuat">{putus ? "Server Grapheio tidak menjawab. Buka lagi lewat Buka Kantor.command." : "Membuka Grapheio"}</p>;

  const perlu = k.pekerjaan.filter(butuhKamu).length;
  const halaman = bagian === "graph" || bagian === "aturan" ? bagian : "kantor";
  const panel = bagian === "agen-baru" ? <FormAgen k={k} />
    : bagian === "ruangan-baru" ? <FormRuangan key="baru" k={k} />
    : bagian === "ruangan" && id ? <DetailRuangan key={id} k={k} id={id} />
    : bagian === "agen" && id ? <DetailAgen key={id} k={k} id={id} />
    : bagian === "pekerjaan" && id ? <DetailPekerjaan key={id} k={k} id={id} />
    : bagian === "pekerjaan" ? <DaftarPekerjaan k={k} /> : null;

  const lacak = k.pekerjaan.find((p) => p.rencana && (p.tahap === "berjalan" || p.tahap === "terhenti"));
  const tepi: Tepi = lebar <= 900 ? { atas: panel ? 34 : 84, kanan: 16, bawah: panel ? 6 : 20, kiri: 16 }
    : { atas: 84, kanan: panel ? (luas ? Math.min(820, lebar * 0.62) : 440) + 40 : 20, bawah: 20, kiri: 20 };

  return (
    <div className="aplikasi" data-halaman={halaman}>
      <header className="atas">
        <a className="merek" href="#/" aria-label="Grapheio, halaman utama"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 21 7 12 12 3 7Z" style={{ fill: "color-mix(in srgb, var(--dasar), #fff 35%)" }} /><path d="M3 7 12 12V22L3 17Z" style={{ fill: "var(--dasar)" }} /><path d="M21 7 12 12V22L21 17Z" style={{ fill: "var(--dasar-tua)" }} /></svg><span>Grapheio</span></a>
        <nav aria-label="Utama">
          <a href="#/" aria-current={halaman === "kantor" && bagian !== "pekerjaan" ? "page" : undefined}>Denah</a>
          <a href="#/pekerjaan" aria-current={bagian === "pekerjaan" ? "page" : undefined}>Pekerjaan{perlu > 0 && <em aria-label={`${perlu} butuh kamu`}>{perlu}</em>}</a>
          <a href="#/graph" aria-current={halaman === "graph" ? "page" : undefined}>Graph</a>
          <a href="#/aturan" aria-current={halaman === "aturan" ? "page" : undefined}>Aturan</a>
        </nav>
        <span className="sambungan" data-putus={putus || undefined}>{putus ? "Terputus" : "Tersambung"}</span>
        <button className="tepi tombol-warna" popoverTarget="pilih-warna"><span className="contoh-warna" />Tampilan</button>
        <div id="pilih-warna" className="kartu" popover="auto"><PilihTampilan warna={k.warna} /></div>
        {k.berkunci && <button className="tepi tombol-kunci" disabled={mengunci} onClick={() => aksiKunci(async () => { await panggil("DELETE", "kunci"); location.reload(); })}>Kunci</button>}
        {halaman === "kantor" && !panel && <a className="tombol" href="#/agen-baru">Tambah agen</a>}
      </header>

      {halaman === "kantor" && (
        <main className="kantor" data-panel={panel ? (luas ? "luas" : "ada") : undefined}>
          <DuniaKantor ref={dunia} penghuni={isi.penghuni} ruangan={k.ruangan} terpilih={bagian === "agen" ? id : undefined} ruanganTerpilih={bagian === "ruangan" ? id : undefined}
            pilih={(x) => ke("agen", x)} pilihRuangan={(x) => ke("ruangan", x)} tepi={tepi} />
          {!panel && (
            <>
              <div className="kiri-bawah" data-halang>{lacak && <Pelacakan k={k} p={lacak} />}<KotakTugas k={k} /></div>
              <KartuDaftar k={k} penghuni={isi.penghuni} />
            </>
          )}
          {panel && (
            <aside className="panel" aria-label="Rincian">
              <div className="panel-alat">
                <button className="polos" onClick={() => setLuas(!luas)} aria-pressed={luas}>{luas ? "Sempitkan" : "Lebarkan"}</button>
                <button className="polos" onClick={() => ke()}>Tutup</button>
              </div>
              {panel}
            </aside>
          )}
        </main>
      )}
      {halaman === "graph" && <Suspense fallback={<p className="memuat">Membuka editor graph</p>}><HalamanGraph k={k} id={id} /></Suspense>}
      {halaman === "aturan" && <HalamanAturan k={k} />}

      {(pesan || putus) && <p className="pesan" role="status">{pesan?.teks ?? "Sambungan ke server kantor terputus. Mencoba lagi."}</p>}
    </div>
  );
}

createRoot(document.getElementById("akar")!).render(<Aplikasi />);
