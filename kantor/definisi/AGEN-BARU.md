# Menambah agen baru

Pengguna mengisi definisi di aplikasi. Sistem memeriksanya, bertanya bila perlu, menulis SKILL.md, lalu menunggu persetujuan pengguna.

## Isian

| Isian | Wajib | Keterangan |
|---|---|---|
| `nama` | Ya | Nama yang tampil pada karakter |
| `deskripsi` | Ya | Untuk apa agen ini ada dan kapan dipakai |
| `input` | Ya, minimal satu | Nama, bentuk, wajib atau tidak, dan contoh |
| `pekerjaan` | Ya | Langkah atau penjelasan apa yang dilakukan pada input |
| `output` | Ya, minimal satu | Nama, bentuk, kriteria selesai, dan tindakan tambahan bila ada |
| `alat` | Tidak | Alat, aplikasi, dan data yang boleh dipakai. Kosong berarti hanya input yang diterima |
| `larangan` | Tidak | Tambahan untuk larangan kantor |
| `id` | Otomatis | Dari nama: huruf kecil, angka, dan tanda hubung, maksimal 64 karakter |

Atasan, pemberi tugas, dan tujuan hasil tidak diisi di sini. Semuanya ditentukan graph, sehingga agen yang sama dapat dipakai di beberapa alur.

**Agen yang baru dibuat berdiri sendiri.** Agen itu tidak punya atasan dan tidak menerima perintah, input, atau pesan apa pun, termasuk dari Archon, sampai graph menghubungkannya dengan agen lain.

## Kapan sistem bertanya balik

Bertanya hanya jika salah satu jawaban di bawah ini "tidak":

1. **Input**: apakah jelas apa yang diterima, dan apakah agen dapat membacanya?
2. **Pekerjaan**: bisakah dua orang membaca penjelasannya dan mengerjakan hal yang sama?
3. **Output**: apakah jelas bentuk hasilnya dan kapan hasil itu dianggap selesai?
4. **Kecukupan**: apakah output bisa dibuat dari input dan alat yang tersedia?
5. **Tindakan**: jika ada tindakan ke luar, berbiaya, atau tidak bisa dibatalkan, apakah tujuan dan batasnya jelas?
6. **Larangan**: apakah pekerjaannya bebas dari pertentangan dengan larangan?

Cara bertanya:
- Tanyakan semua yang menghalangi sekaligus, dengan pilihan jawaban dan satu saran bila memungkinkan.
- Hal lain yang belum jelas diisi dengan asumsi yang ditandai, sehingga pengguna dapat mengubahnya saat menyetujui.
- Kemiripan dengan agen lain bukan alasan untuk bertanya atau menolak.

Contoh: untuk "agen yang mengecek laporan", tanyakan "Apa yang membuat laporan dianggap lolos?". Jangan tanyakan gaya bahasanya, cukup tulis sebagai asumsi.

## Tahap

`draf` → `perlu_jawaban` (hanya jika ada yang menghalangi) → `menunggu_persetujuan` → `belum_terhubung` → `aktif` → `nonaktif`

- Setelah pengguna menyetujui definisinya, agen berstatus `belum_terhubung`: sudah ada di kantor, tetapi tidak bisa diberi pekerjaan.
- Agen menjadi `aktif` ketika pengguna menyimpan graph yang menghubungkannya dengan agen lain. Sejak itu agen hanya menerima apa yang dibawa sambungannya.
- Jika sambungan terakhirnya dihapus dari semua graph, agen kembali ke `belum_terhubung`.
- Perubahan pada agen aktif kembali ke `menunggu_persetujuan`, dan versi lama tetap dipakai sampai perubahan disetujui.

## SKILL.md yang dihasilkan

Simpan di `agen/<id>/SKILL.md`:

```markdown
---
name: <id>
description: <apa yang dilakukan agen dan kapan dipakai, maksimal 1024 karakter>
---

# <nama>

<Peran dalam satu atau dua kalimat.> ATURAN-DASAR.md berlaku penuh.

## Input
- **<nama>** (<bentuk>, wajib/opsional): <keterangan>

## Pekerjaan
1. <langkah>

## Output
- **<nama>** (<bentuk>)
  - Selesai jika: <kriteria yang bisa diperiksa>
  - Tindakan tambahan: <tindakan, dikonfirmasi Archon | tidak ada>

## Alat
<daftar | hanya input yang diterima>

## Larangan
<daftar tambahan | tidak ada tambahan>

## Asumsi
<asumsi yang disetujui pengguna | tidak ada>
```

Bentuk data lengkapnya ada di `skema.json`, bagian `agen`.
