# Panduan menjalankan dan deploy BerasLam ke Railway

## Aplikasi yang digunakan

Deployment web mandiri berada di root repository:

- `server.js`: server HTTP Node.js, file statis, API prediksi, dan health check.
- `index.html`, `styles.css`, `app.js`: antarmuka dashboard.
- `data/model-snapshot.js`: snapshot data grafik dan metrik.
- `package.json`: menyediakan perintah `npm start`.

Railway menjalankan aplikasi Node.js di root repository.

## Menjalankan di komputer

Instal Node.js, buka terminal di folder yang berisi `package.json`, lalu jalankan:

```bash
npm start
```

Buka `http://localhost:3000`. Untuk memeriksa server, buka `http://localhost:3000/api/health`.

## Deploy di Railway

1. Push perubahan ke repository GitHub.
2. Di Railway, buat project dari repository tersebut.
3. Atur root directory ke folder BerasLam jika repository berisi beberapa proyek.
4. Gunakan `npm start` sebagai Start Command bila Railway tidak mendeteksinya otomatis.
5. Tunggu deployment selesai, lalu generate domain publik.

Server sudah membaca port dari `PORT` Railway dan listen pada `0.0.0.0`. Endpoint `/api/health` tersedia untuk health check.

## Catatan data dan prediksi

Dataset Excel sumber tidak disertakan. Halaman menggunakan snapshot dari notebook untuk menampilkan metrik, grafik, dan rincian penelitian. Endpoint simulator memberikan estimasi interaktif berbasis parameter ringkasan notebook, bukan memuat model RF/LR terlatih dan bukan sumber harga terkini.

Railway akan menjalankan service Node dari script `start` pada `package.json`; dokumentasi Railway menjelaskan deteksi `npm start` untuk aplikasi Node dan keharusan bind ke `0.0.0.0` serta port `PORT` ([Start command](https://docs.railway.com/deployments/start-command), [No start command found](https://docs.railway.com/deployments/troubleshooting/no-start-command-could-be-found), [Application failed to respond](https://docs.railway.com/networking/troubleshooting/application-failed-to-respond)).
