import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { Penjalan } from "../bersama/graph.ts";
import { agenTerhubung, periksa, sambunganKembali } from "../bersama/periksa.ts";
import { tulisSkill } from "../bersama/skill.ts";
import type { Agen, Graph } from "../bersama/tipe.ts";

// Contoh fase pertama disalin ke sini, supaya uji tidak bergantung pada isi kantor yang bisa diubah pengguna.
const contoh = () => JSON.parse(readFileSync(join(import.meta.dirname, "contoh.json"), "utf8")) as { agen: Agen[]; graph: Graph };
const mulai = (g: Graph) => Penjalan.mulai(g, Object.fromEntries(g.input.map((i) => [i, [i]])));
const antre = (p: Penjalan) => p.tugas().map((t) => t.ke).sort();
const isi = (...nama: string[]) => Object.fromEntries(nama.map((n) => [n, [n]]));

test("contoh fase pertama lolos pemeriksaan", () => {
  const d = contoh();
  assert.deepEqual(periksa(d.graph, d.agen), []);
  assert.deepEqual([...sambunganKembali(d.graph)].sort(), ["s4", "s5", "s7"]);
  assert.deepEqual([...agenTerhubung(d.graph)].sort(), ["analis-aplikasi", "control-tower", "pemeriksa-cakupan", "penulis-test-case"]);
});

test("jalan lurus sampai selesai", () => {
  const p = mulai(contoh().graph);
  assert.deepEqual(antre(p), ["analis"]);
  p.selesai("analis", isi("daftar perilaku"));
  p.selesai("penulis", isi("test case"), ["s3"]);
  p.selesai("pemeriksa", isi("temuan"), ["s6"]);
  assert.equal(p.k.hasil, null);
  p.selesai("tower", isi("keputusan validasi"), ["s8"]);
  assert.deepEqual(p.k.hasil, { "test case": ["test case"] });
});

test("pengembalian menambah putaran, lalu menunggu pengguna saat batasnya habis", () => {
  const p = mulai(contoh().graph);
  p.selesai("analis", isi("daftar perilaku"));
  for (let i = 0; i < 2; i++) {
    p.selesai("penulis", isi("test case"), ["s3"]);
    p.selesai("pemeriksa", isi("temuan"), ["s5"]);
    assert.equal(p.k.status.penulis, "merevisi");
    assert.equal(p.tugas()[0].putaran, i + 1);
  }
  p.selesai("penulis", isi("test case"), ["s3"]);
  p.selesai("pemeriksa", isi("temuan"), ["s5"]);
  assert.equal(p.k.tertahan[0].sebab, "putaran_habis");
  assert.deepEqual(antre(p), []);
  // Pengguna boleh meneruskan apa adanya, atau menambah satu putaran.
  const lain = new Penjalan(structuredClone(p.k));
  lain.pilihkan("pemeriksa", "s5", true);
  assert.deepEqual(antre(lain), ["penulis"]);
  p.pilihkan("pemeriksa", "s6");
  assert.deepEqual(antre(p), ["tower"]);
});

test("tanpa syarat yang terpenuhi, node bermasalah", () => {
  const p = mulai(contoh().graph);
  p.selesai("analis", isi("daftar perilaku"));
  p.selesai("penulis", isi("test case"), []);
  assert.equal(p.k.tertahan[0].sebab, "tanpa_syarat");
  assert.equal(p.k.status.penulis, "bermasalah");
});

test("hasil yang kurang ditolak dan tugas tetap ada", () => {
  const p = mulai(contoh().graph);
  assert.throws(() => p.selesai("analis", {}), /belum menghasilkan/);
  assert.deepEqual(antre(p), ["analis"]);
});

test("koreksi pengguna menjalankan ulang node dan sesudahnya", () => {
  const p = mulai(contoh().graph);
  p.selesai("analis", isi("daftar perilaku"));
  p.selesai("penulis", isi("test case"), ["s3"]);
  p.selesai("pemeriksa", isi("temuan"), ["s6"]);
  p.selesai("tower", isi("keputusan validasi"), ["s8"]);
  p.koreksi("penulis", "tambah kasus");
  assert.equal(p.k.hasil, null);
  assert.deepEqual(antre(p), ["penulis"]);
  p.selesai("penulis", { "test case": ["baru"] }, ["s3"]);
  p.selesai("pemeriksa", isi("temuan"), ["s6"]);
  p.selesai("tower", isi("keputusan validasi"), ["s8"]);
  assert.deepEqual(p.k.hasil, { "test case": ["baru"] });
});

const bercabang = (mulaiSaat: "semua" | "salah_satu"): Graph => ({
  id: "cabang", nama: "Cabang", tujuan: "uji", input: ["x"],
  node: [{ id: "masuk", jenis: "masuk" }, ...["a", "b", "c", "d"].map((i) => ({ id: i, jenis: "agen" as const, agen: i, ...(i === "d" ? { mulai_saat: mulaiSaat } : {}) })), { id: "keluar", jenis: "keluar" }],
  sambungan: [["masuk", "a", "x"], ["a", "b", "oa"], ["a", "c", "oa"], ["b", "d", "ob"], ["c", "d", "oc"], ["d", "keluar", "od"]]
    .map(([dari, ke, b], n) => ({ id: `s${n}`, nama: "terus", dari, ke, pesan: "kerjakan", bawaan: [b] })),
});

test("cabang bekerja bersamaan dan penggabung menunggu semuanya", () => {
  const p = mulai(bercabang("semua"));
  p.selesai("a", isi("oa"));
  assert.deepEqual(antre(p), ["b", "c"]);
  p.selesai("b", isi("ob"));
  assert.deepEqual(antre(p), ["c"]);
  p.selesai("c", isi("oc"));
  assert.deepEqual(antre(p), ["d"]);
  p.selesai("d", isi("od"));
  assert.ok(p.k.hasil);
});

test("satu cabang tertahan, cabang lain tetap berjalan", () => {
  const p = mulai(bercabang("semua"));
  p.selesai("a", isi("oa"));
  p.tahan({ node: "b", status: "bermasalah", sebab: "gagal", alasan: "uji" });
  p.selesai("c", isi("oc"));
  assert.equal(p.k.hasil, null);
  p.ulangi("b", "coba lagi");
  p.selesai("b", isi("ob"));
  assert.deepEqual(antre(p), ["d"]);
});

test("cabang yang syaratnya tidak terpenuhi tidak ditunggu", () => {
  const g = bercabang("semua");
  g.sambungan[1].syarat = "perlu b";
  g.sambungan[2].syarat = "perlu c";
  const p = mulai(g);
  p.selesai("a", isi("oa"), ["s2"]);
  p.selesai("c", isi("oc"));
  assert.deepEqual(antre(p), ["d"]);
});

test("bawaan bisa diterima dengan nama lain", () => {
  const d = contoh();
  d.agen[1].input[0].nama = "bahan tulis";
  const s2 = d.graph.sambungan.find((s) => s.id === "s2")!;
  assert.match(periksa(d.graph, d.agen).map((s) => s.pesan).join(), /butuh "bahan tulis"/);
  s2.sebagai = { "daftar perilaku": "bahan tulis" };
  assert.doesNotMatch(periksa(d.graph, d.agen).map((s) => s.pesan).join(), /butuh "bahan tulis"/);
  const p = mulai(d.graph);
  p.selesai("analis", isi("daftar perilaku"));
  assert.deepEqual(p.tugas()[0].bawaan, { "bahan tulis": ["daftar perilaku"] });
});

test("pemeriksaan menangkap graph yang salah", () => {
  const kena = (ubah: (d: { agen: Agen[]; graph: Graph }) => void) => { const d = contoh(); ubah(d); return periksa(d.graph, d.agen).map((s) => s.pesan).join("\n"); };
  assert.match(kena((d) => { delete d.graph.sambungan.find((s) => s.id === "s5")!.putaran_maks; }), /Putaran tanpa batas/);
  assert.match(kena((d) => { d.graph.sambungan.find((s) => s.id === "s2")!.bawaan = ["entah"]; }), /tidak punya "entah"[\s\S]*butuh "daftar perilaku"/);
  assert.match(kena((d) => { d.agen[0].status = "menunggu_persetujuan"; }), /belum disetujui/);
  assert.match(kena((d) => { d.graph.sambungan = d.graph.sambungan.filter((s) => s.id !== "s8"); }), /tidak punya jalan ke Output/);
  assert.match(kena((d) => { d.graph.node = d.graph.node.filter((n) => n.jenis !== "keluar"); d.graph.sambungan = d.graph.sambungan.filter((s) => s.ke !== "keluar"); }), /minimal satu node Output/);
});

test("SKILL.md sama dengan yang ditulis fase pertama", () => {
  const a = contoh().agen[0];
  assert.match(tulisSkill(a), /^---\nname: analis-aplikasi\ndescription: "/);
  assert.match(tulisSkill(a), /- \*\*bahan aplikasi\*\* \(teks, dokumen, atau tangkapan layar, wajib\)/);
});
