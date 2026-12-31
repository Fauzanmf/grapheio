// Menulis SKILL.md dari definisi agen, dengan bentuk di kantor/definisi/AGEN-BARU.md.
import type { Agen } from "./tipe.ts";

const daftar = (x: string[] | undefined, kosong: string) => x?.length ? x.map((i) => `- ${i}`).join("\n") : kosong;

export function tulisSkill(a: Agen): string {
  const masuk = a.input.map((i) => `- **${i.nama}** (${i.bentuk}, ${i.wajib ? "wajib" : "opsional"})${i.contoh ? `: contoh ${i.contoh}` : ""}`).join("\n");
  const kerja = a.pekerjaan.map((x, n) => `${n + 1}. ${x}`).join("\n");
  const keluar = a.output.map((o) => [
    `- **${o.nama}** (${o.bentuk})`,
    ...o.selesai_jika.map((s) => `  - Selesai jika: ${s}`),
    `  - Tindakan tambahan: ${o.tindakan_tambahan?.join("; ") || "tidak ada"}`,
  ].join("\n")).join("\n");
  return `---
name: ${a.id}
description: ${JSON.stringify(a.deskripsi)}
---

# ${a.nama}

${a.deskripsi} ATURAN-DASAR.md berlaku penuh.

## Input
${masuk}

## Pekerjaan
${kerja}

## Output
${keluar}

## Alat
${daftar(a.alat, "Hanya input yang diterima.")}

## Larangan
${daftar(a.larangan, "Tidak ada tambahan.")}

## Asumsi
${daftar(a.asumsi, "Tidak ada.")}
`;
}
