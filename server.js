const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const snapshot = require('./data/model-snapshot.js');

const root = __dirname;
const port = Number(process.env.PORT || 3000);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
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

function predict(input) {
  const model = input.model === 'LR' ? 'LR' : 'RF';
  const scenario = input.scenario || 'S3_cuaca_lengkap_elnino';
  const commodity = input.commodity || 'Beras Medium';
  const region = input.region || 'Kota Bandar Lampung';
  const market = input.market || 'Pasar Tradisional';
  const temp = Number(input.temp ?? 28);
  const rain = Number(input.rain ?? 90);
  const humidity = Number(input.humidity ?? 78);
  const rainRatio = Number(input.rainRatio ?? 0.7);
  const dry = Boolean(input.dry);

  const commodityAdj = commodity === 'Beras Premium' ? 1450 : commodity === 'Beras IR64' ? 420 : 0;
  const regionAdj = region === 'Kota Metro' ? -120 : region === 'Lampung Selatan' ? -180 : region === 'Lampung Tengah' ? -80 : 220;
  const marketAdj = market === 'Pasar Modern' ? 680 : market === 'Grosir' ? -330 : 0;
  const dryness = Math.max(0, 1 - rainRatio);
  let weatherAdj;
  if (model === 'LR') {
    weatherAdj = (humidity - 78) * -8.1 + (rain - 90) * 0.24 + (temp - 28) * -12 + (dry ? -105.92 : 0) + (rainRatio - 0.7) * -50.87;
  } else {
    weatherAdj = dryness * 210 + Math.max(0, temp - 29) * 24 - Math.max(0, rain - 260) * 0.12;
    if (scenario === 'S1_tanpa_cuaca') weatherAdj = 0;
    if (scenario === 'S2_cuaca_harian') weatherAdj *= 0.42;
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
function localAnswer(query) {
  const q = String(query || '').toLocaleLowerCase('id').trim().replace(/\s+/g, ' ');
  const overview = snapshot.overview;
  const response = { answer: '' };
  if (!q) return { answer: 'Silakan tulis pertanyaan. Contoh: harga beras, data BMKG, model terbaik, atau cari di web harga beras Lampung.' };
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
  } else if (/(model terbaik|paling akurat|terbaik|akurasi)/.test(q)) {
    const best = overview.best;
    response.answer = `**Model terbaik pada snapshot tanpa anomali:** ${best.model} ${best.scenario}, dengan MAE ${fmtIdr(best.mae)}/kg, RMSE ${fmtIdr(best.rmse)}/kg, R² ${best.r2.toFixed(3)}, dan MAPE ${best.mape.toFixed(2)}%. Ini hasil satu hold-out waktu, bukan jaminan performa di masa depan.`;
    response.target = 'comparison';
  } else if (/(random forest|\brf\b|linear regression|\blr\b)/.test(q) && /(banding|beda|perband|versus|vs)/.test(q)) {
    response.answer = 'Random Forest dapat menangkap pola non-linear dan menjadi model terbaik pada skenario S1 di snapshot tanpa anomali. Linear Regression berfungsi sebagai baseline yang lebih mudah ditafsirkan melalui koefisien.';
    response.target = 'comparison';
  } else if (/(linear regression|regresi linear|koefisien)/.test(q)) {
    const lr = snapshot.metrics.find(item => item.data === 'tanpa_anomali' && item.scenario === 'S3_cuaca_lengkap_elnino' && item.model === 'LR');
    response.answer = `**Linear Regression** adalah model baseline. Pada S3 tanpa anomali, MAE-nya ${fmtIdr(lr.mae)}/kg, RMSE ${fmtIdr(lr.rmse)}/kg, R² ${lr.r2.toFixed(3)}, dan MAPE ${lr.mape.toFixed(2)}%. Koefisien membantu membaca arah hubungan linear, tetapi bukan bukti sebab-akibat.`;
    response.target = 'feature-explainer';
  } else if (/(algoritma|algoritme|hyperparameter|parameter model|pohon keputusan|onehot|standardscaler)/.test(q)) {
    response.answer = 'Random Forest menggunakan 200 pohon keputusan, random_state=42, dan n_jobs=-1. Kategori diubah dengan OneHotEncoder; fitur numerik RF tidak di-scaling. Linear Regression memakai StandardScaler untuk fitur numerik dan OneHotEncoder untuk kategori. Preprocessing dipelajari pada data train.';
    response.target = 'methodology';
  } else if (/(metodologi|metode penelitian|tahapan analisis|langkah analisis|\bmetode\b|pipeline|cara kerja|alur|proses analisis)/.test(q)) {
    response.answer = 'Alur analisis: membaca dan mengurutkan sheet Data_modeling_valid; memberi label anomali dan proxy kering; membentuk skenario fitur S1/S2/S3; membagi data kronologis 80% tanggal awal untuk train dan 20% akhir untuk test; melatih pipeline RF/LR; mengevaluasi MAE, RMSE, R², MAPE; lalu memeriksa feature importance dan uji statistik.';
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
    response.answer = 'Saya belum menemukan jawaban yang cukup spesifik. Coba tanyakan harga beras, data BMKG, model terbaik, metrik, fitur penting, metodologi, simulator, atau tulis “cari di web harga beras Lampung”.';
  }
  return response;
}

function cleanSearchText(value) {
  return value.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#x([\da-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16))).replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(Number(num))).replace(/\s+/g, ' ').trim();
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
  const result = localAnswer(q);
  const normalized = q.toLocaleLowerCase('id').replace(/\s+/g, ' ');
  if (/(prediksi|simulator|what-if|ramal|kemungkinan harga)/.test(normalized)) {
    result.target = 'simulator';
  } else if (/(metrik|performa|akurasi|random forest|linear regression|\bmae\b|\brmse\b|\br2\b|\bmape\b|bandingkan model)/.test(normalized) && !/(algoritma|algoritme|metode|metodologi|pipeline)/.test(normalized)) {
    result.target = 'comparison';
    result.table = { headers: ['Skenario', 'Model', 'MAE', 'RMSE', 'R²', 'MAPE'], rows: snapshot.metrics.filter(item => item.data === 'tanpa_anomali').map(item => [item.label, item.model, fmtIdr(item.mae), fmtIdr(item.rmse), item.r2.toFixed(3), `${item.mape.toFixed(2)}%`]) };
  } else if (/(algoritma|algoritme|metode|metodologi|pipeline|anomali|dataset|kolom data|uji statistik|spearman|mann-whitney)/.test(normalized)) {
    result.target = 'methodology';
  } else if (/(fitur penting|feature importance|koefisien|variabel dominan)/.test(normalized)) {
    result.target = 'feature-explainer';
  } else if (/(bmkg|cuaca|curah hujan|hujan|kelembapan|suhu|data)/.test(normalized)) {
    result.target = 'overview';
    result.table = { headers: ['Bulan', 'Harga relatif', 'Curah hujan', 'Proxy kering'], rows: snapshot.monthly.slice(-8).map(item => [item.month, item.price.toFixed(3), `${item.rain.toFixed(1)} mm`, item.dry ? 'Ya' : 'Tidak']) };
  }
  return result;
}

function handleApi(req, res, parsed) {
  if (parsed.pathname === '/api/health') {
    send(res, 200, JSON.stringify({ ok: true, service: 'beraslam' }), mime['.json']);
    return true;
  }
  if (parsed.pathname === '/api/predict' && req.method === 'POST') {
    let raw = '';
    req.on('data', chunk => { raw += chunk; });
    req.on('end', () => {
      try { return send(res, 200, JSON.stringify(predict(JSON.parse(raw || '{}'))), mime['.json']); }
      catch (error) { return send(res, 400, JSON.stringify({ error: 'Payload prediksi tidak valid.' }), mime['.json']); }
    });
    return true;
  }
  if (parsed.pathname === '/api/chat' && req.method === 'POST') {
    let raw = '';
    req.on('data', chunk => { raw += chunk; if (raw.length > 10000) req.destroy(); });
    req.on('end', async () => {
      try {
        const payload = JSON.parse(raw || '{}');
        const query = String(payload.query || '').slice(0, 500);
        return send(res, 200, JSON.stringify(await answerChat(query)), mime['.json']);
      } catch {
        return send(res, 400, JSON.stringify({ error: 'Pertanyaan chatbot tidak valid.' }), mime['.json']);
      }
    });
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

  let requestPath = decodeURIComponent(parsed.pathname === '/' ? '/index.html' : parsed.pathname);
  if (requestPath === '/manus-routes.json') requestPath = '/public/manus-routes.json';
  if (requestPath.includes('..')) return send(res, 400, 'Bad request');
  const filePath = path.join(root, requestPath);
  fs.stat(filePath, (error, stat) => {
    if (!error && stat.isFile()) {
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(filePath).pipe(res);
    } else {
      send(res, 404, 'Not found');
    }
  });
});

server.listen(port, '0.0.0.0', () => console.log(`BerasLam listening on http://0.0.0.0:${port}`));
