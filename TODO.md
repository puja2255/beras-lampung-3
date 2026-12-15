# TODO — BerasLam

## Dashboard ringkasan analisis
- [x] Menampilkan indikator utama: model terbaik RF, MAE 403,09 Rp/kg, 15.951 observasi, 577 tanggal unik, dan rentang 2024-05-17 s.d. 2026-08-03.
- [x] Menjelaskan konteks prediksi harga beras Lampung dan keterkaitannya dengan kondisi cuaca.

## Perbandingan model dan skenario
- [x] Menampilkan Random Forest dan Linear Regression berdasarkan MAE, RMSE, R², dan MAPE.
- [x] Menyediakan tiga skenario fitur: tanpa cuaca, cuaca harian, dan cuaca lengkap dengan proxy kondisi kering.
- [x] Menyediakan pemilih versi data tanpa anomali dan semua data.

## Visualisasi iklim dan harga
- [x] Menampilkan tren harga relatif dan curah hujan bulanan.
- [x] Menandai bulan dengan indikasi lebih kering.
- [x] Menampilkan fitur penting Random Forest dan koefisien numerik Linear Regression.

## Simulator prediksi
- [x] Menyediakan input komoditas, wilayah, tipe pasar, suhu, curah hujan, kelembapan, rasio hujan terhadap median, dan indikator kering.
- [x] Menampilkan hasil estimasi harga, rentang indikatif, model/skenario yang dipilih, serta penjelasan keterbatasan simulasi.

## Catatan metodologis
- [x] Menegaskan bahwa `kering` adalah proxy dari curah hujan dan bukan indeks ENSO/ONI resmi.
- [x] Menyimpan notebook pengguna tanpa perubahan sebagai referensi model.

## Dokumentasi operasional
- [x] Menyediakan README lengkap untuk menjalankan proyek di Windows, macOS, Linux, akses dari perangkat satu jaringan, endpoint API, notebook, troubleshooting, dan pengembangan lanjutan.

## Chatbot dan deploy Railway
- [x] Menambahkan chatbot lokal yang menjawab pertanyaan tentang model, data, metrik, metodologi, simulator, dan hosting.
- [x] Menyediakan panduan menjalankan aplikasi Node.js dan deployment Railway dari GitHub.
