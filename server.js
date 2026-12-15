const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const snapshot = require('./data/model-snapshot.js');

const root = __dirname;
const port = Number(process.env.PORT || 3000);
const publicFiles = new Set(['/index.html', '/styles.css', '/app.js', '/logo.svg', '/data/model-snapshot.js', '/model/analisis_prediksi_harga_beras_lampung.ipynb', '/public/manus-routes.json']);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ipynb': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function send(res, status, body, contentType = 'text/plain; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

function predict(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Payload prediksi harus berupa objek.');
  const model = input.model ?? 'RF';
  const scenario = input.scenario ?? 'S3_cuaca_lengkap_elnino';
  const allowedModels = ['RF', 'LR'];
  const allowedScenarios = ['S1_tanpa_cuaca', 'S2_cuaca_harian', 'S3_cuaca_lengkap_elnino'];
  const allowedCommodities = ['Beras Medium', 'Beras Premium', 'Beras IR64'];
  const allowedRegions = ['Kota Bandar Lampung', 'Kota Metro', 'Lampung Selatan', 'Lampung Tengah'];
  const allowedMarkets = ['Pasar Tradisional', 'Pasar Modern', 'Grosir'];
  if (!allowedModels.includes(model)) throw new RangeError('Model prediksi tidak dikenal.');
  if (!allowedScenarios.includes(scenario)) throw new RangeError('Skenario prediksi tidak dikenal.');
  if (input.commodity !== undefined && !allowedCommodities.includes(input.commodity)) throw new RangeError('Komoditas tidak dikenal.');
  if (input.region !== undefined && !allowedRegions.includes(input.region)) throw new RangeError('Wilayah tidak dikenal.');
  if (input.market !== undefined && !allowedMarkets.includes(input.market)) throw new RangeError('Jenis pasar tidak dikenal.');

  const numeric = (key, fallback, min, max) => {
    if (typeof input[key] === 'string' && input[key].trim() === '') throw new RangeError(`Nilai ${key} wajib diisi.`);
    const value = input[key] === undefined || input[key] === null ? fallback : Number(input[key]);
    if (!Number.isFinite(value) || value < min || value > max) throw new RangeError(`Nilai ${key} harus antara ${min} dan ${max}.`);
    return value;
  };
  const commodity = input.commodity || 'Beras Medium';
  const region = input.region || 'Kota Bandar Lampung';
  const market = input.market || 'Pasar Tradisional';
  const temp = numeric('temp', 28, 10, 45);
  const rain = numeric('rain', 90, 0, 1000);
  const humidity = numeric('humidity', 78, 0, 100);
  const rainRatio = numeric('rainRatio', 0.7, 0, 4);
  if (input.dry !== undefined && typeof input.dry !== 'boolean' && !['true', 'false'].includes(String(input.dry).toLowerCase())) throw new TypeError('Nilai dry harus boolean.');
  const dry = input.dry === true || String(input.dry).toLowerCase() === 'true';

  const commodityAdj = commodity === 'Beras Premium' ? 1450 : commodity === 'Beras IR64' ? 420 : 0;
  const regionAdj = region === 'Kota Metro' ? -120 : region === 'Lampung Selatan' ? -180 : region === 'Lampung Tengah' ? -80 : 220;
  const marketAdj = market === 'Pasar Modern' ? 680 : market === 'Grosir' ? -330 : 0;
  const dryness = Math.max(0, 1 - rainRatio);
  let weatherAdj;
  if (model === 'LR') {
    const dailyWeatherAdj = (humidity - 78) * -8.1 + (rain - 90) * 0.24 + (temp - 28) * -12;
    const proxyWeatherAdj = scenario === 'S3_cuaca_lengkap_elnino' ? (dry ? -105.92 : 0) + (rainRatio - 0.7) * -50.87 : 0;
    weatherAdj = scenario === 'S1_tanpa_cuaca' ? 0 : dailyWeatherAdj + proxyWeatherAdj;
  } else {
    const dailyWeatherAdj = Math.max(0, temp - 29) * 24 - Math.max(0, rain - 260) * 0.12;
    const proxyWeatherAdj = scenario === 'S3_cuaca_lengkap_elnino' ? dryness * 210 : 0;
    weatherAdj = scenario === 'S1_tanpa_cuaca' ? 0 : dailyWeatherAdj * (scenario === 'S2_cuaca_harian' ? 0.42 : 1) + proxyWeatherAdj;
  }
  const scenarioAdj = scenario === 'S1_tanpa_cuaca' ? 0 : scenario === 'S2_cuaca_harian' ? 34 : -18;
  const rawEstimate = 13650 + commodityAdj + regionAdj + marketAdj + weatherAdj + scenarioAdj;
  const floorEstimate = Math.floor(rawEstimate), fraction = rawEstimate - floorEstimate;
  const estimate = Math.abs(fraction - 0.5) < 1e-10 ? (floorEstimate % 2 === 0 ? floorEstimate : floorEstimate + 1) : Math.round(rawEstimate);
  const spread = model === 'RF' ? 420 : 520;
  return {
    estimate,
    low: estimate - spread,
    high: estimate + spread,
    model,
    scenario,
    inputs: { commodity, region, market, temp, rain, humidity, rainRatio, dry },
    note: 'Estimasi interaktif berbasis parameter ringkasan notebook; bukan re-fit model produksi karena dataset Excel sumber tidak disertakan pada unggahan.'
  };
}

const fmtIdr = value => `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(value)}`;
const chatStopWords = new Set('apa apakah bagaimana gimana mengapa kenapa siapa dimana kapan yang dan atau di ke dari untuk pada dengan tentang ini itu ada bisa dapat saya aku kamu web website dashboard projek proyek project beraslam bagian hal buat jelaskan jelasin jelasin dong tolong coba dong ya sih nya kah'.split(' '));
function plainText(markup) {
  return String(markup || '').replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(?:p|li|h[1-6]|summary|article|section|tr|details)>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;|&#34;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&#x([\da-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16))).replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(Number(num))).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}
function buildProjectKnowledge() {
  const documents = [];
  const addText = (source, text) => {
    for (const part of String(text || '').split(/\n+/).map(value => value.trim()).filter(value => value.length >= 35)) {
      if (part.length <= 1400) documents.push({ source, text: part });
      else for (let index = 0; index < part.length; index += 1100) documents.push({ source, text: part.slice(index, index + 1100) });
    }
  };
  try {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    for (const match of html.matchAll(/<(details|article|section)[^>]*>([\s\S]*?)<\/\1>/gi)) addText('Dashboard', plainText(match[2]));
    const notebookPath = path.join(root, 'model', 'analisis_prediksi_harga_beras_lampung.ipynb');
    if (fs.existsSync(notebookPath)) {
      const notebook = JSON.parse(fs.readFileSync(notebookPath, 'utf8'));
      for (const cell of notebook.cells || []) {
        if (cell.cell_type === 'markdown') addText('Notebook analisis', plainText(Array.isArray(cell.source) ? cell.source.join('') : cell.source));
        for (const output of cell.outputs || []) {
          const value = output.text || output.data?.['text/plain'];
          if (value) addText('Hasil notebook', Array.isArray(value) ? value.join('') : value);
        }
      }
    }
    const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
    addText('README proyek', plainText(readme));
  } catch (error) {
    // The curated answers remain available if optional project documents cannot be read.
  }
  return documents;
}
const projectKnowledge = buildProjectKnowledge();
function retrieveProjectAnswer(query) {
  const normalized = String(query || '').toLocaleLowerCase('id').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  const aliases = { rf: 'random forest', lr: 'linear regression', mae: 'mean absolute error metrik hasil', rmse: 'root mean squared error metrik hasil', mape: 'mean absolute percentage error metrik hasil', r2: 'r squared metrik hasil', bmkg: 'cuaca hujan suhu kelembapan', 'bank indonesia': 'harga beras sumber', kering: 'proxy kering hujan median', kekeringan: 'proxy kering hujan median', elnino: 'enso oni proxy kering', simulator: 'estimasi prediksi what if', grafik: 'chart tabel visualisasi harga relatif curah hujan', data: 'observasi kolom dataset sumber variabel', dataset: 'observasi kolom dataset sumber variabel', struktur: 'schema kolom variabel dataset', jumlah: 'observasi tanggal seri', hasil: 'metrik mae rmse r2 mape temuan model terbaik', temuan: 'hasil model terbaik importance cuaca', anomali: 'harga ambang 16500 observasi 385 data', statistik: 'mann whitney spearman p value korelasi', train: 'test split waktu 80 20 tanggal', test: 'train split waktu 80 20 tanggal', model: 'algoritma skenario performa random forest linear regression', fitur: 'variabel importance koefisien cuaca kategori', koefisien: 'linear regression standard scaler arah hubungan fitur' };
  const expanded = `${normalized} ${Object.entries(aliases).filter(([key]) => normalized.includes(key)).map(([, value]) => value).join(' ')}`;
  const terms = [...new Set(expanded.match(/[a-z0-9]+/g) || [])].filter(term => term.length > 2 && !chatStopWords.has(term));
  if (!terms.length) return null;
  const ranked = projectKnowledge.map(document => {
    const text = document.text.toLocaleLowerCase('id').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    const matched = terms.filter(term => text.includes(term));
    const score = matched.reduce((total, term) => total + (term.length >= 7 ? 1.4 : 1), 0) + (normalized.length > 8 && text.includes(normalized) ? 3 : 0);
    return { ...document, score, matched: matched.length };
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score);
  if (!ranked.length || ranked[0].score < 1.5) return null;
  const selected = [];
  for (const item of ranked) {
    if (selected.some(existing => existing.text === item.text)) continue;
    selected.push(item);
    if (selected.length === 3 || item.score < ranked[0].score * 0.52) break;
  }
  return { answer: `Saya menemukan informasi terkait di materi proyek (${[...new Set(selected.map(item => item.source))].join(', ')}):\n\n${selected.map(item => `• ${item.text}`).join('\n\n')}\n\nKalau yang kamu maksud bagian dashboard tertentu, sebutkan namanya agar saya fokuskan jawabannya.` };
}
function localAnswer(query) {
  const q = String(query || '').toLocaleLowerCase('id').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ');
  const overview = snapshot.overview;
  const response = { answer: '' };
  if (!q) return { answer: 'Silakan tulis pertanyaan. Contoh: harga beras, data BMKG, model terbaik, atau cari di web harga beras Lampung.' };
  if (/(website|web|dashboard|aplikasi|projek|proyek|project|beraslam).*(apa|tentang|membahas|fungsi|tujuan|isi|menampilkan|konten|ini)|apa.*(website|web|dashboard|projek|proyek|project|aplikasi|beraslam)|projek apa|proyek apa|web ini|dashboard ini|isi dashboard|isi web|isi projek|isi proyek|tujuan (penelitian|analisis|projek|proyek|project)/.test(q)) {
    response.answer = `Ini **BerasLam**, dashboard untuk membaca pola harga beras dan mengeksplorasi hubungannya dengan cuaca di Provinsi Lampung. Konten yang terlihat di dashboard mencakup: (1) ringkasan temuan dan tren harga relatif/cuaca; (2) perbandingan Random Forest dan Linear Regression pada skenario fitur S1–S3; (3) grafik/tabel feature importance dan koefisien; (4) data, cakupan, anomali, dan hasil analisis; (5) simulator what-if; (6) metodologi dan uji proxy kering; serta (7) panduan membaca indikator. Notebook merujuk harga Bank Indonesia dan cuaca BMKG. Snapshot berisi ${new Intl.NumberFormat('id-ID').format(overview.observations)} observasi, ${overview.series} seri harga, ${overview.uniqueDates} tanggal unik, dari ${overview.dateStart} sampai ${overview.dateEnd}. Ini dashboard eksplorasi hasil analisis, bukan layanan harga real-time; simulatornya juga bukan model produksi yang dilatih ulang.`;
    response.target = 'overview';
    return response;
  }
  if (/(penjelasan model|jelaskan model|jelasin model|cara kerja model|model yang digunakan|model apa|algoritma model|random forest|linear regression|regresi linear|regresi linier)/.test(q) && !/(bandingkan|perbandingan|komparasi|vs\b|versus|feature importance|importance|koefisien|pengaruh fitur|fitur penting)/.test(q)) {
    const rows = snapshot.metrics.filter(item => item.data === 'tanpa_anomali');
    response.answer = '**Ada dua model di dashboard.**\n\n**Random Forest (RF)** adalah ensemble dari 200 pohon keputusan (`random_state=42`). Ia dapat menangkap pola non-linear dan interaksi antara kategori komoditas, wilayah, serta jenis pasar. Kategori diubah dengan OneHotEncoder; fitur numeriknya tidak perlu scaling. Feature importance RF S3 yang tampil di dashboard merangkum kontribusi fitur, tetapi tidak menunjukkan arah pengaruh.\n\n**Linear Regression (LR)** menjadi baseline yang lebih mudah ditafsirkan: ia memodelkan hubungan sebagai kombinasi linear fitur. Pipeline menstandardisasi fitur numerik (`StandardScaler`) dan mengubah kategori menjadi indikator dengan OneHotEncoder. Koefisien numerik dashboard menunjukkan arah hubungan bersyarat per kenaikan satu standar deviasi; bukan bukti sebab-akibat.\n\nKeduanya dibandingkan di tiga skenario: **S1** hanya kategori pasar (tanpa cuaca), **S2** kategori + cuaca harian, **S3** kategori + cuaca harian/bulanan + rasio hujan dan proxy kering. Pada snapshot tanpa anomali, RF S1 memperoleh MAE terendah, Rp403,09/kg (R² 0,518). Penambahan cuaca tidak otomatis meningkatkan performa. Dashboard menyimpan hasil notebook; halaman tidak melatih ulang model. Simulator memakai rumus what-if terpisah, bukan objek RF/LR terlatih.';
    response.target = 'feature-explainer';
    response.table = { headers: ['Skenario', 'Model', 'MAE (Rp/kg)', 'RMSE (Rp/kg)', 'R²', 'MAPE'], rows: rows.map(item => [item.label, item.model, fmtIdr(item.mae), fmtIdr(item.rmse), item.r2.toFixed(3), `${item.mape.toFixed(2)}%`]) };
    return response;
  }
  if (/(apa yang bisa|bisa menjawab|fitur chatbot|kemampuan berasbot|bantuan|contoh pertanyaan)/.test(q)) {
    response.answer = 'Saya BerasBot, asisten berbasis snapshot proyek BerasLam. Saya dapat menjelaskan tujuan proyek, sumber dan cakupan data, variabel, tren harga relatif, skenario S1–S3, algoritma RF/LR, metrik evaluasi, feature importance, koefisien, proxy kering dan uji statistik, keterbatasan, serta cara memakai simulator. Saya juga dapat menampilkan tabel ringkasan. Contoh: “Apa arti R²?”, “Tampilkan semua feature importance”, atau “Bagaimana data dibagi train dan test?”. Saya tidak mengakses harga pasar real-time kecuali Anda meminta pencarian web.';
    return response;
  }
  if (/(ringkasan|beranda|halaman utama|overview)/.test(q) && /(apa|isi|berisi|tampilkan|jelaskan|menampilkan|bagian)/.test(q)) {
    response.answer = `Bagian ringkasan membuka dashboard BerasLam dengan tujuan analisis, tombol menuju simulator/metodologi, dan empat indikator: model terbaik (RF S1, MAE Rp403,09/kg), jumlah observasi (15.951; 30 seri), cakupan waktu (17 Mei 2024–3 Agustus 2026; 577 tanggal unik), serta proporsi proxy kering (3.767 baris; 23,6%). Di bawahnya, monitor sinyal memperlihatkan grafik bulanan harga relatif dibanding curah hujan dan penanda proxy kering. Nilai harga pada grafik adalah indeks relatif terhadap median seri, bukan harga nominal.`;
    response.target = 'overview';
    return response;
  }
  if (/(temuan|hasil utama|kesimpulan|apa yang ditemukan)/.test(q) && /(proyek|projek|dashboard|analisis|model|harga|cuaca|beras)/.test(q)) {
    response.answer = `Temuan utama snapshot: **RF S1 tanpa cuaca** memberi MAE terendah pada data tanpa anomali, Rp403,09/kg (RMSE Rp545,64/kg; R² 0,518; MAPE 2,75%). Identitas komoditas, wilayah, dan pasar lebih dominan daripada cuaca pada feature importance RF S3. Menambahkan fitur cuaca tidak otomatis memperbaiki prediksi. Uji Mann–Whitney untuk harga relatif kelompok proxy kering/tidak kering tidak signifikan (p=${snapshot.dryTest.p.toFixed(4)}); korelasi Spearman sangat lemah (ρ=${snapshot.dryTest.rho.toFixed(4)}). Semua ini deskriptif untuk satu hold-out snapshot, bukan bukti sebab-akibat atau jaminan prediksi mendatang.`;
    response.target = 'project-details';
    return response;
  }
  if (/(rentang waktu|periode data|cakupan data|tanggal data|kapan data|split|pembagian data|train|test|latih|data uji|data latih)/.test(q)) {
    response.answer = `Snapshot mencakup ${overview.dateStart} sampai ${overview.dateEnd}, dengan ${new Intl.NumberFormat('id-ID').format(overview.observations)} baris, ${overview.uniqueDates} tanggal unik, dan ${overview.series} seri harga. Pembagian evaluasi kronologis memakai tanggal **${overview.splitDate}** sebagai batas train/test; data masa depan tidak dicampur ke pelatihan. Ada ${overview.anomalies} baris (${overview.anomalyPct}%) berlabel anomali. Gunakan pilihan dataset pada bagian perbandingan untuk melihat hasil dengan atau tanpa baris tersebut.`;
    response.target = 'project-details';
    return response;
  }
  if (/(tren|perkembangan harga|grafik harga|harga relatif|pola harga|pergerakan harga)/.test(q)) {
    const first = snapshot.monthly[0], last = snapshot.monthly.at(-1);
    const delta = (last.price / first.price - 1) * 100;
    response.answer = `Grafik bulanan menampilkan **harga relatif**, bukan harga rupiah/kg. Pada snapshot, nilainya bergerak dari ${first.price.toFixed(3)} (${first.month}) menjadi ${last.price.toFixed(3)} (${last.month}), perubahan sekitar ${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%. Harga relatif dinormalisasi agar pola seri dapat dibandingkan; jangan menafsirkannya sebagai harga nominal terkini. Tabel berikut menampilkan delapan bulan terakhir.`;
    response.target = 'trend-monitor';
    response.table = { headers: ['Bulan', 'Harga relatif', 'Curah hujan', 'Rasio hujan', 'Proxy kering'], rows: snapshot.monthly.slice(-8).map(item => [item.month, item.price.toFixed(3), `${item.rain.toFixed(1)} mm`, item.rainRatio.toFixed(3), item.dry ? 'Ya' : 'Tidak']) };
    return response;
  }
  if (/(arti|maksud|definisi|apa itu).*(mae|rmse|r.?2|mape)/.test(q)) {
    response.answer = '**MAE** adalah rata-rata besar kesalahan absolut dalam Rp/kg. **RMSE** mengukur kesalahan dalam Rp/kg dan memberi penalti lebih besar pada kesalahan besar. **R²** menunjukkan proporsi variasi target yang dijelaskan model dan dapat bernilai negatif. **MAPE** adalah rata-rata kesalahan absolut relatif dalam persen. MAE/RMSE/MAPE lebih baik jika rendah; R² lebih baik jika tinggi. Nilai test bukan jaminan prediksi masa depan.';
    response.target = 'comparison';
    return response;
  }
  if (/(fitur penting|feature importance|variabel dominan|fitur paling|fitur berpengaruh|semua fitur|daftar fitur)/.test(q)) {
    response.answer = 'Berikut seluruh feature importance Random Forest S3. Nilai menunjukkan kontribusi relatif pada model tersebut; bukan arah pengaruh dan bukan bukti sebab-akibat.';
    response.target = 'feature-explainer';
    response.table = { headers: ['Fitur', 'Importance'], rows: snapshot.importance.map(item => [item.label, `${(item.value * 100).toFixed(2)}%`]) };
    return response;
  }
  if (/(apa saja|apa|jenis|sumber|asal).*(data|dataset)|data.*(apa|dipakai|digunakan|sumber)|data dictionary|kolom data|kolom dataset|variabel yang digunakan|data yang (dipakai|digunakan)|dataset yang (dipakai|digunakan)/.test(q)) {
    response.answer = 'Notebook merujuk harga komoditas Bank Indonesia dan variabel cuaca BMKG. Data modeling berisi target harga serta identitas komoditas, wilayah, dan jenis pasar; variabel cuaca harian dan bulanan; rasio hujan terhadap median bulan kalender; serta label proxy kering. Cuaca dan kalender digabungkan untuk membentuk skenario S1/S2/S3.';
    response.target = 'data-guide';
    response.table = { headers: ['Kelompok', 'Contoh isi', 'Kegunaan'], rows: [['Target', 'Harga komoditas (Rp/kg)', 'Nilai yang diprediksi'], ['Kategori', 'Komoditas, wilayah, jenis pasar', 'Membedakan seri harga'], ['Cuaca harian', 'Suhu, hujan, kelembapan', 'Fitur S2 dan S3'], ['Cuaca bulanan', 'Suhu rata-rata, hujan total, hari hujan', 'Fitur agregat S3'], ['Turunan', 'Rasio hujan vs median, proxy kering', 'Sinyal kondisi relatif kering'], ['Waktu', 'Tanggal dan bulan kalender', 'Pengurutan dan penggabungan data']] };
    return response;
  }
  if (/(koefisien|arah hubungan|interpretasi koefisien)/.test(q)) {
    response.answer = 'Tabel berikut memuat koefisien Linear Regression yang tersedia pada snapshot. Tanda positif/negatif menggambarkan arah hubungan linear bersyarat pada preprocessing model. Koefisien tidak dapat dibandingkan langsung antar fitur dengan skala berbeda dan tidak membuktikan kausalitas.';
    response.target = 'feature-explainer';
    response.table = { headers: ['Fitur', 'Koefisien (ringkasan)'], rows: snapshot.coefficients.map(item => [item.label, item.value.toFixed(2)]) };
    return response;
  }
  if (/\b(halo|hai|hi|pagi|siang|sore|malam)\b/.test(q) && q.split(' ').length <= 4) {
    response.answer = 'Halo! Saya BerasBot. Saya bisa menjelaskan data, model, metrik, metodologi, simulator, proxy kering, dan hasil analisis. Tulis “cari di web …” jika ingin mencari informasi terbaru.';
  } else if (/(harga beras|harga sekarang|harga terbaru|berapa harga)/.test(q)) {
    const sample = predict({});
    response.answer = `**Harga dalam data proyek:** snapshot ini tidak memuat harga nominal terkini per pasar. Estimasi simulator default (Beras Medium, Bandar Lampung, pasar tradisional, RF–S3) adalah **${fmtIdr(sample.estimate)}/kg** dengan rentang **${fmtIdr(sample.low)}–${fmtIdr(sample.high)}/kg**. Ini estimasi what-if, bukan kutipan harga pasar saat ini.`;
    response.target = 'simulator';
  } else if (/(bmkg|cuaca|curah hujan|hujan|kelembapan|suhu)/.test(q)) {
    const latest = snapshot.monthly.at(-1);
    const dryMonths = snapshot.monthly.filter(item => item.dry).map(item => item.month).join(', ');
    response.answer = `**Data cuaca pada snapshot:** sumber cuaca yang dirujuk notebook adalah BMKG. Titik bulanan terakhir (${latest.month}) mencatat hujan ${latest.rain.toFixed(1)} mm, harga relatif ${latest.price.toFixed(3)}, dan proxy kering ${latest.dry ? 'ya' : 'tidak'}. Bulan yang ditandai proxy kering: ${dryMonths}. Untuk cuaca terbaru, tulis **cari di web cuaca BMKG Lampung**.`;
    response.target = 'overview';
    response.table = { headers: ['Bulan', 'Harga relatif', 'Curah hujan', 'Proxy kering'], rows: snapshot.monthly.slice(-8).map(item => [item.month, item.price.toFixed(3), `${item.rain.toFixed(1)} mm`, item.dry ? 'Ya' : 'Tidak']) };
  } else if (/(perbandingan|bandingkan|banding|komparasi|compare|cek model)/.test(q) && /(model|rf|random forest|lr|linear|skenario)/.test(q)) {
    const dataset = /(semua data|dengan anomali|data anomali)/.test(q) ? 'semua_data' : 'tanpa_anomali';
    const rows = snapshot.metrics.filter(item => item.data === dataset);
    const winner = dataset === 'tanpa_anomali' ? 'Pada data tanpa anomali, Random Forest S1 memberi MAE terendah (Rp403,09/kg) dan R² 0,518.' : 'Pada semua data, Random Forest S3 memberi MAE terendah (Rp629,16/kg), sementara Linear Regression lebih stabil pada beberapa metrik dan skenario.';
    response.answer = `Berikut perbandingan Random Forest dan Linear Regression untuk enam kombinasi skenario. ${winner} MAE, RMSE, dan MAPE lebih baik jika lebih rendah; R² lebih baik jika lebih tinggi.`;
    response.target = 'comparison';
    response.table = { headers: ['Skenario', 'Model', 'MAE (Rp/kg)', 'RMSE (Rp/kg)', 'R²', 'MAPE'], rows: rows.map(item => [item.label, item.model, fmtIdr(item.mae), fmtIdr(item.rmse), item.r2.toFixed(3), `${item.mape.toFixed(2)}%`]) };
  } else if (/(model terbaik|paling akurat|terbaik|akurasi)/.test(q)) {
    const best = overview.best;
    response.answer = `**Model terbaik pada snapshot tanpa anomali:** ${best.model} ${best.scenario}, dengan MAE ${fmtIdr(best.mae)}/kg, RMSE ${fmtIdr(best.rmse)}/kg, R² ${best.r2.toFixed(3)}, dan MAPE ${best.mape.toFixed(2)}%. Ini hasil satu hold-out waktu, bukan jaminan performa di masa depan.`;
    response.target = 'comparison';
  } else if (/(random forest|\brf\b|linear regression|\blr\b)/.test(q) && /(banding|beda|perband|versus|vs)/.test(q)) {
    const rows = snapshot.metrics.filter(item => item.data === 'tanpa_anomali');
    response.answer = '**Perbedaannya:** Random Forest menggabungkan banyak pohon sehingga dapat memodelkan pola non-linear; Linear Regression membuat baseline hubungan linear yang lebih mudah dibaca lewat koefisien. Pada data tanpa anomali, RF terbaik di S1 (MAE Rp403,09/kg; R² 0,518), sedangkan LR terbaik berdasarkan MAE-nya di S3 (Rp474,67/kg; R² 0,458). Ini tidak berarti RF selalu unggul: pada S3 LR lebih baik dari RF, dan semua angka hanya berlaku untuk hold-out snapshot notebook. Simulator bukan menjalankan kedua model terlatih ini.';
    response.target = 'comparison';
    response.table = { headers: ['Skenario', 'Model', 'MAE (Rp/kg)', 'RMSE (Rp/kg)', 'R²', 'MAPE'], rows: rows.map(item => [item.label, item.model, fmtIdr(item.mae), fmtIdr(item.rmse), item.r2.toFixed(3), `${item.mape.toFixed(2)}%`]) };
  } else if (/(linear regression|regresi linear|koefisien)/.test(q)) {
    const lr = snapshot.metrics.find(item => item.data === 'tanpa_anomali' && item.scenario === 'S3_cuaca_lengkap_elnino' && item.model === 'LR');
    response.answer = `**Linear Regression** adalah model baseline. Pada S3 tanpa anomali, MAE-nya ${fmtIdr(lr.mae)}/kg, RMSE ${fmtIdr(lr.rmse)}/kg, R² ${lr.r2.toFixed(3)}, dan MAPE ${lr.mape.toFixed(2)}%. Koefisien membantu membaca arah hubungan linear, tetapi bukan bukti sebab-akibat.`;
    response.target = 'feature-explainer';
  } else if (/(algoritma|algoritme|hyperparameter|parameter model|pohon keputusan|onehot|standardscaler)/.test(q)) {
    response.answer = 'Random Forest menggunakan 200 pohon keputusan, random_state=42, dan n_jobs=-1. Kategori diubah dengan OneHotEncoder; fitur numerik RF tidak di-scaling. Linear Regression memakai StandardScaler untuk fitur numerik dan OneHotEncoder untuk kategori. Preprocessing dipelajari pada data train.';
    response.target = 'methodology';
  } else if (/(metodologi|metode penelitian|tahapan analisis|langkah analisis|\bmetode\b|pipeline|cara kerja|alur|proses analisis)/.test(q)) {
    response.answer = 'Metodologi pada notebook berjalan berurutan: (1) membaca sheet `Data_modeling_valid`, merapikan tipe tanggal/harga dan mengurutkan observasi; (2) membuat versi semua data dan versi tanpa label anomali (harga > Rp16.500/kg), serta label proxy kering dari hujan di bawah median historis bulan kalender; (3) membentuk S1 kategori saja, S2 kategori + cuaca harian, dan S3 kategori + fitur cuaca harian/bulanan + rasio hujan + proxy kering; (4) membagi data secara temporal, 80% tanggal awal untuk train dan 20% terakhir untuk test, tanpa shuffle; (5) membangun pipeline dengan OneHotEncoder untuk kategori, StandardScaler untuk fitur numerik LR, dan Random Forest tanpa scaling; (6) membandingkan RF 200 pohon dengan Linear Regression; (7) menghitung MAE, RMSE, R², MAPE pada periode test; lalu (8) membaca importance/koefisien dan menguji proxy kering dengan Mann–Whitney serta Spearman. Dashboard menyajikan snapshot notebook, bukan pelatihan ulang. Evaluasi ini masih satu hold-out waktu sehingga belum mengukur kestabilan pada banyak periode.';
    response.target = 'methodology';
  } else if (/(kolom data|kolom|dataset|isi dataset|variabel yang digunakan|data dictionary)/.test(q)) {
    response.answer = 'Target model adalah harga. Kategori: komoditas, wilayah, dan jenis pasar. Fitur cuaca mencakup suhu, curah hujan, kelembapan, jumlah hari hujan, serta rasio hujan terhadap median bulan kalender. S3 juga memakai label proxy kering. Sheet notebook: Data_modeling_valid.';
    response.target = 'project-details';
  } else if (/(skenario|\bs1\b|\bs2\b|\bs3\b)/.test(q)) {
    response.answer = '**S1** tidak memakai fitur cuaca; **S2** memakai cuaca harian; **S3** menambahkan cuaca bulanan, rasio hujan terhadap median, dan proxy kering. Proxy kering bukan pengukuran ENSO/ONI.';
    response.target = 'comparison';
  } else if (/(mae|rmse|r.?2|r²|r-squared|mape|metrik|performa|bandingkan model)/.test(q)) {
    response.answer = 'Berikut hasil evaluasi untuk enam kombinasi model dan skenario pada data tanpa anomali. MAE, RMSE, dan MAPE lebih baik jika lebih rendah; R² lebih baik jika lebih tinggi.';
    response.target = 'comparison';
    response.table = { headers: ['Skenario', 'Model', 'MAE (Rp/kg)', 'RMSE (Rp/kg)', 'R²', 'MAPE'], rows: snapshot.metrics.filter(item => item.data === 'tanpa_anomali').map(item => [item.label, item.model, fmtIdr(item.mae), fmtIdr(item.rmse), item.r2.toFixed(3), `${item.mape.toFixed(2)}%`]) };
  } else if (/(el niño|el nino|elnino|enso|oni|kering|proxy)/.test(q)) {
    const test = snapshot.dryTest;
    response.answer = `Label kering adalah proxy dari hujan di bawah median historis bulan kalender, bukan indeks ENSO/ONI. Uji Mann–Whitney mencatat p=${test.p.toFixed(4)} (tidak signifikan pada taraf 5%). Spearman ρ=+${test.rho.toFixed(4)} dengan p=${test.rhoP.toExponential(3)} dan n=${new Intl.NumberFormat('id-ID').format(test.n)}: korelasinya sangat lemah secara besaran dan bukan bukti sebab-akibat.`;
    response.target = 'methodology';
  } else if (/(mann|spearman|signifikan|p-value|pvalue|uji statistik|hipotesis|korelasi|sebab akibat)/.test(q)) {
    const test = snapshot.dryTest;
    response.answer = `Mann–Whitney U menghasilkan p=${test.p.toFixed(4)}, sehingga perbedaan kelompok proxy kering dan tidak kering tidak signifikan pada taraf 5%. Spearman ρ=+${test.rho.toFixed(4)} dengan p=${test.rhoP.toExponential(3)} (n=${new Intl.NumberFormat('id-ID').format(test.n)}): secara statistik signifikan pada sampel besar, tetapi korelasinya sangat lemah. Ini bukan bukti sebab-akibat.`;
    response.target = 'methodology';
  } else if (/(bank indonesia|\bbi\b|sumber data|observasi|berapa data|jumlah data|baris|tanggal unik|seri harga)/.test(q)) {
    response.answer = `Notebook merujuk data cuaca BMKG dan harga komoditas Bank Indonesia. Snapshot mencatat ${new Intl.NumberFormat('id-ID').format(overview.observations)} observasi, ${overview.uniqueDates} tanggal unik, dan ${overview.series} seri harga pada periode ${overview.dateStart} sampai ${overview.dateEnd}.`;
    response.target = 'project-details';
  } else if (/(fitur penting|feature importance|koefisien|variabel dominan|fitur paling|fitur berpengaruh)/.test(q)) {
    const top = snapshot.importance.slice(0, 6).map(item => `${item.label} ${(item.value * 100).toFixed(2)}%`).join('; ');
    response.answer = `**Feature importance RF S3:** ${top}. Ini kontribusi relatif dalam model, bukan arah hubungan atau bukti sebab-akibat.`;
    response.target = 'feature-explainer';
  } else if (/(anomali|pembersihan data)/.test(q)) {
    response.answer = `Snapshot memberi label anomali pada harga di atas Rp16.500/kg: ${overview.anomalies} baris (${overview.anomalyPct}%). Perbandingan menyediakan dua versi data. Label ambang ini adalah aturan analisis notebook, bukan validasi manual bahwa setiap baris salah.`;
    response.target = 'project-details';
  } else if (/(batasan|keterbatasan|kekurangan)/.test(q)) {
    response.answer = '**Batasan utama:** simulator bukan re-fit model produksi; snapshot tidak menyediakan harga pasar real-time; proxy kering bukan indeks ENSO/ONI; hasil tidak membuktikan sebab-akibat; dan perubahan kualitas data BMKG/Bank Indonesia dapat mengubah performa model.';
    response.target = 'data-guide';
  } else if (/(simulator|prediksi harga|cara memprediksi|what-if|ramal)/.test(q)) {
    response.answer = 'Buka Simulator prediksi, pilih komoditas, wilayah, pasar, model, dan skenario. Isi variabel cuaca dan proxy kering. Hasil adalah estimasi interaktif berdasarkan parameter ringkasan notebook, bukan harga real-time atau model produksi terlatih.';
    response.target = 'simulator';
  } else if (/(notebook|kode asli|unduh|download)/.test(q)) {
    response.answer = 'Notebook analisis tersedia di bagian Metodologi dan dapat diunduh dari tautan notebook pada halaman tersebut.';
    response.target = 'methodology';
  } else if (/(jalankan|instal|lokal|localhost|deploy|hosting|railway|github)/.test(q)) {
    response.answer = 'Jalankan aplikasi lokal dari folder proyek dengan `npm start`, lalu buka http://localhost:3000. Untuk Railway, deploy repository root dan gunakan Start Command `npm start`.';
  } else {
    const retrieved = retrieveProjectAnswer(q);
    if (retrieved) return retrieved;
    response.answer = 'Saya belum menemukan informasi yang cukup untuk memastikan jawabannya dari materi dashboard dan notebook yang tersedia. Saya bisa menjawab berdasarkan proyek tentang tujuan dashboard, tiap bagian/fiturnya, sumber dan kolom data, tren, Random Forest dan Linear Regression, skenario, metrik, metodologi, hasil uji, simulator, serta keterbatasan. Tulis pertanyaan dengan konteksnya, misalnya “apa isi ringkasan dashboard?” atau “kenapa S1 lebih baik?”. Untuk informasi luar proyek, awali dengan “cari di web …”.';
  }
  return response;
}

function cleanSearchText(value) {
  return value.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#x([\da-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16))).replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(Number(num))).replace(/\s+/g, ' ').trim();
}
function routeChatToSection(query, result) {
  const q = String(query || '').toLocaleLowerCase('id').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  let target = '';
  if (/(panduan( data)?|data guide|cara membaca|arti indikator|satuan data)/.test(q)) target = 'data-guide';
  else if (/(metodologi|metode( penelitian)?|langkah analisis|alur analisis|uji statistik)/.test(q)) target = 'methodology';
  else if (/(simulator|simulasi( prediksi| harga)?|prediksi( harga)?)/.test(q)) target = 'simulator';
  else if (/(data\s*(?:(?:dan|&|\+)\s*)?analisis|analisis data|hasil analisis|sumber data|dataset|kolom data|anomali)/.test(q)) target = 'project-details';
  else if (/(penjelasan model|jelaskan model|cara kerja model|feature importance|fitur penting|koefisien model|algoritma model)/.test(q)) target = 'feature-explainer';
  else if (/(perbandingan( model)?|bandingkan model|komparasi model|benchmark model|cek model)/.test(q)) target = 'comparison';
  else if (/(ringkasan|ringkas|beranda|halaman utama|overview)/.test(q)) target = 'overview';
  else if (/(tren harga|grafik harga|harga relatif|monitor cuaca)/.test(q)) target = 'trend-monitor';
  if (target) result.target = target;
  if (target === 'project-details' && /^(?:(?:buka|ke|bagian|tampilkan)\s+)*(?:bagian\s+)?data\s*(?:(?:dan|&|\+)\s*)?analisis(?:nya)?[?.! ]*$/.test(q)) {
    result.answer = `Saya arahkan ke bagian **Data & analisis**. Di sana ada ringkasan sumber BI dan BMKG, cakupan ${new Intl.NumberFormat('id-ID').format(snapshot.overview.observations)} observasi/${snapshot.overview.series} seri, pemisahan train-test berdasarkan tanggal, tabel atau grafik hasil model, serta FAQ tentang data dan analisis.`;
  }
  return result;
}
async function answerChat(query) {
  const q = String(query || '').trim();
  if (/cari di web|cari web|pencarian web|search web|berita terbaru|berita hari ini|carikan/i.test(q)) {
    const searchQuery = q.replace(/cari di web|cari web|pencarian web|search web|carikan/ig, '').trim() || 'harga beras Lampung terbaru';
    try {
      const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(searchQuery)}&kl=id-id`;
      const response = await fetch(searchUrl, { headers: { 'User-Agent': 'BerasLam/1.0' }, signal: AbortSignal.timeout(6000) });
      if (!response.ok) throw new Error('Search request failed');
      const html = await response.text();
      const titles = [...html.matchAll(/<a[^>]*class="[^"]*result__a[^"]*"[^>]*>([\s\S]*?)<\/a>/gi)].slice(0, 3).map(match => cleanSearchText(match[1]));
      const snippets = [...html.matchAll(/<(?:a|div)[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div)>/gi)].slice(0, 3).map(match => cleanSearchText(match[1]));
      if (!titles.length) return { answer: 'Saya belum menemukan hasil web yang dapat dibaca. Coba gunakan kata kunci yang lebih spesifik.' };
      const items = titles.map((title, index) => `${index + 1}. **${title}**\n   ${snippets[index] || 'Cuplikan tidak tersedia.'}`).join('\n');
      return { answer: `Hasil pencarian web untuk **${searchQuery}**:\n${items}\n\nCatatan: hasil ini berasal dari pencarian internet saat pertanyaan dikirim, bukan dari notebook BerasLam.` };
    } catch {
      return { answer: 'Pencarian web sedang tidak tersedia. Saya tetap bisa menjawab berdasarkan snapshot lokal BerasLam.' };
    }
  }
  return routeChatToSection(q, localAnswer(q));
}

function readJsonBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    let settled = false;
    const fail = (message, statusCode = 400) => {
      if (settled) return;
      settled = true;
      const error = new Error(message);
      error.statusCode = statusCode;
      reject(error);
    };
    req.on('data', chunk => {
      if (settled) return;
      size += chunk.length;
      if (size > maxBytes) {
        fail('Payload terlalu besar.', 413);
        req.resume();
        return;
      }
      raw += chunk.toString('utf8');
    });
    req.on('end', () => {
      if (settled) return;
      try {
        const payload = JSON.parse(raw || '{}');
        settled = true;
        resolve(payload);
      } catch {
        fail('Format JSON tidak valid.');
      }
    });
    req.on('aborted', () => fail('Request dibatalkan.', 400));
    req.on('error', () => fail('Request tidak dapat dibaca.', 400));
  });
}

function handleApi(req, res, parsed) {
  if (parsed.pathname === '/api/health') {
    send(res, 200, JSON.stringify({ ok: true, service: 'beraslam' }), mime['.json']);
    return true;
  }
  if (parsed.pathname === '/api/predict' && req.method === 'POST') {
    readJsonBody(req, 16 * 1024).then(payload => {
      try { send(res, 200, JSON.stringify(predict(payload)), mime['.json']); }
      catch (error) { send(res, 400, JSON.stringify({ error: error.message || 'Payload prediksi tidak valid.' }), mime['.json']); }
    }).catch(error => send(res, error.statusCode || 400, JSON.stringify({ error: error.message || 'Payload prediksi tidak valid.' }), mime['.json']));
    return true;
  }
  if (parsed.pathname === '/api/chat' && req.method === 'POST') {
    readJsonBody(req, 16 * 1024).then(async payload => {
      try {
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new TypeError('Pertanyaan chatbot tidak valid.');
        const query = String(payload.query || '').slice(0, 500);
        send(res, 200, JSON.stringify(await answerChat(query)), mime['.json']);
      } catch {
        send(res, 400, JSON.stringify({ error: 'Pertanyaan chatbot tidak valid.' }), mime['.json']);
      }
    }).catch(error => send(res, error.statusCode || 400, JSON.stringify({ error: error.message || 'Pertanyaan chatbot tidak valid.' }), mime['.json']));
    return true;
  }
  return false;
}

const server = http.createServer((req, res) => {
  const parsed = url.parse(req.url, true);
  if (parsed.pathname.startsWith('/api/')) {
    if (!handleApi(req, res, parsed)) send(res, 404, JSON.stringify({ error: 'Not found' }), mime['.json']);
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    send(res, 405, 'Method not allowed');
    return;
  }

  let requestPath;
  try {
    requestPath = decodeURIComponent(parsed.pathname === '/' ? '/index.html' : parsed.pathname);
  } catch {
    send(res, 400, 'Bad request');
    return;
  }
  if (requestPath === '/manus-routes.json') requestPath = '/public/manus-routes.json';
  if (!publicFiles.has(requestPath)) {
    send(res, 404, 'Not found');
    return;
  }
  const filePath = path.resolve(root, `.${requestPath}`);
  const relativePath = path.relative(root, filePath);
  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    send(res, 400, 'Bad request');
    return;
  }
  fs.stat(filePath, (error, stat) => {
    if (!error && stat.isFile()) {
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream', 'Content-Length': stat.size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      const stream = fs.createReadStream(filePath);
      stream.on('error', () => {
        if (!res.headersSent) send(res, 500, 'Unable to read file');
        else res.destroy();
      });
      stream.pipe(res);
    } else {
      send(res, 404, 'Not found');
    }
  });
});

server.listen(port, '0.0.0.0', () => console.log(`BerasLam listening on http://0.0.0.0:${port}`));
