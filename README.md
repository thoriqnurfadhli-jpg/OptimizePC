# Nova Optimizer ⚡
Tools optimasi & monitoring PC (CPU, RAM, GPU, suhu, disk, network) berbasis Electron.

## Cara build jadi EXE lewat GitHub
1. Buat repo baru di GitHub, upload semua isi folder ini (termasuk folder `.github`).
2. Push ke branch `main` -> tab **Actions** otomatis build.
3. Setelah selesai, download dari **Artifacts** -> `NovaOptimizer-windows`.
   (Atau buat tag `v1.0.0` untuk otomatis membuat Release.)

## Jalankan lokal
```
npm install
npm start
```
Tombol Fullscreen ada di pojok kanan atas, atau tekan **F11**.

## Catatan
- EXE meminta hak Administrator agar pembersihan & sensor suhu bisa bekerja.
- Jika suhu CPU tampil "N/A", jalankan LibreHardwareMonitor di background atau cek dukungan sensor di BIOS/laptop.
- EXE tidak ditandatangani, jadi Windows SmartScreen mungkin menampilkan peringatan.
