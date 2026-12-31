// Menambah agen, menjawab pertanyaan sistem, menyetujui definisi, dan melihat agen yang sudah ada.
import { useState, type ReactNode } from "react";
import { TOWER, type Agen, type AgenTampil, type InputAgen, type Keadaan, type OutputAgen, type Usulan } from "../bersama/tipe.ts";
import { baris, jam, ke, keteranganAgen, NAMA_STATUS, namaAgen, panggil, statusAgen, useAksi } from "./api.ts";
import { pilihGaya, Potret } from "./orang.tsx";
import { PilihRuangan } from "./Ruangan.tsx";

const ALAT_WEB = "pencarian web";

export function Isian({ label, bantu, children }: { label: string; bantu?: string; children: ReactNode }) {
  return <label className="isian"><span>{label}</span>{bantu && <small>{bantu}</small>}{children}</label>;
}

type InputForm = InputAgen & { kunci: number };
interface OutputForm { kunci: number; nama: string; bentuk: string; selesai: string; tindakan: string }
let kunci = 0;
const inputKosong = (): InputForm => ({ kunci: ++kunci, nama: "", bentuk: "", wajib: true, contoh: "" });
const outputKosong = (): OutputForm => ({ kunci: ++kunci, nama: "", bentuk: "", selesai: "", tindakan: "" });

export function FormAgen({ k, awal, selesai }: { k: Keadaan; awal?: Agen; selesai?: () => void }) {
  const [nama, setNama] = useState(awal?.nama ?? "");
  const [deskripsi, setDeskripsi] = useState(awal?.deskripsi ?? "");
  const [input, setInput] = useState<InputForm[]>(() => awal?.input.map((i) => ({ ...i, kunci: ++kunci })) ?? [inputKosong()]);
  const [kerja, setKerja] = useState(awal?.pekerjaan.join("\n") ?? "");
  const [output, setOutput] = useState<OutputForm[]>(() => awal?.output.map((o) => ({ kunci: ++kunci, nama: o.nama, bentuk: o.bentuk, selesai: o.selesai_jika.join("\n"), tindakan: o.tindakan_tambahan?.join("\n") ?? "" })) ?? [outputKosong()]);
  const [web, setWeb] = useState(!!awal?.alat?.includes(ALAT_WEB));
  const [larangan, setLarangan] = useState(awal?.larangan?.join("\n") ?? "");
  const [sibuk, jalankan] = useAksi();
  const ubahInput = (i: number, x: Partial<InputForm>) => setInput(input.map((v, n) => n === i ? { ...v, ...x } : v));
  const ubahOutput = (i: number, x: Partial<OutputForm>) => setOutput(output.map((v, n) => n === i ? { ...v, ...x } : v));

  const kirim = () => jalankan(async () => {
    const isi: Omit<Agen, "id" | "status"> & { id?: string } = {
      ...(awal ? { id: awal.id } : {}), nama: nama.trim(), deskripsi: deskripsi.trim(),
      input: input.map(({ nama, bentuk, wajib, contoh }) => ({ nama: nama.trim(), bentuk: bentuk.trim(), wajib, ...(contoh?.trim() ? { contoh: contoh.trim() } : {}) })),
      pekerjaan: baris(kerja),
      output: output.map((o): OutputAgen => ({ nama: o.nama.trim(), bentuk: o.bentuk.trim(), selesai_jika: baris(o.selesai), tindakan_tambahan: baris(o.tindakan) })),
      alat: [...(awal?.alat ?? []).filter((a) => a !== ALAT_WEB), ...(web ? [ALAT_WEB] : [])],
      larangan: baris(larangan), asumsi: awal?.asumsi ?? [],
    };
    const { id } = await panggil<{ id: string }>("POST", "agen", isi);
    selesai?.();
    ke("agen", id);
  });

  return (
    <form className="isi-panel" onSubmit={(e) => { e.preventDefault(); void kirim(); }}>
      <h1>{awal ? `Ubah ${awal.nama}` : "Tambah agen"}</h1>
      <Isian label="Nama"><input required maxLength={60} value={nama} onChange={(e) => setNama(e.target.value)} /></Isian>
      <Isian label="Deskripsi" bantu="Untuk apa agen ini ada, dan kapan dipakai.">
        <textarea required rows={3} maxLength={1024} value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} />
      </Isian>

      <fieldset>
        <legend>Input yang diterima</legend>
        {input.map((x, i) => (
          <div className="butir" key={x.kunci}>
            <div className="dua">
              <Isian label="Nama input"><input required value={x.nama} placeholder="misalnya: laporan mingguan" onChange={(e) => ubahInput(i, { nama: e.target.value })} /></Isian>
              <Isian label="Bentuk"><input required value={x.bentuk} placeholder="misalnya: teks atau PDF" onChange={(e) => ubahInput(i, { bentuk: e.target.value })} /></Isian>
            </div>
            <Isian label="Contoh (opsional)"><input value={x.contoh ?? ""} onChange={(e) => ubahInput(i, { contoh: e.target.value })} /></Isian>
            <div className="baris-alat">
              <label className="centang"><input type="checkbox" checked={x.wajib} onChange={(e) => ubahInput(i, { wajib: e.target.checked })} /> Wajib ada</label>
              {input.length > 1 && <button type="button" className="polos" onClick={() => setInput(input.filter((_, n) => n !== i))}>Hapus input</button>}
            </div>
          </div>
        ))}
        <button type="button" className="tepi" onClick={() => setInput([...input, inputKosong()])}>Tambah input</button>
      </fieldset>

      <Isian label="Pekerjaan" bantu="Apa yang dilakukan pada input. Satu langkah per baris.">
        <textarea required rows={5} value={kerja} onChange={(e) => setKerja(e.target.value)} />
      </Isian>

      <fieldset>
        <legend>Output yang dihasilkan</legend>
        {output.map((x, i) => (
          <div className="butir" key={x.kunci}>
            <div className="dua">
              <Isian label="Nama output"><input required value={x.nama} onChange={(e) => ubahOutput(i, { nama: e.target.value })} /></Isian>
              <Isian label="Bentuk"><input required value={x.bentuk} placeholder="misalnya: dokumen atau tabel" onChange={(e) => ubahOutput(i, { bentuk: e.target.value })} /></Isian>
            </div>
            <Isian label="Dianggap selesai jika" bantu="Satu kriteria per baris."><textarea required rows={2} value={x.selesai} onChange={(e) => ubahOutput(i, { selesai: e.target.value })} /></Isian>
            {output.length > 1 && <div className="baris-alat"><button type="button" className="polos" onClick={() => setOutput(output.filter((_, n) => n !== i))}>Hapus output</button></div>}
          </div>
        ))}
        <button type="button" className="tepi" onClick={() => setOutput([...output, outputKosong()])}>Tambah output</button>
      </fieldset>

      <fieldset>
        <legend>Alat</legend>
        <label className="centang"><input type="checkbox" checked={web} onChange={(e) => setWeb(e.target.checked)} /> Boleh mencari di web</label>
        <small>Tanpa ini, agen hanya membaca input yang diterimanya.</small>
      </fieldset>
      <Isian label="Larangan (opsional)" bantu="Satu per baris. Larangan kantor tetap berlaku."><textarea rows={2} value={larangan} onChange={(e) => setLarangan(e.target.value)} /></Isian>

      <div className="kaki">
        <button className="tombol" disabled={sibuk}>{sibuk ? "Mengirim" : "Periksa definisi"}</button>
        {selesai && <button type="button" className="polos" onClick={selesai}>Batal</button>}
      </div>
      <small>Claude membaca definisi ini dan bertanya balik jika ada yang belum jelas. {k.agen.length > 1 ? "" : "Agen baru belum bekerja sampai dihubungkan di Graph."}</small>
    </form>
  );
}

function Pertanyaan({ id, u }: { id: string; u: Usulan }) {
  const [jawaban, setJawaban] = useState<Record<string, string>>(() => Object.fromEntries(u.pertanyaan.map((q) => [q.id, q.saran && q.pilihan.includes(q.saran) ? q.saran : ""])));
  const [sendiri, setSendiri] = useState<Record<string, boolean>>({});
  const [sibuk, jalankan] = useAksi();
  const atur = (q: string, v: string) => setJawaban((j) => ({ ...j, [q]: v }));
  return (
    <form onSubmit={(e) => { e.preventDefault(); void jalankan(() => panggil("POST", `agen/${id}/jawab`, { jawaban })); }}>
      <h2>Ada yang perlu diperjelas</h2>
      {u.pertanyaan.map((q) => (
        <fieldset key={q.id} className="tanya">
          <legend>{q.pertanyaan}</legend>
          {q.pilihan.map((p) => (
            <label className="centang" key={p}>
              <input type="radio" name={q.id} checked={!sendiri[q.id] && jawaban[q.id] === p} onChange={() => { setSendiri({ ...sendiri, [q.id]: false }); atur(q.id, p); }} />
              <span>{p}{p === q.saran && <i> (saran)</i>}</span>
            </label>
          ))}
          <label className="centang">
            <input type="radio" name={q.id} checked={!!sendiri[q.id] || !q.pilihan.length} onChange={() => { setSendiri({ ...sendiri, [q.id]: true }); atur(q.id, ""); }} />
            <span>Jawaban lain</span>
          </label>
          {(sendiri[q.id] || !q.pilihan.length) && <textarea required rows={2} aria-label={`Jawaban untuk: ${q.pertanyaan}`} value={jawaban[q.id]} onChange={(e) => atur(q.id, e.target.value)} />}
        </fieldset>
      ))}
      <div className="kaki"><button className="tombol" disabled={sibuk || u.pertanyaan.some((q) => !jawaban[q.id]?.trim())}>Kirim jawaban</button></div>
    </form>
  );
}

function Persetujuan({ id, u, lama }: { id: string; u: Usulan; lama: Agen | null }) {
  const [asumsi, setAsumsi] = useState((u.definisi.asumsi ?? []).join("\n"));
  const [sibuk, jalankan] = useAksi();
  return (
    <section>
      <h2>Periksa sebelum disetujui</h2>
      {lama && <p>Versi lama tetap dipakai sampai perubahan ini disetujui.</p>}
      <Definisi a={u.definisi} tanpaAsumsi />
      <Isian label="Asumsi" bantu="Hal yang belum kamu sebut dan diisi Claude. Ubah atau hapus yang tidak sesuai, satu per baris.">
        <textarea rows={Math.max(3, baris(asumsi).length + 2)} value={asumsi} onChange={(e) => setAsumsi(e.target.value)} />
      </Isian>
      <div className="kaki"><button className="tombol" disabled={sibuk} onClick={() => jalankan(() => panggil("POST", `agen/${id}/setujui`, { asumsi: baris(asumsi) }))}>Setujui definisi</button></div>
    </section>
  );
}

const Daftar = ({ x, urut }: { x: string[]; urut?: boolean }) => urut ? <ol>{x.map((i) => <li key={i}>{i}</li>)}</ol> : <ul>{x.map((i) => <li key={i}>{i}</li>)}</ul>;

function Definisi({ a, tanpaAsumsi }: { a: Agen; tanpaAsumsi?: boolean }) {
  return (
    <div className="definisi">
      <p>{a.deskripsi}</p>
      <h3>Input</h3>
      <ul>{a.input.map((i) => <li key={i.nama}><b>{i.nama}</b>, {i.bentuk}{i.wajib ? "" : " (opsional)"}{i.contoh && <small>Contoh: {i.contoh}</small>}</li>)}</ul>
      <h3>Pekerjaan</h3><Daftar x={a.pekerjaan} urut />
      <h3>Output</h3>
      <ul>{a.output.map((o) => <li key={o.nama}><b>{o.nama}</b>, {o.bentuk}{o.selesai_jika.map((s) => <small key={s}>Selesai jika: {s}</small>)}{o.tindakan_tambahan?.map((s) => <small key={s}>Tindakan tambahan: {s}</small>)}</li>)}</ul>
      {!!a.alat?.length && <><h3>Alat</h3><Daftar x={a.alat} /></>}
      {!!a.larangan?.length && <><h3>Larangan</h3><Daftar x={a.larangan} /></>}
      {!tanpaAsumsi && !!a.asumsi?.length && <><h3>Asumsi</h3><Daftar x={a.asumsi} /></>}
    </div>
  );
}

export function DetailAgen({ k, id }: { k: Keadaan; id: string }) {
  const [ubah, setUbah] = useState(false);
  const [sibuk, jalankan] = useAksi();
  const a: AgenTampil | undefined = k.agen.find((x) => x.id === id);
  if (!a) return <div className="isi-panel"><h1>Agen tidak ditemukan</h1><p>Mungkin sudah dihapus.</p></div>;
  const u = a.usulan;
  if (ubah || u?.tahap === "draf") {
    return (
      <>
        {u?.galat && !ubah && <p className="galat">{u.galat}</p>}
        <FormAgen k={k} awal={u?.definisi ?? a.agen!} selesai={() => setUbah(false)} />
        {u && !ubah && <div className="isi-panel"><button className="polos bahaya" disabled={sibuk} onClick={() => jalankan(async () => { await panggil("DELETE", `agen/${id}/usulan`); if (!a.agen) ke(); })}>Buang draf ini</button></div>}
      </>
    );
  }

  const status = statusAgen(k)[id] ?? "menganggur";
  const laporan = k.pekerjaan.flatMap((p) => p.laporan.filter((l) => l.agen === id).map((l) => ({ p, l }))).sort((x, y) => y.l.waktu.localeCompare(x.l.waktu)).slice(0, 6);
  const graph = k.graph.filter((g) => g.graph.node.some((n) => n.agen === id));
  const catatan = k.catatan.filter((c) => c.agen === id && c.status === "aktif");
  const buang = () => { if (confirm(`Hapus ${namaAgen(k, id)}? Definisinya tidak bisa dikembalikan.`)) void jalankan(async () => { await panggil("DELETE", `agen/${id}`); ke(); }); };

  return (
    <div className="isi-panel">
      <header className="kepala-agen">
        <Potret gaya={pilihGaya(k.agen.map((x) => x.id))[id]} tower={id === TOWER} />
        <h1>{namaAgen(k, id)}</h1>
        <span className="pil" data-status={status}>{keteranganAgen(a) || NAMA_STATUS[status]}</span>
      </header>

      {u?.galat && <p className="galat">{u.galat}</p>}
      {u?.tahap === "diperiksa" && <p role="status">Claude sedang membaca definisi ini. Pertanyaannya, jika ada, muncul di sini.</p>}
      {u?.tahap === "perlu_jawaban" && <Pertanyaan key={u.pertanyaan.map((q) => q.pertanyaan).join()} id={id} u={u} />}
      {u?.tahap === "menunggu_persetujuan" && <Persetujuan key={JSON.stringify(u.definisi)} id={id} u={u} lama={a.agen} />}
      {u && u.tahap !== "diperiksa" && (
        <div className="kaki">
          <button className="polos" onClick={() => setUbah(true)}>Ubah sendiri isiannya</button>
          <button className="polos bahaya" disabled={sibuk} onClick={() => jalankan(async () => { await panggil("DELETE", `agen/${id}/usulan`); if (!a.agen) ke(); })}>{a.agen ? "Buang perubahan" : "Buang agen ini"}</button>
        </div>
      )}

      {!u && a.agen?.status === "belum_terhubung" && (
        <p className="catat">Agen ini belum menerima apa pun. Hubungkan dengan agen lain di <a href="#/graph">Graph</a> agar bisa bekerja.</p>
      )}
      {id !== TOWER && <PilihRuangan k={k} id={id} />}
      {id === TOWER && <p>Atasan tertinggi kantor. Menerima permintaanmu, menyusun rencana untuk disetujui, memantau laporan semua agen, dan memvalidasi hasil jika graph mengarah kepadanya.</p>}
      {!u && a.agen && <Definisi a={a.agen} />}

      {!!graph.length && <><h2>Dipakai di graph</h2><ul>{graph.map((g) => <li key={g.graph.id}><a href={`#/graph/${g.graph.id}`}>{g.graph.nama}</a></li>)}</ul></>}
      {id === TOWER ? <RingkasanTower k={k} /> : !!laporan.length && (
        <><h2>Laporan terakhir</h2>
          <ul className="laporan">{laporan.map(({ p, l }) => <li key={p.id + l.langkah}><a href={`#/pekerjaan/${p.id}`}>{p.rencana?.nama ?? "Pekerjaan"}</a><small>{jam(l.waktu)}</small><p>{l.ringkasan}</p></li>)}</ul></>
      )}
      {!!catatan.length && <><h2>Pelajaran yang diingat</h2><Daftar x={catatan.map((c) => c.perbaikan)} /></>}

      {a.skill && <details><summary>SKILL.md</summary><pre>{a.skill}</pre></details>}
      {!u && a.agen && (
        <div className="kaki">
          <button className="tepi" onClick={() => setUbah(true)}>Ubah definisi</button>
          <button className="polos" disabled={sibuk} onClick={() => jalankan(() => panggil("POST", `agen/${id}/aktif`, { aktif: a.agen!.status === "nonaktif" }))}>{a.agen.status === "nonaktif" ? "Aktifkan lagi" : "Nonaktifkan"}</button>
          {!graph.length && <button className="polos bahaya" disabled={sibuk} onClick={buang}>Hapus</button>}
        </div>
      )}
    </div>
  );
}

/** Semua laporan yang masuk ke Archon, dari semua agen. */
function RingkasanTower({ k }: { k: Keadaan }) {
  const semua = k.pekerjaan.flatMap((p) => p.laporan.map((l) => ({ p, l }))).sort((a, b) => b.l.waktu.localeCompare(a.l.waktu)).slice(0, 12);
  return (
    <><h2>Laporan yang masuk</h2>
      {!semua.length && <p>Belum ada laporan. Laporan agen muncul di sini setelah pekerjaan pertama berjalan.</p>}
      <ul className="laporan">{semua.map(({ p, l }) => (
        <li key={p.id + l.langkah}><b>{namaAgen(k, l.agen)}</b><small>{l.status === "selesai" ? "" : `${NAMA_STATUS[l.status]}, `}{jam(l.waktu)}, <a href={`#/pekerjaan/${p.id}`}>{p.rencana?.nama ?? "pekerjaan"}</a></small><p>{l.ringkasan}</p></li>
      ))}</ul></>
  );
}
