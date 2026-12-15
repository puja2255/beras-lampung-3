const data = window.BERASLAM_DATA;
const idr = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const dec = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const one = (selector, root = document) => root.querySelector(selector);
const all = (selector, root = document) => [...root.querySelectorAll(selector)];
function svgLine(points, color, width, dash = '') {
  return `<polyline points="${points}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`;
}
function renderTrendChart() {
  const host = one('#trendChart'); if (!host) return;
  const W=1080,H=270,pad={l:42,r:38,t:17,b:31}; const innerW=W-pad.l-pad.r,innerH=H-pad.t-pad.b;
  const prices=data.monthly.map(d=>d.price), rains=data.monthly.map(d=>d.rain), minPrice=.955,maxPrice=1.035,maxRain=500;
  const x=i=>pad.l+(i/(data.monthly.length-1))*innerW, yPrice=v=>pad.t+(maxPrice-v)/(maxPrice-minPrice)*innerH, yRain=v=>pad.t+(maxRain-v)/maxRain*innerH;
  const pricePts=prices.map((v,i)=>`${x(i).toFixed(1)},${yPrice(v).toFixed(1)}`).join(' '), rainPts=rains.map((v,i)=>`${x(i).toFixed(1)},${yRain(v).toFixed(1)}`).join(' ');
  const grid=[.96,.98,1,1.02].map(v=>`<line x1="${pad.l}" y1="${yPrice(v)}" x2="${W-pad.r}" y2="${yPrice(v)}" stroke="#e8ece6"/><text x="${pad.l-10}" y="${yPrice(v)+3}" text-anchor="end" fill="#9aa9a0" font-size="10" font-family="DM Mono,monospace">${v.toFixed(2)}</text>`).join('');
  const dryBands=data.monthly.map((d,i)=>d.dry?`<rect x="${x(i)-innerW/(data.monthly.length-1)/2}" y="${pad.t}" width="${innerW/(data.monthly.length-1)}" height="${innerH}" fill="#ebca7e" opacity=".16"/>`:'').join('');
  const labels=data.monthly.map((d,i)=>(i%4===0||i===data.monthly.length-1)?`<text x="${x(i)}" y="${H-7}" text-anchor="middle" fill="#9aa9a0" font-size="9" font-family="DM Mono,monospace">${d.month}</text>`:'').join('');
  const points=data.monthly.map((d,i)=>`<circle cx="${x(i)}" cy="${yPrice(d.price)}" r="${i===data.monthly.length-1?4:2.6}" fill="#2f5d50" stroke="#fcfcfa" stroke-width="${i===data.monthly.length-1?2:1}"><title>${d.month}: harga relatif ${dec.format(d.price)}; curah hujan ${dec.format(d.rain)} mm${d.dry?'; indikasi kering':''}</title></circle>`).join('');
  host.innerHTML=`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Grafik harga relatif dan curah hujan bulanan"><defs><linearGradient id="priceArea" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#2f5d50" stop-opacity=".12"/><stop offset="1" stop-color="#2f5d50" stop-opacity="0"/></linearGradient></defs>${dryBands}${grid}<path d="M ${pricePts.replaceAll(' ',' L ')} L ${x(data.monthly.length-1)} ${pad.t+innerH} L ${x(0)} ${pad.t+innerH} Z" fill="url(#priceArea)"/>${svgLine(pricePts,'#2f5d50',2.6)}${svgLine(rainPts,'#86ad9a',1.8,'5 5')}${points}${labels}</svg>`;
}
function renderMetrics(dataset='tanpa_anomali') {
  const rows=data.metrics.filter(d=>d.data===dataset), tbody=one('#metricsTable'); if (!tbody) return;
  const best=dataset==='tanpa_anomali'?'S1_tanpa_cuaca-RF':'S3_cuaca_lengkap_elnino-RF';
  tbody.innerHTML=rows.map(row=>{const isBest=`${row.scenario}-${row.model}`===best;return `<tr class="${isBest?'best-row':''}"><td>${row.label}</td><td><span>${row.model}</span>${row.model==='RF'?'Random Forest':'Linear Regression'}</td><td>${dec.format(row.mae)}</td><td>${dec.format(row.rmse)}</td><td>${row.r2.toFixed(3)}</td><td>${dec.format(row.mape)}%</td></tr>`}).join('');
  one('#datasetLabel').textContent=dataset==='tanpa_anomali'?'Versi utama':'Pembanding';
  renderMetricChart(dataset,one("#metricChoice")?.value||"mae");
}
function renderMetricChart(dataset='tanpa_anomali',metric='mae',hostSelector='#metricChart',titleSelector='#metricChartTitle',noteSelector='#metricChartNote',animate=false){
  const host=one(hostSelector);if(!host)return;
  const rfGradientId=`${host.id||'metric'}-rf-gradient`,lrGradientId=`${host.id||'metric'}-lr-gradient`;
  const rows=data.metrics.filter(row=>row.data===dataset),values=rows.map(row=>row[metric]);
  const diverging=metric==='r2',min=diverging?Math.min(0,...values):0,max=diverging?Math.max(0,...values):Math.max(...values),domainMin=diverging?min:0,domainMax=max||1,span=Math.max(domainMax-domainMin,Number.EPSILON);
  const scenarios=[['S1_tanpa_cuaca','S1 · Tanpa cuaca'],['S2_cuaca_harian','S2 · Cuaca harian'],['S3_cuaca_lengkap_elnino','S3 · Cuaca lengkap']];
  const label={mae:'MAE',rmse:'RMSE',r2:'R²',mape:'MAPE'}[metric]||'MAE';
  const note=metric==='r2'?'R² tidak memiliki satuan; nilai lebih tinggi lebih baik. Garis tengah menandai nol.':'Kesalahan dalam '+(metric==='mape'?'persen':'Rp/kg')+'; nilai lebih rendah lebih baik.';
  const title=one(titleSelector),footnote=one(noteSelector);if(title)title.textContent=`${label} per skenario`;
  if(footnote)footnote.textContent=note;
  const W=960,H=330,pad={l:62,r:24,t:20,b:66},plotW=W-pad.l-pad.r,plotH=H-pad.t-pad.b,baseY=pad.t+(domainMax/(span||1))*plotH;
  const y=value=>pad.t+(domainMax-value)/span*plotH,step=span/4,ticks=Array.from({length:5},(_,i)=>domainMin+i*step),groupW=plotW/scenarios.length,barW=Math.min(48,groupW*.2),gap=Math.min(12,barW*.24);
  const tickLabel=value=>metric==='r2'?value.toFixed(2):metric==='mape'?`${value.toFixed(1)}%`:idr.format(value);
  const grid=ticks.map(value=>{const yy=y(value);return `<line x1="${pad.l}" y1="${yy}" x2="${W-pad.r}" y2="${yy}" stroke="${Math.abs(value)<1e-9&&diverging?'#9ba99f':'#e8ece6'}" stroke-width="${Math.abs(value)<1e-9&&diverging?1.5:1}"/><text x="${pad.l-11}" y="${yy+4}" text-anchor="end" fill="#91a097" font-size="11" font-family="DM Mono,monospace">${tickLabel(value)}</text>`}).join('');
  const bars=scenarios.map(([key,name],i)=>{
    const center=pad.l+groupW*(i+.5),models=['RF','LR'];
    const marks=models.map((model,j)=>{const row=rows.find(item=>item.scenario===key&&item.model===model);if(!row)return '';const value=row[metric],x=center+(j===0?-1:1)*(barW+gap)/2-barW/2,yy=y(value),height=Math.max(2,Math.abs(baseY-yy)),gradientId=model==='RF'?rfGradientId:lrGradientId,display=metric==='r2'?value.toFixed(3):metric==='mape'?`${dec.format(value)}%`:`Rp ${idr.format(value)}`,labelY=value>=0?Math.max(pad.t+13,yy-9):Math.min(H-pad.b-3,yy+height+15);return `<rect class="metric-svg-bar ${model.toLowerCase()}${value<0?' negative':''}" x="${x}" y="${Math.min(yy,baseY)}" width="${barW}" height="${height}" rx="7" fill="url(#${gradientId})"><title>${name} · ${model}: ${display}</title></rect><text x="${x+barW/2}" y="${labelY}" text-anchor="middle" fill="#40564a" font-size="10" font-weight="600" font-family="DM Mono,monospace">${metric==='r2'?value.toFixed(2):metric==='mape'?value.toFixed(1):idr.format(value)}</text>`}).join('');
    return `${marks}<text x="${center}" y="${H-25}" text-anchor="middle" fill="#34473e" font-size="12" font-weight="700" font-family="Manrope,sans-serif">${name}</text>`;
  }).join('');
  host.innerHTML=`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik batang ${label} per skenario untuk Random Forest dan Linear Regression" preserveAspectRatio="xMidYMid meet"><defs><linearGradient id="${rfGradientId}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#447b69"/><stop offset="1" stop-color="#2f5d50"/></linearGradient><linearGradient id="${lrGradientId}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#b7cf8b"/><stop offset="1" stop-color="#91aa74"/></linearGradient></defs><rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" rx="12" fill="#f8f9f5"/>${grid}<line x1="${pad.l}" y1="${pad.t}" x2="${pad.l}" y2="${H-pad.b}" stroke="#dfe5de"/><line x1="${pad.l}" y1="${baseY}" x2="${W-pad.r}" y2="${baseY}" stroke="#b9c5bb" stroke-width="1.5"/>${bars}</svg>`;
  host.classList.remove('animate-bars');
  const marks=all('.metric-svg-bar',host);
  marks.forEach((bar,index)=>{bar.style.animationDelay=animate?`${index*45}ms`:''});
  if(animate){void host.offsetWidth;host.classList.add('animate-bars')}
}
function setMetricView(view='table'){
  const chart=view==='chart',layout=one('#comparisonLayout'),table=one('#metricsTableCard'),graph=one('#metricChartCard');
  if(table)table.hidden=chart;if(graph)graph.hidden=!chart;if(layout)layout.hidden=chart;
  all('.data-view-button').forEach(button=>{const active=button.dataset.metricView===view;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active))});
  if(chart)renderMetricChart(one('.segment.active')?.dataset.dataset||'tanpa_anomali',one('#metricChoice')?.value||'mae','#metricChart','#metricChartTitle','#metricChartNote',true);
}
function setFeatureView(view='chart'){
  all('[data-feature-view-panel]').forEach(panel=>panel.hidden=panel.dataset.featureViewPanel!==view);
  all('.feature-view-button').forEach(button=>{const active=button.dataset.featureView===view;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active))});
}
function setAnalysisView(view='table'){
  const chart=view==='chart',table=one('#projectResultsTable'),graph=one('#projectResultsChart');
  if(table)table.hidden=chart;if(graph)graph.hidden=!chart;
  all('.analysis-view-button').forEach(button=>{const active=button.dataset.analysisView===view;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active))});
  if(chart)requestAnimationFrame(()=>{if(!graph||!graph.hidden)renderMetricChart('tanpa_anomali',one('#projectMetricChoice')?.value||'mae','#projectMetricChart','#projectMetricTitle','#projectMetricNote',true)});
}
function renderBars() {
  const ih=one('#importanceBars'), ch=one('#coefficientBars'); if(!ih||!ch)return;
  const mi=data.importance[0].value; ih.innerHTML=data.importance.slice(0,8).map(item=>`<div class="bar-row"><span class="bar-label" title="${item.name}">${item.label}</span><div class="bar-track"><div class="bar-fill" style="width:${(item.value/mi*100).toFixed(1)}%"></div></div><span class="bar-number">${(item.value*100).toFixed(1)}%</span></div>`).join('');
  const mc=Math.max(...data.coefficients.map(d=>Math.abs(d.value))); ch.innerHTML=data.coefficients.slice(0,7).map(item=>`<div class="bar-row"><span class="bar-label" title="${item.name}">${item.label}</span><div class="bar-track"><div class="bar-fill" style="width:${(Math.abs(item.value)/mc*100).toFixed(1)}%"></div></div><span class="bar-number">${item.value>0?'+':''}${dec.format(item.value)}</span></div>`).join('');
  const importanceTable=one('#importanceTable'),coefficientTable=one('#coefficientTable');
  if(importanceTable)importanceTable.innerHTML=data.importance.slice(0,8).map(item=>`<tr><td>${item.label}</td><td>${(item.value*100).toFixed(2)}%</td><td>Kontribusi relatif dalam prediksi Random Forest.</td></tr>`).join('');
  if(coefficientTable)coefficientTable.innerHTML=data.coefficients.slice(0,7).map(item=>`<tr><td>${item.label}</td><td>${item.value>0?'+':''}${dec.format(item.value)}</td><td>${item.value>0?'Kenaikan terkait harga lebih tinggi':'Kenaikan terkait harga lebih rendah'}</td></tr>`).join('');
}
function renderPrediction(result) {
  if(!result) return; one('#resultPrice').innerHTML=`Rp ${idr.format(result.estimate)}<span>/kg</span>`; one('#resultRange').textContent=`Rentang indikatif Rp ${idr.format(result.low)} — Rp ${idr.format(result.high)}`; one('#resultModel').textContent=`${result.model} · ${result.scenario.startsWith('S1')?'S1':result.scenario.startsWith('S2')?'S2':'S3'}`; one('#resultScenario').textContent=result.scenario.startsWith('S1')?'S1 tanpa cuaca':result.scenario.startsWith('S2')?'S2 harian':'S3 lengkap'; const dry=result.inputs.dry; one('#resultTitle').textContent=dry?'Tekanan harga moderat':'Tekanan harga lebih stabil'; one('#resultText').textContent=dry?'Kondisi kering terdeteksi. Dalam snapshot ini, sinyal pasar lebih dominan daripada proxy cuaca dalam menentukan harga.':'Tidak ada indikasi kering. Estimasi terutama mengikuti komoditas, wilayah, dan jenis pasar yang dipilih.';
}
async function handlePrediction(event){
  event.preventDefault();const form=event.currentTarget;saveSimulatorInputs();const raw=Object.fromEntries(new FormData(form).entries());const payload={...raw,temp:Number(raw.temp),rain:Number(raw.rain),humidity:Number(raw.humidity),rainRatio:Number(raw.rainRatio),dry:form.elements.dry.checked};const button=one('.full-button',form),status=one('.form-status',form),original=button.innerHTML;button.disabled=true;button.innerHTML='Menghitung <span>…</span>';if(status)status.innerHTML='<span class="pulse"></span> menghitung';
  try{const response=await fetch('/api/predict',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const result=await response.json();if(!response.ok)throw new Error(result.error||'Gagal menghitung');one('#predictionResult')?.classList.remove('has-error');renderPrediction(result)}catch(error){one('#resultText').textContent='Server simulasi belum merespons. Coba lagi dalam beberapa saat.';one('#predictionResult')?.classList.add('has-error')}finally{button.disabled=false;button.innerHTML=original;if(status)status.innerHTML='<span class="pulse"></span> siap digunakan'}
}
async function sendChat(form){
  const input=one('input',form),query=input?.value?.trim();if(!query)return;const box=one('#chatMessages');if(!box)return;
  const user=document.createElement('div');user.className='chat-bubble user';user.textContent=query;box.append(user);const bot=document.createElement('div');bot.className='chat-bubble bot';bot.textContent='Sedang mencari jawaban…';box.append(bot);input.value='';box.scrollTop=box.scrollHeight;
  try{const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query})});const result=await response.json();if(!response.ok)throw new Error(result.error||'Chatbot tidak tersedia');bot.innerHTML=formatChatAnswer(result.answer||'Belum ada jawaban.');if(result.table)renderChatTable(result.table);if(result.target)setTimeout(()=>scrollToDashboardSection(result.target),100)}catch{bot.textContent='BerasBot sedang tidak dapat terhubung. Silakan coba lagi.'}
  box.scrollTop=box.scrollHeight;
}
function setChatOpen(open){const panel=one('#chatPanel');if(!panel)return;panel.classList.toggle('open',open);panel.setAttribute('aria-hidden',String(!open));}
const simulatorStorageKey='beraslam-simulator-inputs-v1';
function saveSimulatorInputs(){const form=one('#predictForm');if(!form)return;const values={};all('input,select',form).forEach(field=>{values[field.name]=field.type==='checkbox'?field.checked:field.value});try{localStorage.setItem(simulatorStorageKey,JSON.stringify(values))}catch{}}
function restoreSimulatorInputs(){const form=one('#predictForm');if(!form)return;try{const values=JSON.parse(localStorage.getItem(simulatorStorageKey)||'{}');all('input,select',form).forEach(field=>{if(!(field.name in values))return;if(field.type==='checkbox')field.checked=Boolean(values[field.name]);else field.value=values[field.name]})}catch{}}
function renderChatTable(table){const host=one('#chatMessages');if(!host||!table?.headers||!table?.rows?.length)return;const headers=table.headers.map(value=>`<th>${escapeHtml(value)}</th>`).join('');const rows=table.rows.map(row=>`<tr>${row.map(value=>`<td>${escapeHtml(value)}</td>`).join('')}</tr>`).join('');host.insertAdjacentHTML('beforeend',`<div class="chat-table-wrap"><table class="chat-data-table"><thead><tr>${headers}</tr></thead><tbody>${rows}</tbody></table></div>`)}
function setActiveNav(id){const target=id==='trend-monitor'?'overview':id;all('.nav-link').forEach(link=>link.classList.toggle('active',link.getAttribute('href')===`#${target}`));}
function scrollToDashboardSection(id){const main=one('.main-content'),target=one(`#${CSS.escape(id)}`);if(!main||!target)return;one('#sidebar')?.classList.remove('open');const mainRect=main.getBoundingClientRect(),targetRect=target.getBoundingClientRect(),header=one('.topbar'),offset=header?.offsetHeight||0;const top=main.scrollTop+targetRect.top-mainRect.top-offset-12;main.scrollTo({top:Math.max(0,top),behavior:'smooth'});setActiveNav(id)}
function wireSectionSpy(){
  const main=one('.main-content'),sections=all('.nav-link').map(link=>one(link.getAttribute('href'))).filter(Boolean);
  if(!main||!sections.length)return;
  let pending=false;
  const update=()=>{
    if(pending)return;pending=true;
    requestAnimationFrame(()=>{
      const mainRect=main.getBoundingClientRect();
      const marker=main.scrollTop+Math.max(one('.topbar')?.offsetHeight||0,Math.min(main.clientHeight*.3,250));
      let current=sections[0];
      for(const section of sections){
        const sectionStart=section.getBoundingClientRect().top-mainRect.top+main.scrollTop;
        if(sectionStart<=marker)current=section;else break;
      }
      setActiveNav(current.id);pending=false;
    });
  };
  main.addEventListener('scroll',update,{passive:true});
  window.addEventListener('resize',update,{passive:true});
  all('.nav-link').forEach(link=>link.addEventListener('click',()=>requestAnimationFrame(update)));
  update();
}
const infoDetails={
  best:`<p>Juara pada snapshot evaluasi tanpa anomali adalah <strong>Random Forest skenario S1</strong>, yang memakai komoditas, wilayah, dan tipe pasar tanpa fitur cuaca. Pada hold-out waktu, MAE-nya Rp403,09/kg, RMSE Rp545,64/kg, R² 0,518, dan MAPE 2,75%.</p><p>Angka ini merangkum periode uji 23 Februari–3 Agustus 2026. Ini bukan harga yang sedang berlaku, bukan jaminan akurasi di periode mendatang, dan simulator di halaman tidak memanggil model RF terlatih tersebut.</p>`,
  observations:`<p>Snapshot notebook mencatat <strong>15.951 baris</strong> dari 30 seri harga dan 577 tanggal unik. Seri dibentuk dari kombinasi komoditas, wilayah, dan jenis pasar.</p><p>Sumber yang disebut notebook adalah harga komoditas Bank Indonesia dan data cuaca BMKG pada sheet <code>Data_modeling_valid</code>. Berkas Excel sumber tidak disertakan, sehingga aplikasi menampilkan ringkasan hasil notebook alih-alih menghitung ulang dari data mentah.</p>`,
  period:`<p>Cakupan tanggal adalah 17 Mei 2024 sampai 3 Agustus 2026. Notebook mengurutkan data berdasarkan tanggal dan menetapkan tanggal potong 23 Februari 2026 pada contoh seluruh data.</p><ul><li>Train contoh seluruh data: 12.471 baris, 17 Mei 2024–20 Februari 2026.</li><li>Test contoh seluruh data: 3.480 baris, 23 Februari–3 Agustus 2026.</li><li>Pemisahan memakai 80% tanggal awal dan 20% tanggal akhir, tanpa pengacakan.</li></ul><p>Jumlah baris pada versi tanpa anomali dapat berbeda karena subset datanya berbeda.</p>`,
  dry:`<p>Label proxy kering dibuat saat curah hujan berada di bawah median historis untuk bulan kalender. Snapshot memiliki 3.767 baris berlabel kering (sekitar 23,6%).</p><p>Label tersebut bukan indeks ENSO/ONI dan tidak menyatakan El Niño secara resmi. Uji Mann–Whitney pada harga relatif menghasilkan p=0,3027. Korelasi Spearman ρ=+0,0589 memiliki besaran sangat lemah; p-value kecil pada sampel besar tidak berarti efeknya kuat atau kausal.</p>`,
  source:`<p>Notebook membaca sheet <code>Data_modeling_valid</code> dari berkas Excel gabungan. Data harga bersumber dari Bank Indonesia, sedangkan variabel cuaca bersumber dari BMKG.</p><p>Kolom yang tampak di notebook mencakup tanggal dan harga; komoditas, wilayah, tipe pasar; suhu, curah hujan, kelembapan harian/mingguan/bulanan; jumlah hari hujan; rasio hujan terhadap median bulan kalender; serta label ketersediaan/kategori harga dan indikasi kering.</p><p>File mentah tidak ikut dalam proyek ini. Karena itu, nilai dashboard bersifat snapshot dan tidak diperbarui otomatis dari lembaga sumber.</p>`,
  split:`<p>Data dibagi menurut tanggal, bukan secara acak: 80% tanggal pertama menjadi train dan 20% terakhir menjadi test. Contoh seluruh data memakai titik potong 23 Februari 2026.</p><p>Pendekatan temporal lebih sesuai untuk menguji pemakaian model pada tanggal yang lebih baru daripada data latihan. Namun, snapshot yang ada hanya menunjukkan satu hold-out; evaluasi bergulir pada beberapa periode akan memberi gambaran kestabilan yang lebih baik.</p>`,
  algorithms:`<p><strong>Random Forest:</strong> notebook menggunakan <code>RandomForestRegressor</code> dengan 200 pohon, <code>random_state=42</code>, dan <code>n_jobs=-1</code>. Gabungan pohon dapat menangkap pola non-linear; kontribusi fitur diringkas lewat impurity-based feature importance.</p><p><strong>Linear Regression:</strong> dipakai sebagai baseline yang mudah dibaca. Fitur numerik diskalakan dengan <code>StandardScaler</code>, fitur kategorikal diubah menjadi indikator dengan <code>OneHotEncoder(handle_unknown="ignore")</code>.</p><p>Keduanya memakai preprocessing dalam pipeline/ColumnTransformer agar encoder dan scaler dipelajari pada data train. Random Forest memakai fitur numerik tanpa scaling; kategori tetap di-one-hot.</p>`,
  rf:`<p>Feature importance RF S3 setelah kategori one-hot dijumlahkan kembali per fitur asal: komoditas 43,57%, wilayah 19,83%, tipe pasar 16,08%, rasio hujan terhadap median 5,22%, kelembapan bulanan 5,09%, dan suhu bulanan 4,50%.</p><p>Importance mengukur kontribusi relatif dalam model, bukan arah hubungan dan bukan bukti kausal. Kategori dominan juga dapat mencerminkan perbedaan dasar harga antarkomoditas atau wilayah.</p>`,
  lr:`<p>Koefisien Linear Regression numerik ditampilkan untuk S3. Karena fitur numerik distandardisasi, besaran koefisien berkaitan dengan perubahan satu standar deviasi pada fitur, bukan perubahan satu unit mentah.</p><p>Koefisien memberi arah hubungan linear bersyarat pada fitur lain dalam model, tetapi tidak membuktikan sebab-akibat. Kategori di-one-hot juga memiliki koefisien sendiri yang tidak seluruhnya ditampilkan dalam panel ringkas.</p>`,
  relative:`<p>Harga relatif dihitung dengan membagi harga pada suatu seri dengan median harga seri yang sama. Nilai 1,00 setara median seri; 1,02 berarti sekitar 2% di atas median seri.</p><p>Normalisasi ini membantu membandingkan posisi relatif antarseri, tetapi menghilangkan informasi rupiah nominal. Grafik tren bukan grafik harga nominal pasar.</p>`,
  rain:`<p>Curah hujan bulanan disajikan dalam milimeter. Grafik menampilkan 29 titik bulan dari Mei 2024 sampai Agustus 2026, bersama harga relatif dan penanda proxy kering.</p><p>Pergerakan bersama atau berlawanan pada grafik bersifat deskriptif. Harga beras juga dipengaruhi faktor pasar, pasokan, musim, kebijakan, dan variabel lain yang tidak seluruhnya tercakup pada model.</p>`,
  coverage:`<p>Ringkasan dataset: 15.951 observasi, 30 seri harga, 577 tanggal unik, periode 17 Mei 2024–3 Agustus 2026. Label anomali notebook ditetapkan untuk harga di atas Rp16.500/kg dan mencakup 385 baris (2,41%).</p><p>Benchmark menampilkan versi tanpa anomali dan semua data supaya dampak aturan tersebut dapat dibandingkan. Label ambang ini adalah keputusan analisis, bukan pemeriksaan manual bahwa setiap baris yang terlabel pasti salah.</p>`
};
function wireInfoPopups(){
  const dialog=one('#infoDialog'),title=one('#infoDialogTitle'),content=one('#infoDialogContent');if(!dialog)return;
  const groups=[['.stat-card',['best','observations','period','dry']],['.feature-card',['rf','lr']],['#project-details .guide-card',['source','observations','split','algorithms']],['#data-guide .guide-card',['relative','rain','dry','coverage']]];
  groups.forEach(([selector,keys])=>all(selector).forEach((card,index)=>{
    const key=keys[index];if(!key)return;card.classList.add('popup-card');card.tabIndex=0;card.setAttribute('role','button');card.setAttribute('aria-haspopup','dialog');card.dataset.infoKey=key;
    card.setAttribute('aria-label',`${card.querySelector('h3,.stat-label')?.textContent.trim()||'Informasi'} — buka penjelasan`);
    const open=()=>{title.textContent=card.querySelector('h3,.stat-label')?.textContent.trim()||'Detail analisis';content.innerHTML=infoDetails[key];dialog.showModal()};
    card.addEventListener('click',open);card.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open()}});
  }));
  one('.info-dialog-close',dialog)?.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});
}
function wire(){
  all('.segment').forEach(button=>button.addEventListener('click',()=>{all('.segment').forEach(x=>x.classList.remove('active'));button.classList.add('active');renderMetrics(button.dataset.dataset)}));
  all('.data-view-button').forEach(button=>button.addEventListener('click',()=>setMetricView(button.dataset.metricView)));
  all('.feature-view-button').forEach(button=>button.addEventListener('click',()=>setFeatureView(button.dataset.featureView)));
  all('.analysis-view-button').forEach(button=>button.addEventListener('click',()=>setAnalysisView(button.dataset.analysisView)));
  one('#metricChoice')?.addEventListener('change',event=>{const dataset=one('.segment.active')?.dataset.dataset||'tanpa_anomali';renderMetricChart(dataset,event.currentTarget.value)});
  one('#projectMetricChoice')?.addEventListener('change',event=>renderMetricChart('tanpa_anomali',event.currentTarget.value,'#projectMetricChart','#projectMetricTitle','#projectMetricNote'));
  setMetricView('table');
  setFeatureView('chart');setAnalysisView('table');
  restoreSimulatorInputs();all('#predictForm input,#predictForm select').forEach(field=>{field.addEventListener('input',saveSimulatorInputs);field.addEventListener('change',saveSimulatorInputs)});one('#predictForm')?.addEventListener('submit',handlePrediction); one('#mobileMenu')?.addEventListener('click',()=>one('#sidebar').classList.toggle('open')); all('.nav-link').forEach(link=>link.addEventListener('click',()=>{setActiveNav(link.getAttribute('href').slice(1));one('#sidebar').classList.remove('open')}));
  document.addEventListener('click',event=>{const sidebar=one('#sidebar'),menu=one('#mobileMenu');if(window.innerWidth<=780&&sidebar?.classList.contains('open')&&!sidebar.contains(event.target)&&!menu?.contains(event.target))sidebar.classList.remove('open')});
  one('#chatForm')?.addEventListener('submit',e=>{e.preventDefault();setChatOpen(true);sendChat(e.currentTarget)});
  all('.chat-suggestions button').forEach(button=>button.addEventListener('click',()=>{const form=one('#chatForm'),input=one('input',form);if(!form||!input)return;input.value=button.dataset.chatPrompt||button.textContent;setChatOpen(true);sendChat(form)}));
  one('#chatTrigger')?.addEventListener('click',e=>{e.stopPropagation();setChatOpen(true)});
  one('#chatClose')?.addEventListener('click',()=>setChatOpen(false));
  document.addEventListener('click',event=>{const panel=one('#chatPanel'),trigger=one('#chatTrigger');if(panel?.classList.contains('open')&&!panel.contains(event.target)&&!trigger?.contains(event.target))setChatOpen(false)});
  wireInfoPopups();
}
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function formatChatAnswer(value){return escapeHtml(value).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\n/g,'<br>')}
renderTrendChart();renderMetrics();renderBars();renderMetricChart('tanpa_anomali',one('#projectMetricChoice')?.value||'mae','#projectMetricChart','#projectMetricTitle','#projectMetricNote');wire();
wireSectionSpy();
function wireMotion(){
  if(!('IntersectionObserver' in window)||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const targets=all('.hero-copy,.hero-orbit,.stat-card,.section-heading,.insight-strip,.feature-card,.guide-card,.method-step');
  targets.forEach(target=>target.classList.add('motion-target'));
  const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
    entry.target.classList.toggle('motion-visible',entry.isIntersecting);
  }),{root:one('.main-content'),threshold:0,rootMargin:'100px 0px 180px 0px'});
  targets.forEach(target=>observer.observe(target));
}
wireMotion();
