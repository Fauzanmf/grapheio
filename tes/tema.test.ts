import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { kontras, PERMUKAAN, turunan } from "../src/tema.ts";

test("setiap warna dasar tetap terbaca di mode terang dan gelap", () => {
  for (const w of ["#2e63ea", "#0f9a8a", "#2f9e4f", "#ea7317", "#dc3f4d", "#dd4f97", "#7b52d9", "#4a5268", "#000000", "#ffffff", "#ffff00"]) for (const gelap of [false, true]) {
    const t = turunan(w, gelap), latar = PERMUKAAN[gelap ? "gelap" : "terang"];
    assert.ok(kontras(t.utama, latar) >= 4.5, `tombol ${w} ${gelap}`);
    assert.ok(kontras(t["utama-tua"], latar) >= 4.5, `label terpilih ${w} ${gelap}`);
    assert.ok(kontras(t["utama-tua"], t["utama-muda"]) >= 4.5, `menu aktif ${w} ${gelap}`);
  }
});

test("warna tetap di gaya.css terbaca di mode gelap", () => {
  const css = readFileSync(join(import.meta.dirname, "../src/gaya.css"), "utf8"), blok = css.match(/:root\[data-mode=gelap\] \{([^}]*)\}/)![1];
  const v = Object.fromEntries([...blok.matchAll(/--([a-z-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
  assert.equal(v.putih, PERMUKAAN.gelap);
  for (const [tulisan, latar] of [["tinta", "putih"], ["tinta", "kertas"], ["redup", "putih"], ["redup", "kertas"], ["redup", "lantai"], ["petunjuk", "putih"], ["hijau", "hijau-muda"], ["kamu", "kamu-muda"], ["kamu", "putih"], ["galat", "kamu-muda"]])
    assert.ok(kontras(v[tulisan], v[latar]) >= 4.5, `${tulisan} di atas ${latar}`);
});
