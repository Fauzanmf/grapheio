import { useState } from "react";
import { panggil } from "./api.ts";

/** Layar masuk. Kuncinya diperiksa server, tidak disimpan di halaman. */
export function LayarKunci() {
  const [kunci, setKunci] = useState(""), [galat, setGalat] = useState(""), [sibuk, setSibuk] = useState(false);
  const masuk = async () => {
    setSibuk(true); setGalat("");
    try { await panggil("POST", "kunci", { kunci }); location.reload(); }
    catch (e) { setGalat((e as Error).message); setSibuk(false); }
  };
  return (
    <main className="layar-kunci">
      <form className="kartu" onSubmit={(e) => { e.preventDefault(); void masuk(); }}>
        <h1>Grapheio terkunci</h1>
        <label htmlFor="kunci">Kunci kantor</label>
        <input id="kunci" type="password" autoComplete="current-password" autoFocus required value={kunci} onChange={(e) => setKunci(e.target.value)} aria-describedby="ket-kunci" aria-invalid={!!galat || undefined} />
        <p id="ket-kunci" role={galat ? "alert" : undefined}>{galat || "Kuncinya ada di berkas .env, pada GRAPHEIO_KUNCI."}</p>
        <button className="tombol" disabled={sibuk}>{sibuk ? "Membuka" : "Buka kantor"}</button>
      </form>
    </main>
  );
}
