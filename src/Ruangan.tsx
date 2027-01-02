// Membuat ruangan, mengatur isinya, dan memindahkan satu agen.
import { useState } from "react";
import { NAMA_RUANGAN_MAKS } from "../bersama/ruangan.ts";
import { TOWER, type Keadaan, type Ruangan } from "../bersama/tipe.ts";
import { Isian } from "./Agen.tsx";
import { beriTahu, ke, namaAgen, panggil, useAksi } from "./api.ts";

export function FormRuangan({ k, awal }: { k: Keadaan; awal?: Ruangan }) {
  const [nama, setNama] = useState(awal?.nama ?? "");
  const [isi, setIsi] = useState<string[]>(awal?.agen ?? []);
  const [sibuk, jalankan] = useAksi();
  const agen = k.agen.filter((a) => a.id !== TOWER);

  const simpan = () => jalankan(async () => {
    if (awal) await panggil("PUT", `ruangan/${awal.id}`, { nama, agen: isi });
    else ke("ruangan", (await panggil<{ id: string }>("POST", "ruangan", { nama, agen: isi })).id);
    beriTahu("Ruangan disimpan.");
  });
  const hapus = () => {
    if (confirm(`Hapus ruangan ${awal!.nama}? Agennya kembali ke area terbuka.`)) void jalankan(async () => { await panggil("DELETE", `ruangan/${awal!.id}`); ke(); });
  };

  return (
    <form className="isi-panel" onSubmit={(e) => { e.preventDefault(); void simpan(); }}>
      <h1>{awal ? awal.nama : "Buat ruangan"}</h1>
      <p>Ruangan mengelompokkan agen di Denah. Alur kerjanya tetap mengikuti graph.</p>
      <Isian label="Nama ruangan"><input required maxLength={NAMA_RUANGAN_MAKS} value={nama} placeholder="misalnya: Tim QA" onChange={(e) => setNama(e.target.value)} /></Isian>
      <fieldset className="pilih-agen">
        <legend>Agen di ruangan ini</legend>
        {!agen.length && <p className="kosong">Belum ada agen. Ruangan ini bisa diisi nanti.</p>}
        {agen.map((a) => {
          const asal = k.ruangan.find((r) => r.id !== awal?.id && r.agen.includes(a.id));
          return (
            <label className="centang" key={a.id}>
              <input type="checkbox" checked={isi.includes(a.id)} onChange={(e) => setIsi(e.target.checked ? [...isi, a.id] : isi.filter((x) => x !== a.id))} />
              <span>{namaAgen(k, a.id)}{asal && <small>{isi.includes(a.id) ? "Pindah dari" : "Sekarang di"} {asal.nama}</small>}</span>
            </label>
          );
        })}
      </fieldset>
      <div className="kaki">
        <button className="tombol" disabled={sibuk}>{awal ? "Simpan" : "Buat ruangan"}</button>
        {awal && <button type="button" className="polos bahaya" disabled={sibuk} onClick={hapus}>Hapus ruangan</button>}
      </div>
    </form>
  );
}

export function DetailRuangan({ k, id }: { k: Keadaan; id: string }) {
  const r = k.ruangan.find((x) => x.id === id);
  if (!r) return <div className="isi-panel"><h1>Ruangan tidak ditemukan</h1><p>Mungkin sudah dihapus.</p></div>;
  return <FormRuangan key={JSON.stringify(r)} k={k} awal={r} />;
}

export function PilihRuangan({ k, id }: { k: Keadaan; id: string }) {
  const [sibuk, jalankan] = useAksi();
  const kini = k.ruangan.find((r) => r.agen.includes(id));
  if (!k.ruangan.length) return <p><a href="#/ruangan-baru">Buat ruangan</a> untuk mengelompokkan agen di Denah.</p>;
  return (
    <div className="pilih-ruangan"><Isian label="Ruangan">
      <select disabled={sibuk} value={kini?.id ?? ""} onChange={(e) => { const ruangan = e.target.value || null; void jalankan(() => panggil("PUT", `agen/${id}/ruangan`, { ruangan })); }}>
        <option value="">Area terbuka</option>
        {k.ruangan.map((r) => <option key={r.id} value={r.id}>{r.nama}</option>)}
      </select>
    </Isian>
      <span className="kaki">{kini && <a href={`#/ruangan/${kini.id}`}>Atur {kini.nama}</a>}<a href="#/ruangan-baru">Buat ruangan baru</a></span>
    </div>
  );
}
