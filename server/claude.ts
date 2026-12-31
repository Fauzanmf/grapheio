// Memanggil Claude lewat perintah `claude` yang sudah masuk akun di komputer ini.
// Setiap panggilan berdiri sendiri: tanpa setelan, plugin, dan MCP pengguna, dan hanya bisa membaca folder kerjanya.
import { spawn } from "node:child_process";
import { setelan, Tolak } from "./simpanan.ts";

const SEKALIGUS = 3;
const BATAS_WAKTU = 20 * 60_000;

let jalan = 0;
const tunggu: (() => void)[] = [];
async function giliran() {
  if (jalan >= SEKALIGUS) await new Promise<void>((r) => tunggu.push(r));
  else jalan++;
}
function lepas() { const r = tunggu.shift(); if (r) r(); else jalan--; }

function lingkungan() {
  // Dibersihkan agar panggilan tidak mewarisi sesi Claude lain yang kebetulan menjalankan server ini.
  return Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|ANTHROPIC_BASE_URL)/.test(k)));
}

export interface Panggilan {
  sistem: string;
  pesan: string;
  skema: object;
  folder: string;
  web?: boolean;
  batal?: AbortSignal;
}

export async function tanyaClaude<T>(p: Panggilan): Promise<T> {
  await giliran();
  try {
    if (p.batal?.aborted) throw new Error("dibatalkan");
    return await panggil<T>(p);
  } finally { lepas(); }
}

function panggil<T>({ sistem, pesan, skema, folder, web, batal }: Panggilan): Promise<T> {
  const alat = web ? "Read,WebSearch" : "Read";
  const arg = ["-p", "--restricted", "--safe-mode", "--strict-mcp-config", "--no-session-persistence",
    "--permission-mode", "dontAsk", "--tools", alat, "--allowedTools", alat, "--model", setelan().model,
    "--output-format", "json", "--system-prompt", sistem, "--json-schema", JSON.stringify(skema)];
  return new Promise((ok, gagal) => {
    const anak = spawn(process.env.CLAUDE_BIN ?? "claude", arg, { cwd: folder, env: lingkungan(), signal: batal, timeout: BATAS_WAKTU });
    let keluar = "", galat = "";
    anak.stdout.setEncoding("utf8").on("data", (d) => { keluar += d; });
    anak.stderr.setEncoding("utf8").on("data", (d) => { galat += d; });
    anak.on("error", (e: NodeJS.ErrnoException) => gagal(e.code === "ENOENT"
      ? new Tolak("Perintah `claude` tidak ditemukan di komputer ini. Pasang Claude Code, lalu coba lagi.") : e));
    anak.on("close", (kode, sinyal) => {
      let h: any;
      try { h = JSON.parse(keluar); } catch { /* ditangani di bawah */ }
      if (h?.structured_output && !h.is_error) return ok(h.structured_output as T);
      if (sinyal) return gagal(new Tolak("Claude tidak selesai dalam 20 menit dan dihentikan."));
      const sebab = String(h?.result ?? h?.errors?.join("; ") ?? galat ?? "").trim().slice(0, 400);
      gagal(new Tolak(/log ?in|authenticat|401/i.test(sebab)
        ? "Claude belum masuk akun di komputer ini. Jalankan `claude` di Terminal dan masuk, lalu coba lagi."
        : `Claude tidak memberi hasil${sebab ? `: ${sebab}` : ` (kode ${kode}).`}`));
    });
    anak.stdin.on("error", () => {});
    anak.stdin.end(pesan);
  });
}

// Pembantu untuk menulis skema.
export const S = {
  teks: { type: "string" } as const,
  ya: { type: "boolean" } as const,
  pilih: (...x: string[]) => ({ type: "string", enum: x }) as const,
  daftar: (items: object, tambahan: object = {}) => ({ type: "array", items, ...tambahan }) as const,
  objek: (properties: Record<string, object>, opsional: string[] = []) => ({
    type: "object", properties, required: Object.keys(properties).filter((k) => !opsional.includes(k)), additionalProperties: false,
  }) as const,
};
