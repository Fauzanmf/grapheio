// Editor graph bergaya node editor Blender: soket output di kanan, soket input di kiri, kabel untuk setiap bawaan.
// Satu sambungan bisa membawa beberapa barang; semua kabelnya memilih sambungan yang sama.
// Sambungan kembali digambar sebagai satu kabel putus-putus, supaya alur majunya tetap terbaca.
import {
  Background, BackgroundVariant, BaseEdge, Controls, EdgeLabelRenderer, getBezierPath, Handle, Position, ReactFlow, ReactFlowProvider, useReactFlow,
  type Connection, type Edge, type EdgeProps, type Node, type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/base.css";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { barangNode, daftarAgen, periksa, sambunganKembali } from "../bersama/periksa.ts";
import { jadiId, TOWER, type Graph, type GraphTampil, type Keadaan, type Letak, type NodeGraph, type Salah, type Sambungan, type StatusKerja } from "../bersama/tipe.ts";
import { TitikStatus } from "./Dunia.tsx";
import { Isian } from "./Agen.tsx";
import { baris, beriTahu, ke, NAMA_STATUS, namaAgen, panggil, useAksi } from "./api.ts";

type Pilihan = { jenis: "node" | "sambungan"; id: string } | null;
interface Dokumen { graph: Graph; letak: Letak }

const sebagai = (s: Sambungan, b: string) => s.sebagai?.[b] ?? b;

const PAS = { padding: { x: "44px", top: "76px", bottom: "44px" }, maxZoom: 1 } as const;

/** Letak awal: satu kolom untuk setiap jarak dari Input, berselang-seling dua tingkat agar kabelnya terbaca. */
function rapikan(g: Graph): Letak {
  const kembali = sambunganKembali(g), kolom: Record<string, number> = Object.fromEntries(g.node.map((n) => [n.id, 0]));
  for (let i = 0; i < g.node.length; i++) for (const s of g.sambungan) if (!kembali.has(s.id) && s.ke in kolom && s.dari in kolom) kolom[s.ke] = Math.max(kolom[s.ke], kolom[s.dari] + 1);
  const isi: Record<number, number> = {}, letak: Letak = {};
  for (const n of g.node) {
    const c = kolom[n.id], b = (isi[c] = (isi[c] ?? -1) + 1);
    letak[n.id] = { x: c * 350, y: b * 640 + (c % 2) * 300 };
  }
  return letak;
}

/** Batas putaran diisi dari bentuk graph: ada pada sambungan kembali, tidak ada pada yang lain. */
function tandaiKembali(g: Graph): Graph {
  const kembali = sambunganKembali(g);
  return {
    ...g, sambungan: g.sambungan.map((s) => {
      if (kembali.has(s.id)) return s.putaran_maks ? s : { ...s, putaran_maks: 2 };
      if (s.putaran_maks === undefined) return s;
      const { putaran_maks: _, ...sisa } = s;
      return sisa;
    }),
  };
}

interface DataNode extends Record<string, unknown> {
  n: NodeGraph; judul: string; masuk: { nama: string; wajib: boolean; terisi: boolean }[]; keluar: { nama: string; terusan: boolean }[]; salah: boolean; status?: StatusKerja;
}

function NodeKantor({ data, selected }: NodeProps<Node<DataNode>>) {
  const { n, judul, masuk, keluar, salah, status } = data;
  return (
    <div className="gn" data-jenis={n.jenis} data-dipilih={selected || undefined} data-salah={salah || undefined}>
      <header>{status && <TitikStatus status={status} info={NAMA_STATUS[status]} proses={status === "bekerja" || status === "merevisi"} />}<b>{judul}</b></header>
      <div className="gn-isi">
        {keluar.map((o) => (
          <div className="gn-baris keluar" key={`o${o.nama}`} data-terusan={o.terusan || undefined}>{o.nama}
            <Handle type="source" position={Position.Right} id={o.nama} aria-label={`Keluar: ${o.nama}`} /></div>
        ))}
        {n.peran && <p>{n.peran}</p>}
        {masuk.map((i) => (
          <div className="gn-baris masuk" key={`i${i.nama}`} data-kurang={(i.wajib && !i.terisi) || undefined}>
            <Handle type="target" position={Position.Left} id={i.nama} data-terisi={i.terisi || undefined} aria-label={`Masuk: ${i.nama}`} />{i.nama}{!i.wajib && <i>opsional</i>}</div>
        ))}
        {n.jenis !== "masuk" && <div className="gn-baris masuk lain"><Handle type="target" position={Position.Left} id="__lain" aria-label="Masuk: barang lain" />{n.jenis === "keluar" ? "hasil akhir" : "barang lain"}</div>}
      </div>
    </div>
  );
}

interface DataKabel extends Record<string, unknown> { s: Sambungan; utama: boolean; dasar: number; pilih: (id: string) => void }

function Kabel({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected }: EdgeProps<Edge<DataKabel>>) {
  const { s, utama, dasar, pilih } = data!;
  let jalur: string, lx: number, ly: number;
  if (s.putaran_maks) {
    // Kabel kembali lewat di bawah semua node yang dilaluinya, supaya tidak tertukar dengan alur maju.
    const bawah = (dasar - (sourceY + targetY) / 8) / 0.75;
    jalur = `M ${sourceX} ${sourceY} C ${sourceX + 130} ${bawah}, ${targetX - 130} ${bawah}, ${targetX} ${targetY}`;
    lx = (sourceX + targetX) / 2;
    ly = dasar;
  } else [jalur, lx, ly] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  return (
    <>
      <BaseEdge id={id} path={jalur} interactionWidth={18} className={`kabel${s.putaran_maks ? " kembali" : ""}${selected ? " dipilih" : ""}`} />
      {utama && (
        <EdgeLabelRenderer>
          <button className="label-kabel nodrag nopan" data-dipilih={selected || undefined} style={{ transform: `translate(-50%,-50%) translate(${lx}px,${ly}px)` }} onClick={(e) => { e.stopPropagation(); pilih(s.id); }}>
            {s.nama || "tanpa nama"}{s.putaran_maks ? `, maks ${s.putaran_maks}` : ""}
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

const jenisNode = { kantor: NodeKantor }, jenisKabel = { kabel: Kabel };
const Ubah = createContext<{ k: Keadaan; d: Dokumen; ubah: (f: (d: Dokumen) => Dokumen) => void; pilih: (p: Pilihan) => void }>(null!);

function Editor({ k, awal }: { k: Keadaan; awal: GraphTampil }) {
  const [d, setD] = useState<Dokumen>(() => ({ graph: awal.graph, letak: awal.graph.node.every((n) => awal.letak[n.id]) ? awal.letak : { ...rapikan(awal.graph), ...awal.letak } }));
  const [pilihan, setPilihan] = useState<Pilihan>(null);
  const [ukuran, setUkuran] = useState<Record<string, { width: number; height: number }>>({});
  const [menu, setMenu] = useState<{ x: number; y: number; posisi: { x: number; y: number } } | null>(null);
  const [tinjauan, setTinjauan] = useState<{ pertanyaan: string[]; usulan: string[] } | null>(null);
  const [sibuk, jalankan] = useAksi();
  const [meninjau, tinjau] = useAksi();
  const rf = useReactFlow(), kanvas = useRef<HTMLDivElement>(null), tikus = useRef({ x: 0, y: 0 });
  const lalu = useRef<Dokumen[]>([]), nanti = useRef<Dokumen[]>([]), kini = useRef(d), waktu = useRef(0), tunda = useRef<ReturnType<typeof setTimeout>>(undefined);
  const id = d.graph.id;
  kini.current = d;

  const kirimDraf = useCallback(() => {
    clearTimeout(tunda.current);
    tunda.current = undefined;
    return panggil("PUT", `graph/${id}`, kini.current);
  }, [id]);
  const pasang = useCallback((baru: Dokumen) => {
    kini.current = baru;
    setD(baru);
    clearTimeout(tunda.current);
    tunda.current = setTimeout(() => { kirimDraf().catch((e) => beriTahu((e as Error).message)); }, 600);
  }, [kirimDraf]);
  const ubah = useCallback((f: (d: Dokumen) => Dokumen) => {
    const lama = kini.current, baru = f(lama);
    // Ketikan beruntun dihitung satu langkah saat diurungkan. Menambah atau menghapus node dan kabel selalu langkah sendiri.
    const susunan = baru.graph.node.length !== lama.graph.node.length || baru.graph.sambungan.length !== lama.graph.sambungan.length;
    if (susunan || Date.now() - waktu.current > 700) lalu.current = [...lalu.current.slice(-60), lama];
    waktu.current = susunan ? 0 : Date.now();
    nanti.current = [];
    pasang({ ...baru, graph: tandaiKembali(baru.graph) });
  }, [pasang]);
  useEffect(() => () => { if (tunda.current) void kirimDraf().catch(() => {}); }, [kirimDraf]);

  const agen = useMemo(() => k.agen.flatMap((a) => a.agen ? [a.agen] : []), [k.agen]);
  const salah = useMemo(() => periksa(d.graph, agen), [d.graph, agen]);
  const { graph, letak } = d;

  const jalan = k.pekerjaan.find((p) => p.tahap === "berjalan" && p.rencana?.graph.id === id);
  const node = useMemo<Node<DataNode>[]>(() => {
    const daftar = daftarAgen(agen), { punya, terima } = barangNode(graph, agen);
    const bermasalah = new Set(salah.flatMap((s) => s.node ?? []));
    return graph.node.map((n) => {
      const def = daftar[n.agen ?? ""];
      const masuk = (def?.input ?? []).map((i) => ({ nama: i.nama, wajib: i.wajib, terisi: terima[n.id].has(i.nama) }));
      const tiba = new Set(graph.sambungan.filter((s) => s.ke === n.id).flatMap((s) => s.bawaan.map((b) => sebagai(s, b))));
      for (const b of tiba) if (!masuk.some((i) => i.nama === b)) masuk.push({ nama: b, wajib: true, terisi: true });
      const keluar = [...punya[n.id]].map((nama) => ({ nama, terusan: false }));
      // Barang yang diterima bisa diteruskan. Archon selalu menampilkannya karena tugasnya memang meneruskan hasil.
      if (n.jenis === "agen") for (const b of new Set([...(n.agen === TOWER ? terima[n.id] : []), ...graph.sambungan.filter((s) => s.dari === n.id).flatMap((s) => s.bawaan)])) if (!punya[n.id].has(b)) keluar.push({ nama: b, terusan: true });
      return {
        id: n.id, type: "kantor", measured: ukuran[n.id], position: letak[n.id] ?? { x: 0, y: 0 }, selected: pilihan?.jenis === "node" && pilihan.id === n.id, deletable: n.jenis !== "masuk",
        data: { n, judul: n.jenis === "masuk" ? "Input kantor" : n.jenis === "keluar" ? "Output kantor" : def?.nama ?? n.agen!, masuk, keluar: n.jenis === "keluar" ? [] : keluar, salah: bermasalah.has(n.id), status: jalan?.status[n.id] },
      };
    });
  }, [graph, letak, agen, salah, pilihan, jalan, ukuran]);

  const pilihSambungan = useCallback((x: string) => setPilihan({ jenis: "sambungan", id: x }), []);
  const dasarKembali = useMemo(() => {
    const kotak = graph.node.map((n) => ({ x: letak[n.id]?.x ?? 0, bawah: (letak[n.id]?.y ?? 0) + (ukuran[n.id]?.height ?? 200) }));
    return Object.fromEntries(graph.sambungan.filter((s) => s.putaran_maks).map((s, i) => {
      const a = letak[s.dari]?.x ?? 0, b = letak[s.ke]?.x ?? 0;
      return [s.id, Math.max(...kotak.filter((k) => k.x >= Math.min(a, b) && k.x <= Math.max(a, b)).map((k) => k.bawah)) + 40 + i * 44];
    }));
  }, [graph, letak, ukuran]);
  const kabel = useMemo<Edge<DataKabel>[]>(() => graph.sambungan.flatMap((s) => (s.putaran_maks ? s.bawaan.slice(0, 1) : s.bawaan).map((b, i) => ({
    id: `${s.id}::${b}`, source: s.dari, target: s.ke, sourceHandle: b, targetHandle: sebagai(s, b), type: "kabel",
    selected: pilihan?.jenis === "sambungan" && pilihan.id === s.id, data: { s, utama: i === 0, dasar: dasarKembali[s.id] ?? 0, pilih: pilihSambungan },
  }))), [graph, pilihan, pilihSambungan, dasarKembali]);

  const sambungkan = (c: Connection) => {
    const barang = c.sourceHandle!, target = graph.node.find((n) => n.id === c.target)!;
    const input = daftarAgen(agen)[target.agen ?? ""]?.input ?? [];
    const jadi = c.targetHandle && c.targetHandle !== "__lain" && input.some((i) => i.nama === c.targetHandle) ? c.targetHandle : barang;
    // Kabel kedua di antara dua node yang sama menambah bawaan; barang yang sudah dibawa membuat sambungan baru.
    const ada = graph.sambungan.find((s) => s.dari === c.source && s.ke === c.target && !s.bawaan.includes(barang));
    const idBaru = ada?.id ?? jadiId(`s${graph.sambungan.length + 1}`, graph.sambungan.map((s) => s.id));
    ubah(({ graph: g, letak }) => {
      const beri = (s: Sambungan): Sambungan => ({ ...s, bawaan: [...s.bawaan, barang], ...(jadi !== barang ? { sebagai: { ...s.sebagai, [barang]: jadi } } : {}) });
      return { letak, graph: { ...g, sambungan: ada ? g.sambungan.map((s) => s.id === ada.id ? beri(s) : s) : [...g.sambungan, beri({ id: idBaru, nama: target.jenis === "keluar" ? "serahkan" : "teruskan", dari: c.source, ke: c.target, pesan: target.jenis === "keluar" ? "Serahkan hasil kepada pengguna." : "", bawaan: [] })] } };
    });
    pilihSambungan(idBaru);
  };

  const hapusNode = (x: string[]) => ubah(({ graph: g, letak }) => ({ letak, graph: { ...g, node: g.node.filter((n) => !x.includes(n.id)), sambungan: g.sambungan.filter((s) => !x.includes(s.dari) && !x.includes(s.ke)) } }));
  const hapusSambungan = (x: string[]) => ubah(({ graph: g, letak }) => ({ letak, graph: { ...g, sambungan: g.sambungan.filter((s) => !x.includes(s.id)) } }));

  const tambahNode = (agenId: string | null) => {
    const posisi = menu!.posisi, idBaru = jadiId(agenId ?? "keluar", graph.node.map((n) => n.id));
    ubah(({ graph: g, letak }) => ({ letak: { ...letak, [idBaru]: posisi }, graph: { ...g, node: [...g.node, agenId ? { id: idBaru, jenis: "agen", agen: agenId } : { id: idBaru, jenis: "keluar" }] } }));
    setPilihan({ jenis: "node", id: idBaru });
    setMenu(null);
  };
  const bukaMenu = (x?: number, y?: number) => {
    const k = kanvas.current!.getBoundingClientRect();
    const px = x ?? k.left + k.width / 2 - 110, py = y ?? k.top + 90;
    setMenu({ x: Math.min(px - k.left, k.width - 250), y: Math.min(py - k.top, Math.max(0, k.height - 330)), posisi: rf.screenToFlowPosition({ x: px, y: py + (x === undefined ? 120 : 0) }) });
  };

  const urung = (maju: boolean) => {
    const dari = maju ? nanti : lalu, tujuan = maju ? lalu : nanti, x = dari.current.pop();
    if (!x) return;
    tujuan.current.push(kini.current);
    waktu.current = 0;
    pasang(x);
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const mengetik = (e.target as HTMLElement).closest?.("input, textarea, select, dialog");
      if (mengetik) return;
      if (e.shiftKey && e.key.toLowerCase() === "a" && !e.metaKey && !e.ctrlKey) { e.preventDefault(); bukaMenu(tikus.current.x || undefined, tikus.current.y || undefined); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); urung(e.shiftKey); }
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  });

  const lihat = (s: Salah) => {
    if (s.sambungan) pilihSambungan(s.sambungan);
    else if (s.node) { setPilihan({ jenis: "node", id: s.node }); void rf.fitView({ nodes: [{ id: s.node }], maxZoom: 1.1, duration: 250 }); }
    else setPilihan(null);
  };
  const simpan = () => jalankan(async () => {
    clearTimeout(tunda.current);
    tunda.current = undefined;
    const h = await panggil<{ salah: Salah[] }>("PUT", `graph/${id}`, { ...kini.current, simpan: true });
    if (h.salah.length) { beriTahu("Belum bisa disimpan. Perbaiki yang tertulis di daftar masalah."); lihat(h.salah[0]); }
    else beriTahu("Graph tersimpan. Agen di dalamnya sekarang aktif.");
  });
  const kembalikan = () => jalankan(async () => {
    if (!confirm("Buang semua perubahan sejak terakhir disimpan?")) return;
    clearTimeout(tunda.current);
    tunda.current = undefined;
    await panggil("DELETE", `graph/${id}/draf`);
    const { graph: g } = await panggil<Keadaan>("GET", "keadaan");
    const x = g.find((y) => y.graph.id === id)!;
    kini.current = { graph: x.graph, letak: { ...rapikan(x.graph), ...x.letak } };
    setD(kini.current);
    setPilihan(null);
  });

  const status = awal.adaDraf ? (awal.tersimpan ? "Ada perubahan yang belum disimpan" : "Draf, belum dipakai") : "Tersimpan";
  return (
    <Ubah.Provider value={{ k, d, ubah, pilih: setPilihan }}>
      <div className="graf">
        <div className="graf-kanvas" ref={kanvas} onPointerMove={(e) => { tikus.current = { x: e.clientX, y: e.clientY }; }}>
          <ReactFlow nodes={node} edges={kabel} nodeTypes={jenisNode} edgeTypes={jenisKabel} fitView fitViewOptions={PAS} minZoom={0.2} maxZoom={1.8}
            onNodesChange={(c) => {
              const besar = c.getByType("dimensions").flatMap((x) => x.dimensions ? [[x.id, x.dimensions] as const] : []);
              if (besar.length) setUkuran((u) => ({ ...u, ...Object.fromEntries(besar) }));
              const pindah = c.getByType("position").flatMap((x) => x.position ? [[x.id, x.position] as const] : []);
              if (pindah.length) ubah(({ graph, letak }) => ({ graph, letak: { ...letak, ...Object.fromEntries(pindah) } }));
              for (const x of c.getByType("select")) if (x.selected) setPilihan({ jenis: "node", id: x.id });
            }}
            onEdgeClick={(_, e) => pilihSambungan(e.id.split("::")[0])}
            onPaneClick={() => { setPilihan(null); setMenu(null); }}
            onConnect={sambungkan} isValidConnection={(c) => c.source !== c.target} connectionRadius={34}
            onBeforeDelete={async ({ nodes, edges }) => {
              if (nodes.length) hapusNode(nodes.map((n) => n.id));
              else if (edges.length) hapusSambungan(edges.map((e) => e.id.split("::")[0]));
              setPilihan(null);
              return false;
            }}
            className="light" deleteKeyCode={["Delete", "Backspace", "x"]} selectionKeyCode={null} multiSelectionKeyCode={null}>
            <Background variant={BackgroundVariant.Dots} gap={24} size={1.4} color="var(--titik-kanvas)" />
            <Controls showInteractive={false} position="bottom-left" />
          </ReactFlow>
          <div className="graf-alat">
            <PilihGraph k={k} id={id} />
            <button className="tepi" onClick={() => bukaMenu()} title="Shift+A">Tambah node</button>
            <button className="tepi" onClick={() => { ubah(({ graph }) => ({ graph, letak: rapikan(graph) })); setTimeout(() => rf.fitView({ ...PAS, duration: 250 }), 50); }}>Rapikan</button>
            <button className="tepi" disabled={meninjau} onClick={() => tinjau(async () => { if (tunda.current) await kirimDraf(); setTinjauan(await panggil("POST", `graph/${id}/tinjau`)); setPilihan(null); })}>{meninjau ? "Archon membaca" : "Minta tinjauan"}</button>
            <button className="tombol" disabled={sibuk || (!awal.adaDraf && awal.tersimpan && !tunda.current)} onClick={simpan}>Simpan</button>
            <span className="graf-status">{status}</span>
            {awal.adaDraf && awal.tersimpan && <button className="polos" disabled={sibuk} onClick={kembalikan}>Buang perubahan</button>}
          </div>
          {menu && <MenuNode k={k} x={menu.x} y={menu.y} pilih={tambahNode} tutup={() => setMenu(null)} />}
        </div>
        <aside className="graf-sisi" aria-label="Isi yang dipilih">
          {pilihan?.jenis === "sambungan" ? <SisiSambungan key={pilihan.id} id={pilihan.id} hapus={() => { hapusSambungan([pilihan.id]); setPilihan(null); }} />
            : pilihan?.jenis === "node" ? <SisiNode key={pilihan.id} id={pilihan.id} hapus={() => { hapusNode([pilihan.id]); setPilihan(null); }} />
            : <SisiGraph tersimpan={awal.tersimpan} />}
          {tinjauan && (
            <section><h2>Tinjauan Archon</h2>
              {!tinjauan.pertanyaan.length && !tinjauan.usulan.length && <p>Alurnya sudah jelas. Tidak ada usulan.</p>}
              {!!tinjauan.pertanyaan.length && <><h3>Perlu diperjelas</h3><ul>{tinjauan.pertanyaan.map((x) => <li key={x}>{x}</li>)}</ul></>}
              {!!tinjauan.usulan.length && <><h3>Usulan</h3><ul>{tinjauan.usulan.map((x) => <li key={x}>{x}</li>)}</ul><small>Usulan tidak diterapkan otomatis.</small></>}
              <button className="polos" onClick={() => setTinjauan(null)}>Tutup tinjauan</button></section>
          )}
          <section><h2>{salah.length ? `${salah.length} masalah` : "Tidak ada masalah"}</h2>
            {salah.length ? <ul className="masalah">{salah.map((s, i) => <li key={i}><button className="tautan" onClick={() => lihat(s)}>{s.pesan}</button></li>)}</ul> : <p>Graph ini siap disimpan dan dipakai.</p>}
          </section>
        </aside>
      </div>
    </Ubah.Provider>
  );
}

function PilihGraph({ k, id }: { k: Keadaan; id?: string }) {
  const [sibuk, jalankan] = useAksi();
  // Namanya langsung bisa diganti di panel samping.
  const buat = () => jalankan(async () => { const h = await panggil<{ id: string }>("POST", "graph", { nama: "Graph baru" }); ke("graph", h.id); });
  return (
    <>
      {!!k.graph.length && <select aria-label="Graph yang dibuka" value={id} onChange={(e) => ke("graph", e.target.value)}>{k.graph.map((g) => <option key={g.graph.id} value={g.graph.id}>{g.graph.nama}</option>)}</select>}
      <button className="tepi" disabled={sibuk} onClick={buat}>Graph baru</button>
    </>
  );
}

function MenuNode({ k, x, y, pilih, tutup }: { k: Keadaan; x: number; y: number; pilih: (agen: string | null) => void; tutup: () => void }) {
  const [cari, setCari] = useState("");
  const bisa = [{ id: TOWER, nama: "Archon" }, ...k.agen.flatMap((a) => a.agen && a.agen.status !== "nonaktif" ? [{ id: a.id, nama: a.agen.nama }] : [])].filter((a) => a.nama.toLowerCase().includes(cari.toLowerCase()));
  const belum = k.agen.filter((a) => !a.agen && a.usulan).length;
  return (
    <div className="menu-node" style={{ left: x, top: y }} onKeyDown={(e) => { if (e.key === "Escape") tutup(); }}>
      <input autoFocus aria-label="Cari agen" placeholder="Cari agen" value={cari} onChange={(e) => setCari(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && bisa[0]) { e.preventDefault(); pilih(bisa[0].id); } }} />
      <ul>{bisa.map((a) => <li key={a.id}><button onClick={() => pilih(a.id)}>{a.nama}</button></li>)}
        {"output kantor".includes(cari.toLowerCase()) && <li><button onClick={() => pilih(null)}>Output kantor</button></li>}</ul>
      {belum > 0 && <small>{belum} agen belum disetujui, jadi belum bisa dipakai.</small>}
    </div>
  );
}

const judulNode = (k: Keadaan, n?: NodeGraph) => n?.jenis === "masuk" ? "Input kantor" : n?.jenis === "keluar" ? "Output kantor" : namaAgen(k, n?.agen);

function SisiSambungan({ id, hapus }: { id: string; hapus: () => void }) {
  const { k, d: { graph }, ubah } = useContext(Ubah);
  const s = graph.sambungan.find((x) => x.id === id);
  if (!s) return null;
  const agen = k.agen.flatMap((a) => a.agen ? [a.agen] : []), { punya, terima } = barangNode(graph, agen);
  const target = graph.node.find((n) => n.id === s.ke), input = daftarAgen(agen)[target?.agen ?? ""]?.input ?? [];
  const tersedia = [...new Set([...punya[s.dari], ...terima[s.dari], ...s.bawaan])];
  const atur = (x: Partial<Sambungan>) => ubah(({ graph: g, letak }) => ({
    letak, graph: { ...g, sambungan: g.sambungan.map((v) => {
      if (v.id !== id) return v;
      const baru = { ...v, ...x };
      if (!baru.syarat) delete baru.syarat;
      const nama = Object.entries(baru.sebagai ?? {}).filter(([b, j]) => baru.bawaan.includes(b) && b !== j);
      if (nama.length) baru.sebagai = Object.fromEntries(nama); else delete baru.sebagai;
      return baru;
    }) },
  }));
  return (
    <section>
      <h1>{judulNode(k, graph.node.find((n) => n.id === s.dari))} ke {judulNode(k, target)}</h1>
      <Isian label="Dikirim sebagai apa?" bantu="Nama sambungan, misalnya: teruskan, kembalikan sebagai revisi."><input value={s.nama} onChange={(e) => atur({ nama: e.target.value })} /></Isian>
      <Isian label="Apa yang harus dilakukan penerima?"><textarea rows={3} value={s.pesan} onChange={(e) => atur({ pesan: e.target.value })} /></Isian>
      <fieldset><legend>Yang dibawa</legend>
        {tersedia.map((b) => (
          <div key={b} className="bawaan">
            <label className="centang"><input type="checkbox" checked={s.bawaan.includes(b)} onChange={(e) => atur({ bawaan: e.target.checked ? [...s.bawaan, b] : s.bawaan.filter((x) => x !== b) })} /> {b}</label>
            {s.bawaan.includes(b) && !!input.length && (
              <select aria-label={`${b} diterima sebagai`} value={sebagai(s, b)} onChange={(e) => atur({ sebagai: { ...s.sebagai, [b]: e.target.value } })}>
                {!input.some((i) => i.nama === b) && <option value={b}>sebagai bahan tambahan</option>}
                {input.map((i) => <option key={i.nama} value={i.nama}>sebagai {i.nama}</option>)}
              </select>
            )}
          </div>
        ))}
      </fieldset>
      <Isian label="Kapan dipakai?" bantu="Kosongkan jika selalu dipakai."><textarea rows={2} value={s.syarat ?? ""} placeholder="misalnya: Ada temuan." onChange={(e) => atur({ syarat: e.target.value })} /></Isian>
      {s.putaran_maks !== undefined && (
        <Isian label="Batas putaran" bantu="Sambungan ini kembali ke agen yang sudah dilewati. Setelah batasnya habis, kamu yang memutuskan.">
          <input type="number" min={1} max={20} value={s.putaran_maks} onChange={(e) => atur({ putaran_maks: Math.max(1, Math.min(20, Math.round(Number(e.target.value)) || 1)) })} />
        </Isian>
      )}
      <button className="polos bahaya" onClick={hapus}>Hapus sambungan</button>
    </section>
  );
}

function SisiNode({ id, hapus }: { id: string; hapus: () => void }) {
  const { k, d: { graph }, ubah } = useContext(Ubah);
  const n = graph.node.find((x) => x.id === id);
  const [nama, setNama] = useState(() => graph.input.join("\n"));
  if (!n) return null;
  const atur = (x: Partial<NodeGraph>) => ubah(({ graph: g, letak }) => ({
    letak, graph: { ...g, node: g.node.map((v) => {
      if (v.id !== id) return v;
      const baru = { ...v, ...x };
      if (!baru.peran) delete baru.peran;
      if (baru.mulai_saat !== "salah_satu") delete baru.mulai_saat;
      return baru;
    }) },
  }));
  // Mengganti nama input ikut mengganti nama yang dibawa sambungan dari node ini.
  const aturInput = (t: string) => {
    setNama(t);
    const baru = [...new Set(baris(t))];
    ubah(({ graph: g, letak }) => {
      const ganti = baru.length === g.input.length ? Object.fromEntries(g.input.map((x, i) => [x, baru[i]])) : {};
      return { letak, graph: { ...g, input: baru, sambungan: g.sambungan.map((s) => {
        if (s.dari !== id) return s;
        const nama: Record<string, string> = Object.fromEntries(s.bawaan.map((b) => [ganti[b] ?? b, sebagai(s, b)]).filter(([b, j]) => b !== j));
        const { sebagai: _, ...sisa } = s;
        return { ...sisa, bawaan: s.bawaan.map((b) => ganti[b] ?? b), ...(Object.keys(nama).length && Object.values(nama).some((j) => !g.input.includes(j)) ? { sebagai: nama } : {}) };
      }) } };
    });
  };
  const maju = graph.sambungan.filter((s) => s.ke === id && s.putaran_maks === undefined).length;
  return (
    <section>
      <h1>{judulNode(k, n)}</h1>
      {n.jenis === "masuk" && <Isian label="Bahan yang masuk ke kantor" bantu="Satu nama per baris."><textarea rows={3} value={nama} onChange={(e) => aturInput(e.target.value)} /></Isian>}
      {n.jenis === "keluar" && <p>Barang yang sampai di sini diserahkan kepadamu sebagai hasil pekerjaan.</p>}
      {n.agen && (
        <>
          <p>{n.agen === TOWER ? "Memvalidasi hasil yang dibawa kepadanya. Keputusannya lolos, kembalikan, atau tanya pengguna." : k.agen.find((a) => a.id === n.agen)?.agen?.deskripsi} <a href={`#/agen/${n.agen}`}>Buka agen</a></p>
          <Isian label="Arahan khusus di graph ini (opsional)"><textarea rows={3} value={n.peran ?? ""} onChange={(e) => atur({ peran: e.target.value })} /></Isian>
          {maju > 1 && <Isian label="Mulai bekerja saat"><select value={n.mulai_saat ?? "semua"} onChange={(e) => atur({ mulai_saat: e.target.value as "semua" | "salah_satu" })}><option value="semua">semua kiriman sudah tiba</option><option value="salah_satu">salah satu kiriman tiba</option></select></Isian>}
        </>
      )}
      {n.jenis !== "masuk" && <button className="polos bahaya" onClick={hapus}>Hapus node</button>}
    </section>
  );
}

function SisiGraph({ tersimpan }: { tersimpan: boolean }) {
  const { k, d: { graph }, ubah } = useContext(Ubah);
  const [larangan, setLarangan] = useState(() => graph.larangan?.join("\n") ?? "");
  const [sibuk, jalankan] = useAksi();
  const atur = (x: Partial<Graph>) => ubah(({ graph: g, letak }) => ({ letak, graph: { ...g, ...x } }));
  const hapus = () => {
    if (confirm(`Hapus graph ${graph.nama}? ${tersimpan ? "Agen yang hanya terhubung lewat graph ini tidak akan menerima pekerjaan lagi." : ""}`)) {
      void jalankan(async () => { await panggil("DELETE", `graph/${graph.id}`); ke("graph", k.graph.find((g) => g.graph.id !== graph.id)?.graph.id ?? ""); });
    }
  };
  return (
    <section>
      <h1>{graph.nama || "Tanpa nama"}</h1>
      <Isian label="Nama graph"><input value={graph.nama} onChange={(e) => atur({ nama: e.target.value })} /></Isian>
      <Isian label="Tujuan" bantu="Archon memakai ini untuk memilih graph yang cocok."><textarea rows={3} value={graph.tujuan} onChange={(e) => atur({ tujuan: e.target.value })} /></Isian>
      <Isian label="Larangan di graph ini (opsional)" bantu="Satu per baris."><textarea rows={2} value={larangan} onChange={(e) => { setLarangan(e.target.value); atur({ larangan: baris(e.target.value) }); }} /></Isian>
      <p><small>Tarik kabel dari titik di kanan node ke titik di kiri node lain. Shift+A menambah node, X menghapus yang dipilih, Cmd+Z mengurungkan.</small></p>
      <button className="polos bahaya" disabled={sibuk} onClick={hapus}>Hapus graph</button>
    </section>
  );
}

export default function HalamanGraph({ k, id }: { k: Keadaan; id?: string }) {
  const g = id ? k.graph.find((x) => x.graph.id === id) : k.graph[0];
  if (!g) {
    return (
      <main className="halaman">
        <h1>{id ? "Graph tidak ditemukan" : "Belum ada graph"}</h1>
        <p>Graph menentukan pekerjaan satu agen diteruskan atau dikembalikan ke siapa. Agen baru mulai bekerja setelah terhubung di sini.</p>
        <div className="kaki"><PilihGraph k={k} id={id} /></div>
      </main>
    );
  }
  return <main className="graf-halaman"><ReactFlowProvider key={g.graph.id}><Editor k={k} awal={g} /></ReactFlowProvider></main>;
}
