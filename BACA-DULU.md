# Grapheio

Klik dua kali `Buka Kantor.command`, atau jalankan `npm start`, lalu buka http://localhost:4700. Hentikan dengan Ctrl+C di jendela Terminal-nya.

Butuh Node 23.6 atau lebih baru, dan perintah `claude` yang sudah masuk akun. Semua agen memakai kuota akun itu.

## Isi folder

| Folder | Isi |
|---|---|
| `kantor/` | Semua data kantor sebagai berkas biasa: aturan, agen, ruangan (`ruangan.json`), graph, catatan, dan pekerjaan |
| `bersama/` | Pemeriksaan graph, penjalan graph, dan penulis SKILL.md. Dipakai server dan halaman |
| `server/` | Server lokal dan panggilan ke Claude |
| `src/` | Halaman: denah isometrik 2D (`Dunia.tsx`, `tata.ts`, `muat.ts`, `kamera.ts`, `tema.ts`, `orang.tsx`, `iso.tsx`), editor graph, form, dan pekerjaan |
| `tes/` | Uji penjalan graph dan tata letak ruangan. Jalankan dengan `npm test` |

## Yang perlu diketahui

- Server hanya bisa dibuka dari komputer ini.
- Kantor dikunci dengan `GRAPHEIO_KUNCI` di `.env`. Salin `.env.example` menjadi `.env`, isi kuncinya, lalu jalankan ulang server. Sesi berlaku 30 hari, dan mengganti kunci mengeluarkan semua sesi. Jika dikosongkan, kantor terbuka tanpa kunci.
- Setiap agen berjalan terpisah. Ia hanya bisa membaca berkas yang diserahkan kepadanya, dan mencari di web jika definisinya mengizinkan.
- Belum ada alat untuk bertindak ke luar kantor, seperti mengirim email. `tindakan_tambahan` ditampilkan, tetapi tidak dijalankan.
- Spreadsheet diterima dan dihasilkan sebagai CSV.
- `PORT` mengganti port, dan `KANTOR_DIR` mengganti folder data.
