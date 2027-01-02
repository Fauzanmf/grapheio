// Server lokal kantor. Hanya mendengar di komputer ini (127.0.0.1).
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { basename, extname, join, normalize } from "node:path";
import { promisify } from "node:util";
import { periksa } from "../bersama/periksa.ts";
import { NAMA_RUANGAN_MAKS, pindahkan } from "../bersama/ruangan.ts";
import { jadiId, TOWER, type Catatan, type Graph, type Keadaan, type Letak, type Model, type Peristiwa } from "../bersama/tipe.ts";
import * as agen from "./agen.ts";
import { bacaKunci, pasangKunci } from "./kunci.ts";
import * as pekerjaan from "./pekerjaan.ts";
import * as simpanan from "./simpanan.ts";
import { Tolak } from "./simpanan.ts";

const PORT = Number(process.env.PORT ?? 4700);
const DEV = process.argv.includes("--dev");
const AKAR = join(import.meta.dirname, "..");
const DIST = join(AKAR, "dist");
const kunci = pasangKunci(bacaKunci(join(AKAR, ".env")), PORT);
const BATAS_UNGGAH = 25 * 1024 * 1024;
const TERBACA = new Set([".txt", ".md", ".csv", ".tsv", ".json", ".yaml", ".yml", ".xml", ".html", ".log", ".sql", ".ts", ".tsx", ".js", ".jsx", ".py", ".php", ".cs", ".java", ".go", ".rb", ".css", ".pdf", ".png", ".jpg", ".jpeg", ".gif", ".webp"]);
const DOKUMEN = new Set([".docx", ".doc", ".rtf", ".odt"]);

// Peristiwa langsung ke halaman

const pendengar = new Set<ServerResponse>();
function siarkan(p: Peristiwa) { for (const r of pendengar) r.write(`data: ${JSON.stringify(p)}\n\n`); }
const berubah = () => siarkan({ jenis: "berubah" });

function keadaan(): Keadaan {
  const { model, larangan, warna } = simpanan.setelan();
  const semua = simpanan.semuaAgen();
  return {
    agen: semua, ruangan: simpanan.ruangan(semua), graph: simpanan.semuaGraph(), pekerjaan: pekerjaan.tampil(), catatan: simpanan.catatan(),
    laranganKantor: larangan, aturan: simpanan.aturan(), model, warna, berkunci: kunci.aktif,
  };
}

// Unggahan

const unggahan = new Map<string, { nama: string; dari: string }>();
const dirUnggah = mkdtempSync(join(tmpdir(), "kantor-"));

async function badan(req: IncomingMessage, batas = 2 * 1024 * 1024): Promise<Buffer> {
  const potong: Buffer[] = [];
  let besar = 0;
  for await (const d of req) {
    besar += d.length;
    if (besar > batas) throw new Tolak("Berkas terlalu besar. Batasnya 25 MB.");
    potong.push(d);
  }
  return Buffer.concat(potong);
}

async function unggah(nama: string, isi: Buffer) {
  const bersih = basename(nama.normalize("NFC")).replace(/[\x00-\x1f\\/:]/g, "_").replace(/^\.+/, "").slice(-120) || "berkas.txt";
  const akhiran = extname(bersih).toLowerCase(), id = randomUUID(), dir = join(dirUnggah, id);
  if (!TERBACA.has(akhiran) && !DOKUMEN.has(akhiran)) {
    throw new Tolak(/xls|ods|numbers/.test(akhiran) ? `${bersih}: spreadsheet belum bisa dibaca langsung. Simpan sebagai CSV dulu.` : `${bersih}: jenis berkas ini belum bisa dibaca agen.`);
  }
  mkdirSync(dir);
  let dari = join(dir, bersih), jadi = bersih;
  writeFileSync(dari, isi);
  if (DOKUMEN.has(akhiran)) {
    jadi = `${basename(bersih, extname(bersih))}.txt`;
    const ke = join(dir, `teks-${jadi}`);
    try { await promisify(execFile)("/usr/bin/textutil", ["-convert", "txt", "-output", ke, dari]); }
    catch { throw new Tolak(`${bersih}: dokumen ini tidak bisa dibuka. Simpan sebagai PDF, lalu coba lagi.`); }
    dari = ke;
  }
  unggahan.set(id, { nama: jadi, dari });
  return { id, nama: jadi };
}

// Rute

type Penangan = (x: { id: string; isi: any; url: URL; req: IncomingMessage; res: ServerResponse }) => unknown;
const rute: [string, RegExp, Penangan][] = [];
const pasang = (cara: string, pola: string, f: Penangan) => rute.push([cara, new RegExp(`^/api/${pola.replace(":id", "([a-z0-9-]+)")}$`), f]);

pasang("GET", "keadaan", keadaan);
pasang("PUT", "setelan", ({ isi }) => {
  const baru: { model?: Model; larangan?: string[]; warna?: string } = {};
  if (/^#[0-9a-f]{6}$/i.test(isi.warna)) baru.warna = isi.warna.toLowerCase();
  if (["haiku", "sonnet", "opus"].includes(isi.model)) baru.model = isi.model;
  if (Array.isArray(isi.larangan)) baru.larangan = isi.larangan.map((l: unknown) => String(l).replace(/\s+/g, " ").trim()).filter(Boolean);
  simpanan.simpanSetelan(baru);
});

pasang("POST", "agen", ({ isi }) => ({ id: agen.ajukan(isi, berubah) }));
pasang("POST", "agen/:id/jawab", ({ id, isi }) => agen.jawab(id, isi.jawaban ?? {}, berubah));
pasang("POST", "agen/:id/setujui", ({ id, isi }) => agen.setujui(id, isi.asumsi ?? []));
pasang("POST", "agen/:id/aktif", ({ id, isi }) => agen.aktifkan(id, !!isi.aktif));
pasang("DELETE", "agen/:id/usulan", ({ id }) => agen.buangUsulan(id));
pasang("DELETE", "agen/:id", ({ id }) => agen.hapus(id));

function namaRuangan(x: unknown): string {
  const nama = String(x ?? "").replace(/\s+/g, " ").trim();
  if (!nama) throw new Tolak("Beri nama ruangan ini.");
  if (nama.length > NAMA_RUANGAN_MAKS) throw new Tolak(`Nama ruangan paling panjang ${NAMA_RUANGAN_MAKS} huruf.`);
  return nama;
}
function agenRuangan(x: unknown): string[] {
  const ada = new Set(simpanan.semuaAgen().map((a) => a.id));
  if (!Array.isArray(x) || x.some((a) => !ada.has(a))) throw new Tolak("Agen itu tidak ditemukan.");
  if (x.includes(TOWER)) throw new Tolak("Archon punya tempat sendiri dan tidak bisa dipindahkan.");
  return x;
}
function daftarRuangan(id: string) {
  const r = simpanan.ruangan();
  if (!r.some((x) => x.id === id)) throw new Tolak("Ruangan itu tidak ditemukan.");
  return r;
}
pasang("POST", "ruangan", ({ isi }) => {
  const r = simpanan.ruangan(), nama = namaRuangan(isi.nama), agen = agenRuangan(isi.agen ?? []), id = jadiId(nama, r.map((x) => x.id));
  simpanan.simpanRuangan(pindahkan([...r, { id, nama, agen: [] }], agen, id));
  return { id };
});
pasang("PUT", "ruangan/:id", ({ id, isi }) => {
  let r = daftarRuangan(id);
  if (isi.nama !== undefined) { const nama = namaRuangan(isi.nama); r = r.map((x) => x.id === id ? { ...x, nama } : x); }
  if (isi.agen !== undefined) r = pindahkan(r.map((x) => x.id === id ? { ...x, agen: [] } : x), agenRuangan(isi.agen), id);
  simpanan.simpanRuangan(r);
});
pasang("DELETE", "ruangan/:id", ({ id }) => simpanan.simpanRuangan(daftarRuangan(id).filter((x) => x.id !== id)));
pasang("PUT", "agen/:id/ruangan", ({ id, isi }) => {
  const agen = agenRuangan([id]), tujuan = isi.ruangan || null;
  simpanan.simpanRuangan(pindahkan(tujuan ? daftarRuangan(tujuan) : simpanan.ruangan(), agen, tujuan));
});

pasang("POST", "graph", ({ isi }) => {
  const nama = String(isi.nama ?? "").trim();
  if (!nama) throw new Tolak("Beri nama graph ini.");
  const id = jadiId(nama, simpanan.semuaGraph().map((g) => g.graph.id));
  const g: Graph = { id, nama, tujuan: "", input: ["bahan"], node: [{ id: "masuk", jenis: "masuk" }, { id: "keluar", jenis: "keluar" }], sambungan: [] };
  simpanan.simpanDraf(g, id);
  simpanan.simpanLetak(id, { masuk: { x: 0, y: 120 }, keluar: { x: 720, y: 120 } });
  return { id };
});
pasang("PUT", "graph/:id", ({ id, isi }) => {
  const g = isi.graph as Graph;
  if (g?.id !== id || !Array.isArray(g.node) || !Array.isArray(g.sambungan)) throw new Tolak("Graph tidak sah.");
  simpanan.simpanDraf(g, id);
  if (isi.letak) simpanan.simpanLetak(id, isi.letak as Letak);
  if (!isi.simpan) return { salah: [] };
  const salah = periksa(g, simpanan.agenJadi());
  if (!salah.length) { agen.cocokSkema("graph", g); simpanan.simpanGraph(g); }
  return { salah };
});
pasang("POST", "graph/:id/tinjau", ({ id }) => {
  const g = simpanan.semuaGraph().find((x) => x.graph.id === id);
  if (!g) throw new Tolak("Graph itu tidak ditemukan.");
  return agen.tinjauGraph(g.graph);
});
pasang("DELETE", "graph/:id/draf", ({ id }) => { if (!simpanan.bacaGraph(id)) throw new Tolak("Graph ini belum pernah disimpan."); simpanan.simpanDraf(null, id); });
pasang("DELETE", "graph/:id", ({ id }) => simpanan.hapusGraph(id));

pasang("POST", "berkas", async ({ url, req }) => unggah(url.searchParams.get("nama") ?? "", await badan(req, BATAS_UNGGAH)));
pasang("POST", "pekerjaan", ({ isi }) => {
  const berkas = (isi.berkas ?? []).map((b: string) => { const u = unggahan.get(b); if (!u) throw new Tolak("Lampirkan ulang berkasnya."); return u; });
  return { id: pekerjaan.buat(String(isi.permintaan ?? ""), berkas, isi.graph || null) };
});
pasang("POST", "pekerjaan/:id/balas", ({ id, isi }) => pekerjaan.balas(id, String(isi.pesan ?? "")));
pasang("POST", "pekerjaan/:id/setujui", ({ id }) => pekerjaan.setujui(id));
pasang("POST", "pekerjaan/:id/putuskan", ({ id, isi }) => pekerjaan.putuskan(id, String(isi.node), isi));
pasang("POST", "pekerjaan/:id/koreksi", ({ id, isi }) => pekerjaan.koreksi(id, String(isi.node), String(isi.pesan ?? "")));
pasang("POST", "pekerjaan/:id/teruskan", ({ id }) => pekerjaan.teruskan(id));
pasang("POST", "pekerjaan/:id/batalkan", ({ id }) => pekerjaan.batalkan(id));
pasang("DELETE", "pekerjaan/:id", ({ id }) => pekerjaan.hapus(id));

pasang("PUT", "catatan/:id", ({ id, isi }) => simpanan.simpanCatatan(simpanan.catatan().map((c): Catatan => c.id === id ? { ...c, status: isi.status === "diarsipkan" ? "diarsipkan" : "aktif" } : c)));
pasang("DELETE", "catatan/:id", ({ id }) => simpanan.simpanCatatan(simpanan.catatan().filter((c) => c.id !== id)));

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".pdf": "application/pdf",
};

const vite = DEV ? await (await import("vite")).createServer({ root: AKAR, server: { middlewareMode: true, hmr: { port: PORT + 1 } }, appType: "spa" }) : null;

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  const kirim = (kode: number, isi: unknown) => { res.writeHead(kode, { "content-type": "application/json; charset=utf-8" }); res.end(JSON.stringify(isi ?? {})); };
  try {
    // Halaman web lain tidak boleh menyuruh kantor ini bekerja.
    const sah = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
    if (!sah.includes(req.headers.host ?? "") || (req.headers.origin && !sah.includes(req.headers.origin.replace(/^http:\/\//, "")))) return kirim(403, { galat: "Ditolak." });

    if (url.pathname === "/api/kunci" && req.method === "POST") {
      res.setHeader("set-cookie", kunci.masuk(JSON.parse((await badan(req)).toString() || "{}")?.kunci));
      return kirim(200, {});
    }
    if (url.pathname.startsWith("/api/") && !kunci.sah(req.headers.cookie)) return kirim(401, { galat: "Kantor terkunci." });
    if (url.pathname === "/api/kunci" && req.method === "DELETE") {
      res.setHeader("set-cookie", kunci.keluar());
      kirim(200, {});
      // Semua halaman menyambung ulang, jadi tab lain di peramban ini ikut terkunci.
      for (const r of pendengar) r.end();
      return;
    }

    if (url.pathname === "/api/peristiwa") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
      res.write(": halo\n\n");
      pendengar.add(res);
      req.on("close", () => pendengar.delete(res));
      return;
    }
    const isiBerkas = url.pathname.match(/^\/api\/pekerjaan\/([a-z0-9-]+)\/berkas$/);
    if (isiBerkas && req.method === "GET") {
      const f = pekerjaan.berkas(isiBerkas[1], url.searchParams.get("path") ?? ""), jenis = MIME[extname(f)];
      const aman = jenis?.startsWith("image/") || jenis === "application/pdf";
      res.writeHead(200, {
        "content-type": aman ? jenis : "text/plain; charset=utf-8", "x-content-type-options": "nosniff", "content-security-policy": "sandbox",
        ...(url.searchParams.has("unduh") ? { "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(basename(f))}` } : {}),
      });
      // Tanda BOM membuat Excel membaca CSV sebagai UTF-8.
      if (url.searchParams.has("unduh") && f.endsWith(".csv")) res.write("\ufeff");
      createReadStream(f).pipe(res);
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      for (const [cara, pola, f] of rute) {
        const cocok = cara === req.method && url.pathname.match(pola);
        if (!cocok) continue;
        const json = req.headers["content-type"]?.startsWith("application/json");
        const hasil = await f({ id: cocok[1], isi: json ? JSON.parse((await badan(req)).toString() || "{}") : {}, url, req, res });
        kirim(200, hasil);
        if (cara !== "GET") berubah();
        return;
      }
      return kirim(404, { galat: "Tidak ditemukan." });
    }
    if (vite) return vite.middlewares(req, res);
    const f = join(DIST, normalize(decodeURIComponent(url.pathname)));
    const ada = f.startsWith(DIST) && extname(f) && existsSync(f) ? f : join(DIST, "index.html");
    res.writeHead(200, { "content-type": MIME[extname(ada)] ?? "application/octet-stream" });
    createReadStream(ada).pipe(res);
  } catch (e) {
    if (!(e instanceof Tolak)) console.error(e);
    if (res.headersSent) res.end(); else kirim(e instanceof Tolak ? 400 : 500, { galat: e instanceof Tolak ? e.message : "Ada kesalahan di server kantor. Rinciannya ada di jendela Terminal." });
  }
});

for (const a of simpanan.semuaAgen()) {
  if (a.usulan?.tahap === "diperiksa") simpanan.simpanUsulan(a.id, { ...a.usulan, tahap: a.usulan.pertanyaan.length ? "perlu_jawaban" : "draf", galat: "Aplikasi ditutup sebelum pemeriksaan selesai." });
}
simpanan.hitungStatusAgen();
pekerjaan.muat(siarkan);
server.on("error", (e: NodeJS.ErrnoException) => {
  console.error(e.code === "EADDRINUSE" ? `Port ${PORT} sudah dipakai. Mungkin kantor sudah terbuka: http://localhost:${PORT}` : e);
  process.exit(1);
});
server.listen(PORT, "127.0.0.1", () => {
  console.log(`Grapheio terbuka di http://localhost:${PORT}`);
  if (!kunci.aktif) console.log("Kantor tidak dikunci. Isi GRAPHEIO_KUNCI di .env untuk menguncinya.");
});
