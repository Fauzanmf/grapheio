import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { bacaKunci, pasangKunci } from "../server/kunci.ts";

const isi = (setCookie: string) => setCookie.split(";")[0];

test("sesi hanya sah dengan kunci yang sama dan sebelum kedaluwarsa", () => {
  let t = 1_000;
  const k = pasangKunci("rahasia", 4700, () => t), c = isi(k.masuk(" rahasia "));
  assert.ok(k.sah(`lain=1; ${c}`));
  assert.ok(!c.includes("rahasia"));
  assert.ok(!k.sah() && !k.sah("grapheio_4700=") && !k.sah(c.replace("=", "=9")));
  assert.ok(!pasangKunci("diganti", 4700, () => t).sah(c));
  t += 31 * 24 * 60 * 60 * 1000;
  assert.ok(!k.sah(c));
});

test("lima kali salah menahan percobaan selama 30 detik", () => {
  let t = 1_000;
  const k = pasangKunci("rahasia", 4700, () => t);
  for (let i = 0; i < 5; i++) assert.throws(() => k.masuk("salah"), /tidak cocok/);
  assert.throws(() => k.masuk("rahasia"), /Terlalu banyak/);
  t += 30_000;
  assert.ok(k.masuk("rahasia"));
});

test("tanpa kunci, kantor terbuka", () => {
  const k = pasangKunci("", 4700);
  assert.ok(!k.aktif && k.sah());
  assert.throws(() => k.masuk(""));
});

test("kunci dibaca dari .env, dan variabel Terminal didahulukan lalu dihapus", () => {
  const f = join(mkdtempSync(join(tmpdir(), "kunci-")), ".env");
  delete process.env.GRAPHEIO_KUNCI;
  assert.equal(bacaKunci(f), "");
  writeFileSync(f, 'GRAPHEIO_KUNCI="dari-berkas"\n');
  assert.equal(bacaKunci(f), "dari-berkas");
  process.env.GRAPHEIO_KUNCI = "dari-terminal";
  assert.equal(bacaKunci(f), "dari-terminal");
  assert.equal(process.env.GRAPHEIO_KUNCI, undefined);
});
