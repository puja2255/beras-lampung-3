# BerasLam — Dashboard Harga Beras Lampung

BerasLam adalah dashboard web mandiri untuk membaca snapshot analisis harga beras dan cuaca Provinsi Lampung. Frontend disajikan oleh server Node.js pada `server.js`; simulator memakai endpoint `/api/predict`.

## Menjalankan aplikasi di Windows

Persyaratan: Node.js 18 atau lebih baru. Unduh Node.js dari [nodejs.org](https://nodejs.org/) jika belum terpasang. Server memakai modul bawaan Node.js, jadi tidak perlu memasang paket tambahan.

1. Buka folder proyek di File Explorer.
2. Klik kanan area kosong di folder, lalu pilih **Open in Terminal**. Pastikan folder aktif adalah folder yang berisi `package.json` dan `server.js`.
3. Pastikan Node.js dan npm tersedia:

   ```powershell
   node --version
   npm --version
   ```

4. Jalankan aplikasi:

   ```powershell
   npm start
   ```

5. Buka **http://localhost:3000** di browser.

Biarkan jendela terminal tetap berjalan saat memakai web. Untuk menghentikan server, tekan **Ctrl+C** di terminal.

Jika port 3000 sedang dipakai aplikasi lain, jalankan dengan port alternatif di PowerShell:

```powershell
$env:PORT = 3001
npm start
```

Lalu buka **http://localhost:3001**. Server membaca nilai `PORT` jika tersedia dan listen pada `0.0.0.0` agar dapat menerima koneksi dari platform hosting.

## Deploy ke Railway

1. Push repository ini ke GitHub.
2. Di Railway, buat project baru dari repository tersebut.
3. Pastikan root directory service menunjuk ke folder yang berisi `package.json` dan `server.js`.
4. Gunakan `npm start` sebagai **Start Command** jika Railway meminta pengaturan manual.
5. Setelah deployment berhasil, buat domain publik dari pengaturan service.

Health check tersedia di `/api/health`. Railway mengarahkan service ke port dari environment `PORT`; `server.js` sudah membaca port tersebut dan listen pada `0.0.0.0`.

## Isi dan batas data

Dashboard menampilkan snapshot hasil notebook: perbandingan Random Forest dan Linear Regression, grafik harga relatif/cuaca, pilihan grafik atau tabel untuk metrik dan analisis, penjelasan model, metodologi, serta simulator interaktif. BerasBot dapat menjawab pertanyaan tentang data, model, metrik, metodologi, dan simulator; bot juga menyediakan tabel hasil dan pencarian web jika diminta. Data mentah Excel BMKG dan Bank Indonesia tidak tersedia dalam repository ini. Karena itu, grafik dan metrik merupakan snapshot analisis, sedangkan simulator memakai parameter ringkasan dan bukan model produksi terlatih atau harga real-time.

Endpoint chatbot tersedia di `/api/chat`, prediksi di `/api/predict`, dan pemeriksaan server di `/api/health`.

Notebook analisis asli berada di `model/analisis_prediksi_harga_beras_lampung.ipynb`. Deployment Railway menggunakan aplikasi Node.js di root melalui `npm start`.
