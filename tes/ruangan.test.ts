import assert from "node:assert/strict";
import { test } from "node:test";
import { pindahkan, rapikan } from "../bersama/ruangan.ts";
import { TOWER, type Ruangan } from "../bersama/tipe.ts";
import { batasi, perbesar, SKALA_MAKS } from "../src/kamera.ts";
import { bertumpuk, muatkan, type Persegi, type Titik2 } from "../src/muat.ts";
import { bagiMeja, DALAM_MEJA, KURSI, lantai, RADIUS_LANTAI, rute, tata, TILE, type Tata, type XY } from "../src/tata.ts";

const orang = (n: number, awal = "a", terhubung = true) => Array.from({ length: n }, (_, i) => ({ id: `${awal}${i}`, terhubung }));
const tower = { id: TOWER, terhubung: true };

test("satu agen paling banyak di satu ruangan", () => {
  const r: Ruangan[] = [{ id: "x", nama: "X", agen: ["a", "b"] }, { id: "y", nama: "Y", agen: ["c"] }];
  assert.deepEqual(pindahkan(r, ["a"], "y").map((q) => q.agen), [["b"], ["c", "a"]]);
  assert.deepEqual(pindahkan(r, ["c", "c"], "y").map((q) => q.agen), [["a", "b"], ["c"]]);
  assert.deepEqual(pindahkan(r, ["a"], null).map((q) => q.agen), [["b"], ["c"]]);
});

test("isi ruangan yang tidak sah dibuang", () => {
  const r: Ruangan[] = [{ id: "x", nama: "X", agen: ["a", "a", TOWER, "hilang"] }, { id: "y", nama: "Y", agen: ["a", "b"] }];
  assert.deepEqual(rapikan(r, ["a", "b", TOWER]).map((q) => q.agen), [["a"], ["b"]]);
});

/** Kantor dengan ruangan berisi `isi` agen, ditambah agen di area terbuka dan agen yang belum terhubung. */
function kantor(terbuka: number, isi: number[], lepas = 2): { T: Tata; id: string[] } {
  const grup = isi.map((n, i) => orang(n, `r${i}-`));
  const semua = [tower, ...orang(terbuka), ...grup.flat(), ...orang(lepas, "l", false)];
  return { T: tata(semua, grup.map((g, i) => ({ id: `r${i}`, nama: `R${i}`, agen: g.map((p) => p.id) }))), id: semua.map((p) => p.id) };
}
const susunan: [number, number[]][] = [[0, []], [8, []], [0, [0]], [3, [0, 1, 2]], [8, [2, 7]], [1, [4, 5, 9, 1]], [0, [23, 11, 4]], [0, [2, 2, 2, 2, 2, 2]], ...Array.from({ length: 13 }, (_, n): [number, number[]] => [n % 4, [n, 12 - n, 3]])];

test("ruangan mulai dari 3x3 tile, melebar sampai 5 agen per sisi, lalu menambah meja", () => {
  const ukuran = (n: number) => { const { T } = kantor(0, [n], 0), p = T.pelat[0]; return [p.kolom, p.baris, T.meja.map((m) => m.belakang.length)]; };
  for (const n of [0, 1, 2, 3, 4]) assert.deepEqual(ukuran(n), [3, 3, [2]]);
  assert.deepEqual(ukuran(5), [4, 3, [3]]);
  assert.deepEqual(ukuran(8), [5, 3, [4]]);
  assert.deepEqual(ukuran(10), [6, 3, [5]]);
  assert.deepEqual(ukuran(11), [6, 6, [5, 2]]);
  assert.deepEqual(ukuran(21), [6, 9, [5, 5, 2]]);
  assert.deepEqual(bagiMeja(20), [10, 10]);
});

test("agen dibagi rata dan saling berhadapan di meja yang sama", () => {
  const { T } = kantor(0, [4], 0), [m] = T.meja;
  assert.deepEqual([m.belakang, m.depan], [["r0-0", "r0-2"], ["r0-1", "r0-3"]]);
  assert.deepEqual([T.letak["r0-0"].hadap, T.letak["r0-1"].hadap], ["y", "-y"]);
  assert.ok(T.letak["r0-0"].y < m.y && T.letak["r0-1"].y > m.y + DALAM_MEJA);
});

type Kotak = [x1: number, y1: number, x2: number, y2: number];
const berpotongan = (a: Kotak, b: Kotak) => a[0] < b[2] - 1e-9 && b[0] < a[2] - 1e-9 && a[1] < b[3] - 1e-9 && b[1] < a[3] - 1e-9;
const kotakPelat = (T: Tata) => T.pelat.map((r): Kotak => [r.x, r.y, r.x + r.kolom * TILE, r.y + r.baris * TILE]);

test("ruangan tidak bertumpuk, isinya tidak keluar lantai, dan Archon paling atas", () => {
  for (const [terbuka, isi] of susunan) {
    const { T, id } = kantor(terbuka, isi), kotak = kotakPelat(T), nama = `${terbuka} [${isi}]`;
    kotak.forEach((a, i) => kotak.slice(i + 1).forEach((b) => assert.ok(!berpotongan(a, b), nama)));
    for (const x of id) {
      const a = T.letak[x], di = T.pelat.filter((_, i) => berpotongan([a.x - 0.5, a.y - 0.5, a.x + 0.5, a.y + 0.5], kotak[i])).map((r) => r.id);
      assert.deepEqual(di, [x === TOWER ? TOWER : x.startsWith("r") ? x.split("-")[0] : ""], `${x} di ${nama}`);
    }
    for (const m of T.meja) { const p = kotak[m.pelat]; assert.ok(m.x > p[0] && m.y > p[1] && m.x + m.belakang.length * KURSI < p[2] && m.y + DALAM_MEJA < p[3], nama); }
    const tower = T.pelat.at(-1)!, bawahTower = tower.x + tower.y + 4 * TILE;
    for (const p of T.pelat.slice(0, -1)) assert.ok(bawahTower <= p.x + p.y, `Archon di atas semua ruangan: ${nama}`);
  }
});

test("jalur jalan tidak menembus meja atau melewati ruangan lain", () => {
  for (const [terbuka, isi] of susunan) {
    const { T, id } = kantor(terbuka, isi), t = T.letak[TOWER], pelat = kotakPelat(T);
    const meja: Kotak[] = [[t.x - 1.45, t.y + 0.65, t.x + 1.45, t.y + 1.5], ...T.meja.map((m): Kotak => [m.x, m.y, m.x + m.belakang.length * KURSI, m.y + DALAM_MEJA])];
    for (const dari of id) for (const ke of id) {
      if (dari === ke) continue;
      const titik = rute(T, dari, ke);
      if (!titik) { assert.ok(dari === TOWER || !T.letak[dari].laptop); continue; }
      const halangan = [...meja, ...pelat.filter((_, i) => i !== T.letak[dari].pelat && i !== T.letak[ke].pelat)];
      for (let i = 1; i < titik.length; i++) {
        const p: XY = titik[i - 1], q: XY = titik[i], tebal = 0.25;
        assert.ok(p[0] === q[0] || p[1] === q[1], "jalur harus lurus");
        const ruas: Kotak = [Math.min(p[0], q[0]) - tebal, Math.min(p[1], q[1]) - tebal, Math.max(p[0], q[0]) + tebal, Math.max(p[1], q[1]) + tebal];
        for (const h of halangan) assert.ok(!berpotongan(ruas, h), `${dari} ke ${ke}, ruas ${i}, susunan ${terbuka} [${isi}]`);
      }
    }
  }
});

test("Denah diperbesar sejauh muat tanpa tertutup kartu", () => {
  const wajik: Titik2[] = [[0, -200], [300, 0], [0, 200], [-300, 0]], isi = { kiri: -300, kanan: 300, atas: -200, bawah: 200 }, ruang = { kiri: 0, atas: 0, kanan: 1440, bawah: 900 };
  const kartu: Persegi[] = [{ kiri: 0, atas: 740, kanan: 650, bawah: 900 }, { kiri: 1030, atas: 540, kanan: 1440, bawah: 900 }];
  const p = muatkan(isi, [wajik], ruang, kartu, 5), layar = wajik.map(([x, y]): Titik2 => [p.x + x * p.s, p.y + y * p.s]);
  assert.ok(kartu.every((k) => !bertumpuk(layar, k)));
  assert.ok(p.s > 1.35, `terlalu kecil: ${p.s}`);
  assert.deepEqual(muatkan(isi, [wajik], ruang, [], 1), { s: 1, x: 720, y: 450 });
});

test("lantai penuh di dalam ruangan, memudar di luar, dan hilang di luar radius", () => {
  for (const [terbuka, isi] of susunan) {
    const { T } = kantor(terbuka, isi), pekat = new Map([...lantai(T)].flatMap(([p, tile]) => tile.map(([k, b]) => [`${k},${b}`, p] as const)));
    for (const p of T.pelat) {
      const k = p.x / TILE, b = p.y / TILE;
      assert.ok(Math.abs(k - Math.round(k)) < 1e-9 && Math.abs(b - Math.round(b)) < 1e-9, "ruangan harus pas di kisi tile");
      for (let i = 0; i < p.kolom; i++) for (let j = 0; j < p.baris; j++) assert.equal(pekat.get(`${Math.round(k) + i},${Math.round(b) + j}`), 1);
    }
    const t = T.pelat.at(-1)!, k = Math.round(t.x / TILE), b = Math.round(t.y / TILE), keluar = Array.from({ length: RADIUS_LANTAI + 1 }, (_, i) => pekat.get(`${k},${b - 1 - i}`) ?? 0);
    assert.ok(keluar.every((v, i) => !i || v < keluar[i - 1] || !v), `harus terus memudar: ${keluar}`);
    assert.equal(keluar.at(-1), 0);
  }
});

test("zoom berpusat di penunjuk, dan kamera tidak bisa kehilangan kantornya", () => {
  const p = { s: 1, x: 100, y: 50 }, q = perbesar(p, 2, 400, 300), isi = { kiri: -300, kanan: 300, atas: -200, bawah: 200 };
  assert.deepEqual([(400 - p.x) / p.s, (300 - p.y) / p.s], [(400 - q.x) / q.s, (300 - q.y) / q.s]);
  for (const jauh of [-1e5, 1e5]) {
    const r = batasi({ s: 1, x: jauh, y: jauh }, p, isi, 1440, 900);
    assert.ok(r.x + 300 >= 120 && r.x - 300 <= 1320 && r.y + 200 >= 120 && r.y - 200 <= 780);
  }
  assert.equal(batasi({ s: 99, x: 0, y: 0 }, p, isi, 1440, 900).s, SKALA_MAKS);
  assert.equal(batasi({ s: 0.01, x: 0, y: 0 }, p, isi, 1440, 900).s, 0.35);
});
