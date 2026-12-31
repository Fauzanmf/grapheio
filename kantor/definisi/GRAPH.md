# Alur kerja graph

Graph menentukan siapa mengerjakan apa, ke mana hasil pergi, dan apa arti setiap perpindahan. Hanya pengguna yang mengubah graph. Archon boleh mengusulkan perubahan.

## Node

| Isian | Keterangan |
|---|---|
| `id` | Unik di dalam graph |
| `jenis` | `masuk` (input kantor), `agen`, atau `keluar` (output kantor) |
| `agen` | Agen yang menjalankan node, hanya untuk jenis `agen` |
| `peran` | Arahan khusus untuk node ini, opsional |
| `mulai_saat` | `semua`: menunggu semua sambungan maju yang aktif. `salah_satu`: mulai saat satu tiba. Bawaan: `semua` |

Agen yang sama boleh menjalankan beberapa node dan dipakai di banyak graph. Archon juga dapat menjadi node. Di situlah validasi oleh Archon terjadi, jika pengguna menginginkannya. Outputnya bernama `keputusan validasi`.

## Sambungan

Tidak ada daftar jenis sambungan. Pengguna memberi nama dan arti sendiri, misalnya "teruskan", "kembalikan sebagai revisi", atau "minta pendapat hukum".

| Isian | Wajib | Pertanyaan yang dijawab |
|---|---|---|
| `nama` | Ya | Sebagai apa pekerjaan ini dikirim? |
| `dari`, `ke` | Ya | Dari node mana ke node mana? |
| `pesan` | Ya | Apa yang harus dilakukan penerima? |
| `bawaan` | Ya | Output apa yang dibawa? |
| `sebagai` | Tidak | Dengan nama apa bawaan itu diterima? Diisi bila nama output pengirim berbeda dari nama input penerima. Kosong berarti namanya sama |
| `syarat` | Tidak | Kapan sambungan ini dipakai? Kosong berarti selalu |
| `putaran_maks` | Hanya untuk sambungan kembali | Berapa kali boleh dipakai per pekerjaan? Bawaan: 2 |

`putaran_maks` adalah satu-satunya pembeda teknis. Sambungan yang mengarah ke node yang sudah dilewati adalah **sambungan kembali** dan wajib punya batas. Aplikasi mengenalinya dari bentuk graph dan mengisi angka 2, sehingga pengguna tidak perlu memilih jenis.

## Graph menghubungkan agen

Agen baru tidak menerima apa pun sampai ada graph yang menghubungkannya dengan agen lain. Menyimpan graph yang valid mengubah agen `belum_terhubung` di dalamnya menjadi `aktif`. Susunan atasan dan bawahan juga dibaca dari graph, bukan dari definisi agen.

## Cara graph berjalan

1. Setelah sebuah node selesai, agennya menyebut sambungan mana yang syaratnya terpenuhi (`sambungan_dipilih` di laporan). Sambungan itu dijalankan bersama semua sambungan tanpa syarat.
   - Satu sambungan: berurutan.
   - Beberapa sambungan tanpa syarat: bekerja bersamaan.
   - Sambungan dengan syarat: bercabang.
2. Cabang yang syaratnya tidak terpenuhi dianggap tidak aktif dan tidak ditunggu oleh node penggabung.
3. Node yang menerima sambungan kembali langsung bekerja dengan status `merevisi`, tanpa menunggu input lain. Node sesudahnya kemudian berjalan ulang dengan hasil terbaru.
4. Jika sebuah node memilih sambungan maju dan sambungan kembali sekaligus, sambungan kembali yang dijalankan. Hasil maju menunggu sampai node itu selesai lagi.
5. Jika tidak ada syarat yang terpenuhi, pekerjaan berhenti dan masuk ke Archon.
6. Jika `putaran_maks` habis, pekerjaan menunggu pengguna.
7. Pekerjaan selesai ketika node `keluar` menerima semua hasil aktif yang ditujukan kepadanya.

## Pemeriksaan sebelum graph disimpan

- Ada tepat satu node `masuk` dan minimal satu node `keluar`.
- Setiap node dapat dicapai dari `masuk` dan punya jalan ke `keluar`.
- Definisi setiap agen yang dipakai sudah disetujui (`belum_terhubung` atau `aktif`).
- Setiap agen terhubung dengan minimal satu agen lain, termasuk Archon. Terhubung hanya ke node `masuk` dan `keluar` belum cukup.
- Setiap `bawaan` adalah output node pengirim, atau sesuatu yang sudah diterimanya.
- Setiap input wajib sebuah agen dibawa oleh sambungan yang masuk ke nodenya, dengan nama yang sama atau lewat `sebagai`.
- Setiap putaran punya sambungan dengan `putaran_maks`.

Bertanya balik hanya jika pemeriksaan ini gagal, `pesan` tidak menjelaskan tugas penerima, atau dua `syarat` dari node yang sama dapat dibaca bertentangan.

## Contoh: membuat test case aplikasi

```mermaid
flowchart LR
  masuk([Input]) -->|bahan aplikasi| analis[Analis aplikasi]
  analis -->|teruskan| penulis[Penulis test case]
  penulis -->|minta diperiksa| pemeriksa[Pemeriksa cakupan]
  pemeriksa -->|minta validasi| tower[Archon]
  tower -->|serahkan| keluar([Output])
  penulis -.->|minta penjelasan, maks 2| analis
  pemeriksa -.->|kembalikan sebagai revisi, maks 2| penulis
  tower -.->|kembalikan karena tidak sesuai, maks 2| penulis
```

Versi lengkapnya ada di `contoh/test-case-aplikasi.json`. Bentuk datanya ada di `skema.json`, bagian `graph`.
