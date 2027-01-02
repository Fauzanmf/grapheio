// Kunci kantor. Nilainya ditulis di .env sebagai GRAPHEIO_KUNCI. Tanpa nilai itu, kantor terbuka seperti biasa.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { Tolak } from "./simpanan.ts";

const UMUR_SESI = 30 * 24 * 60 * 60;
const SALAH_MAKS = 5;
const JEDA = 30_000;

/** Variabel dari Terminal didahulukan. Kuncinya lalu dihapus dari lingkungan, supaya tidak terbawa ke proses agen. */
export function bacaKunci(berkas: string): string {
  const dariBerkas = existsSync(berkas) ? parseEnv(readFileSync(berkas, "utf8")).GRAPHEIO_KUNCI : undefined;
  const kunci = process.env.GRAPHEIO_KUNCI ?? dariBerkas ?? "";
  delete process.env.GRAPHEIO_KUNCI;
  return kunci.trim();
}

const sama = (a: string, b: string) => {
  const sidik = (x: string) => createHash("sha256").update(x).digest();
  return timingSafeEqual(sidik(a), sidik(b));
};

/** Cookie berisi batas waktu dan tanda tangannya, bukan kuncinya. Mengganti kunci membatalkan semua sesi lama. */
export function pasangKunci(kunci: string, port: number, sekarang = Date.now) {
  const nama = `grapheio_${port}`;
  const tanda = (batas: string) => createHmac("sha256", kunci).update(`sesi:${batas}`).digest("hex");
  const cookie = (isi: string, umur: number) => `${nama}=${isi}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${umur}`;
  let salah = 0, tahan = 0;
  return {
    aktif: !!kunci,
    sah(header = ""): boolean {
      if (!kunci) return true;
      const isi = header.split(/;\s*/).find((c) => c.startsWith(`${nama}=`))?.slice(nama.length + 1) ?? "";
      const [batas, ttd = ""] = isi.split(".");
      return sama(ttd, tanda(batas)) && Number(batas) > sekarang();
    },
    /** Mengembalikan isi Set-Cookie. */
    masuk(coba: unknown): string {
      if (sekarang() < tahan) throw new Tolak("Terlalu banyak percobaan. Tunggu 30 detik, lalu coba lagi.");
      if (!kunci || !sama(String(coba ?? "").trim(), kunci)) {
        if (++salah >= SALAH_MAKS) { salah = 0; tahan = sekarang() + JEDA; }
        throw new Tolak("Kuncinya tidak cocok.");
      }
      salah = 0;
      const batas = String(sekarang() + UMUR_SESI * 1000);
      return cookie(`${batas}.${tanda(batas)}`, UMUR_SESI);
    },
    keluar: () => cookie("", 0),
  };
}
