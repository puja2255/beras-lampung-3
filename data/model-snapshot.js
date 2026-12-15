const BERASLAM_DATA = {
  overview: {
    observations: 15951,
    uniqueDates: 577,
    series: 30,
    anomalies: 385,
    anomalyPct: 2.41,
    dryRows: 3767,
    dateStart: '2024-05-17',
    dateEnd: '2026-08-03',
    splitDate: '2026-02-23',
    best: { model: 'Random Forest', short: 'RF', scenario: 'S1 · tanpa cuaca', mae: 403.09, rmse: 545.64, r2: 0.518, mape: 2.75 }
  },
  metrics: [
    {data:'tanpa_anomali', scenario:'S1_tanpa_cuaca', label:'S1 · Tanpa cuaca', model:'LR', mae:493.69, rmse:578.49, r2:0.458, mape:3.37},
    {data:'tanpa_anomali', scenario:'S1_tanpa_cuaca', label:'S1 · Tanpa cuaca', model:'RF', mae:403.09, rmse:545.64, r2:0.518, mape:2.75},
    {data:'tanpa_anomali', scenario:'S2_cuaca_harian', label:'S2 · Cuaca harian', model:'LR', mae:487.88, rmse:570.47, r2:0.473, mape:3.34},
    {data:'tanpa_anomali', scenario:'S2_cuaca_harian', label:'S2 · Cuaca harian', model:'RF', mae:416.51, rmse:574.52, r2:0.465, mape:2.85},
    {data:'tanpa_anomali', scenario:'S3_cuaca_lengkap_elnino', label:'S3 · Cuaca lengkap + proxy kering', model:'LR', mae:474.67, rmse:578.38, r2:0.458, mape:3.29},
    {data:'tanpa_anomali', scenario:'S3_cuaca_lengkap_elnino', label:'S3 · Cuaca lengkap + proxy kering', model:'RF', mae:528.08, rmse:694.90, r2:0.218, mape:3.59},
    {data:'semua_data', scenario:'S1_tanpa_cuaca', label:'S1 · Tanpa cuaca', model:'LR', mae:655.27, rmse:904.83, r2:0.155, mape:4.39},
    {data:'semua_data', scenario:'S1_tanpa_cuaca', label:'S1 · Tanpa cuaca', model:'RF', mae:702.71, rmse:1377.88, r2:-0.960, mape:4.93},
    {data:'semua_data', scenario:'S2_cuaca_harian', label:'S2 · Cuaca harian', model:'LR', mae:653.50, rmse:904.30, r2:0.156, mape:4.39},
    {data:'semua_data', scenario:'S2_cuaca_harian', label:'S2 · Cuaca harian', model:'RF', mae:753.83, rmse:1596.21, r2:-1.631, mape:5.31},
    {data:'semua_data', scenario:'S3_cuaca_lengkap_elnino', label:'S3 · Cuaca lengkap + proxy kering', model:'LR', mae:664.85, rmse:944.46, r2:0.079, mape:4.50},
    {data:'semua_data', scenario:'S3_cuaca_lengkap_elnino', label:'S3 · Cuaca lengkap + proxy kering', model:'RF', mae:629.16, rmse:962.83, r2:0.043, mape:4.14}
  ],
  monthly: [
    {month:'Mei 24', price:0.963, rainRatio:1.758, rain:300.3, dry:false},
    {month:'Jun 24', price:0.963, rainRatio:0.990, rain:176.5, dry:false},
    {month:'Jul 24', price:0.967, rainRatio:1.000, rain:127.7, dry:false},
    {month:'Agu 24', price:0.976, rainRatio:0.612, rain:64.3, dry:true},
    {month:'Sep 24', price:0.983, rainRatio:0.654, rain:93.2, dry:true},
    {month:'Okt 24', price:0.988, rainRatio:0.747, rain:76.5, dry:true},
    {month:'Nov 24', price:0.991, rainRatio:1.000, rain:252.4, dry:false},
    {month:'Des 24', price:0.990, rainRatio:1.232, rain:295.7, dry:false},
    {month:'Jan 25', price:0.989, rainRatio:1.130, rain:395.1, dry:false},
    {month:'Feb 25', price:0.994, rainRatio:1.030, rain:272.9, dry:false},
    {month:'Mar 25', price:1.001, rainRatio:1.130, rain:289.4, dry:false},
    {month:'Apr 25', price:1.004, rainRatio:1.021, rain:239.2, dry:false},
    {month:'Mei 25', price:0.998, rainRatio:1.069, rain:182.6, dry:false},
    {month:'Jun 25', price:1.001, rainRatio:1.026, rain:182.8, dry:false},
    {month:'Jul 25', price:1.010, rainRatio:0.675, rain:86.2, dry:true},
    {month:'Agu 25', price:1.010, rainRatio:1.418, rain:148.9, dry:false},
    {month:'Sep 25', price:1.010, rainRatio:1.151, rain:164.2, dry:false},
    {month:'Okt 25', price:1.011, rainRatio:1.638, rain:167.7, dry:false},
    {month:'Nov 25', price:1.008, rainRatio:1.243, rain:313.8, dry:false},
    {month:'Des 25', price:1.005, rainRatio:1.938, rain:465.4, dry:false},
    {month:'Jan 26', price:1.004, rainRatio:1.000, rain:349.5, dry:false},
    {month:'Feb 26', price:1.000, rainRatio:1.078, rain:285.6, dry:false},
    {month:'Mar 26', price:0.999, rainRatio:1.000, rain:256.1, dry:false},
    {month:'Apr 26', price:0.999, rainRatio:1.000, rain:234.2, dry:false},
    {month:'Mei 26', price:1.002, rainRatio:0.954, rain:163.0, dry:false},
    {month:'Jun 26', price:1.008, rainRatio:0.496, rain:88.4, dry:true},
    {month:'Jul 26', price:1.018, rainRatio:0.407, rain:52.0, dry:true},
    {month:'Agu 26', price:1.022, rainRatio:0.631, rain:66.3, dry:true}
  ],
  importance: [
    {name:'commodity_name', label:'Komoditas', value:0.4357},
    {name:'region_name', label:'Wilayah', value:0.1983},
    {name:'market_type_name', label:'Jenis pasar', value:0.1608},
    {name:'rasio_hujan_vs_median_bulan', label:'Rasio hujan vs median', value:0.0522},
    {name:'kelembapan_bulanan_rata2_pct', label:'Kelembapan bulanan', value:0.0509},
    {name:'suhu_bulanan_rata2_c', label:'Suhu bulanan', value:0.0450},
    {name:'curah_hujan_bulanan_total_mm', label:'Curah hujan bulanan', value:0.0226},
    {name:'jumlah_hari_hujan_bulanan', label:'Hari hujan bulanan', value:0.0187},
    {name:'curah_hujan_harian_mm', label:'Curah hujan harian', value:0.0056},
    {name:'suhu_harian_rata2_c', label:'Suhu harian', value:0.0051},
    {name:'kelembapan_harian_rata2_pct', label:'Kelembapan harian', value:0.0040},
    {name:'kering', label:'Proxy kering', value:0.0010}
  ],
  coefficients: [
    {name:'kelembapan_bulanan_rata2_pct', label:'Kelembapan bulanan', value:-336.52},
    {name:'curah_hujan_bulanan_total_mm', label:'Curah hujan bulanan', value:166.73},
    {name:'jumlah_hari_hujan_bulanan', label:'Hari hujan bulanan', value:117.73},
    {name:'kering', label:'Proxy kering', value:-105.92},
    {name:'rasio_hujan_vs_median_bulan', label:'Rasio hujan vs median', value:-50.87},
    {name:'suhu_bulanan_rata2_c', label:'Suhu bulanan', value:-19.28},
    {name:'curah_hujan_harian_mm', label:'Curah hujan harian', value:8.03},
    {name:'kelembapan_harian_rata2_pct', label:'Kelembapan harian', value:-3.87},
    {name:'suhu_harian_rata2_c', label:'Suhu harian', value:3.69}
  ],
  dryTest: {
    dryMean:0.9984, wetMean:0.9965, difference:0.0019, u:22369780.50, p:0.3027,
    rho:0.0589, rhoP:1.848e-13, n:15566
  }
};
if (typeof window !== 'undefined') window.BERASLAM_DATA = BERASLAM_DATA;
if (typeof module !== 'undefined' && module.exports) module.exports = BERASLAM_DATA;
