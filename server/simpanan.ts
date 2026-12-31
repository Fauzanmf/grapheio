// Semua data kantor disimpan sebagai berkas di folder kantor/, supaya bisa dibaca dan disunting langsung.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { agenTerhubung, periksa } from "../bersama/periksa.ts";
import { rapikan } from "../bersama/ruangan.ts";
import { tulisSkill } from "../bersama/skill.ts";
import { POLA_ID, TOWER, type Agen, type AgenTampil, type Catatan, type Graph, type GraphTampil, type Letak, type Model, type Ruangan, type Usulan } from "../bersama/tipe.ts";

export const KANTOR = resolve(process.env.KANTOR_DIR ?? join(import.meta.dirname, "../kantor"));
const jalur = (...x: string[]) => join(KANTOR, ...x);

export const baca = (f: string) => readFileSync(f, "utf8");
export function bacaJson<T>(f: string, kosong: T): T { return existsSync(f) ? JSON.parse(baca(f)) : kosong; }
export function tulis(f: string, isi: string) {
  mkdirSync(dirname(f), { recursive: true });
  const sementara = `${f}.${process.pid}.tmp`;
  writeFileSync(sementara, isi);
  renameSync(sementara, f);
}
export const tulisJson = (f: string, isi: unknown) => tulis(f, JSON.stringify(isi, null, 2) + "\n");
const hapus = (f: string) => rmSync(f, { force: true });

/** Kesalahan yang pesannya ditujukan untuk pengguna. */
export class Tolak extends Error {}

export function idSah(id: string): string {
  if (id.length > 64 || !POLA_ID.test(id)) throw new Tolak("Id tidak sah.");
  return id;
}

// Setelan dan aturan

interface Setelan { model: Model; larangan: string[]; warna: string }
export const setelan = (): Setelan => ({ model: "sonnet", larangan: [], warna: "#2e63ea", ...bacaJson<Partial<Setelan>>(jalur("setelan.json"), {}) });
export const simpanSetelan = (s: Partial<Setelan>) => tulisJson(jalur("setelan.json"), { ...setelan(), ...s });

/** ATURAN-DASAR.md dengan larangan kantor yang berlaku saat ini di bagian 8. */
export function aturan(): string {
  const { larangan } = setelan(), isi = baca(jalur("ATURAN-DASAR.md"));
  return larangan.length ? isi.replace(/(Larangan kantor:\n)(?:- .*\n?)+/, (_, judul) => `${judul}${larangan.map((l) => `- ${l}`).join("\n")}\n`) : isi;
}
export const definisi = (nama: "AGEN-BARU.md" | "GRAPH.md") => baca(jalur("definisi", nama));
export const skema = () => JSON.parse(baca(jalur("definisi/skema.json")));

// Agen

const folder = (nama: string) => existsSync(jalur(nama)) ? readdirSync(jalur(nama)).sort() : [];

export const bacaAgen = (id: string) => bacaJson<Agen | null>(jalur("agen", idSah(id), "definisi.json"), null);
export const bacaUsulan = (id: string) => bacaJson<Usulan | null>(jalur("agen", idSah(id), "usulan.json"), null);
export const bacaSkill = (id: string) => bacaJsonTeks(jalur("agen", idSah(id), "SKILL.md"));
const bacaJsonTeks = (f: string) => existsSync(f) ? baca(f) : "";

export function simpanUsulan(id: string, u: Usulan | null) {
  const f = jalur("agen", idSah(id), "usulan.json");
  if (u) tulisJson(f, u); else hapus(f);
}
export function simpanAgen(a: Agen) {
  tulisJson(jalur("agen", idSah(a.id), "definisi.json"), a);
  tulis(jalur("agen", a.id, "SKILL.md"), tulisSkill(a));
}
export function hapusAgen(id: string) {
  rmSync(jalur("agen", idSah(id)), { recursive: true, force: true });
  if (existsSync(jalur("ruangan.json"))) simpanRuangan(ruangan());
}

export function semuaAgen(): AgenTampil[] {
  return folder("agen").filter((id) => POLA_ID.test(id))
    .map((id) => ({ id, agen: bacaAgen(id), usulan: bacaUsulan(id), skill: bacaSkill(id), bawaan: id === TOWER }))
    .filter((a) => a.bawaan || a.agen || a.usulan);
}
export const agenJadi = () => semuaAgen().flatMap((a) => a.agen ? [a.agen] : []);

// Ruangan di Denah. Berkasnya bisa disunting langsung, jadi isinya dirapikan setiap kali dibaca.

export const ruangan = (agen = semuaAgen()) => rapikan(bacaJson<Ruangan[]>(jalur("ruangan.json"), []), agen.map((a) => a.id));
export const simpanRuangan = (r: Ruangan[]) => tulisJson(jalur("ruangan.json"), r);

// Graph

const idGraph = () => [...new Set(folder("graph").filter((f) => f.endsWith(".json")).map((f) => f.replace(/(\.draf|\.letak)?\.json$/, "")))];
export const bacaGraph = (id: string) => bacaJson<Graph | null>(jalur("graph", `${idSah(id)}.json`), null);
const bacaDraf = (id: string) => bacaJson<Graph | null>(jalur("graph", `${idSah(id)}.draf.json`), null);

export function semuaGraph(agen = agenJadi()): GraphTampil[] {
  return idGraph().flatMap((id) => {
    const simpan = bacaGraph(id), draf = bacaDraf(id), graph = draf ?? simpan;
    return graph ? [{ graph, letak: bacaJson<Letak>(jalur("graph", `${id}.letak.json`), {}), tersimpan: !!simpan, adaDraf: !!draf, salah: periksa(graph, agen) }] : [];
  });
}
/** Graph tersimpan yang masih lolos pemeriksaan. Hanya ini yang boleh menjalankan pekerjaan. */
export function graphSiap(): Graph[] {
  const agen = agenJadi();
  return idGraph().flatMap((id) => { const g = bacaGraph(id); return g && !periksa(g, agen).length ? [g] : []; });
}
export function simpanDraf(g: Graph | null, id: string) {
  const f = jalur("graph", `${idSah(id)}.draf.json`);
  if (g && JSON.stringify(g) !== JSON.stringify(bacaGraph(id))) tulisJson(f, g); else hapus(f);
}
export const simpanLetak = (id: string, l: Letak) => tulisJson(jalur("graph", `${idSah(id)}.letak.json`), l);
export function simpanGraph(g: Graph) {
  tulisJson(jalur("graph", `${idSah(g.id)}.json`), g);
  simpanDraf(null, g.id);
  hitungStatusAgen();
}
export function hapusGraph(id: string) {
  for (const akhiran of ["", ".draf", ".letak"]) hapus(jalur("graph", `${idSah(id)}${akhiran}.json`));
  hitungStatusAgen();
}

/** Agen aktif hanya selama ada graph tersimpan yang menghubungkannya dengan agen lain. */
export function hitungStatusAgen() {
  const terhubung = new Set(idGraph().flatMap((id) => { const g = bacaGraph(id); return g ? [...agenTerhubung(g)] : []; }));
  for (const a of agenJadi()) {
    if (a.status === "nonaktif") continue;
    const status = terhubung.has(a.id) ? "aktif" : "belum_terhubung";
    if (a.status !== status) simpanAgen({ ...a, status });
  }
}

// Catatan perbaikan

export const catatan = () => bacaJson<Catatan[]>(jalur("catatan-perbaikan.json"), []);
export const simpanCatatan = (c: Catatan[]) => tulisJson(jalur("catatan-perbaikan.json"), c);

// Pekerjaan

export const dirPekerjaan = (id: string) => jalur("pekerjaan", idSah(id));
export const idPekerjaan = () => folder("pekerjaan").filter((id) => POLA_ID.test(id) && existsSync(jalur("pekerjaan", id, "pekerjaan.json")));
