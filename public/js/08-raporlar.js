// ─────────────────────────────────────────────────────────────────────
// Günlük ve aralık raporları
// Rapor verisini yükle/çiz (ürün dağılımı, teslim edilenler, gün dökümü) ve pdfmake ile gün sonu PDF'i üret.
// Klasik <script> olarak,
// index.html içinde bu sırayla yüklenir; tüm modüller global kapsamı paylaşır.
// ─────────────────────────────────────────────────────────────────────

// ─── RAPOR YÜKLEME (bugün veya tarih aralığı) ───────────────────────
async function raporYukle(tip = 'gunluk') {
  raporModu = tip;
  try {
    let url = `${API_BASE}/api/rapor/gunluk`;
    if (tip === 'aralik') {
      const b = document.getElementById('rapor-baslangic').value;
      const s = document.getElementById('rapor-bitis').value;
      if (!b || !s) { showToast('Başlangıç ve bitiş tarihi seçin!', 'warning'); return; }
      url = `${API_BASE}/api/rapor/aralik?baslangic=${b}&bitis=${s}`;
    }
    const res = await apiFetch(url);
    const data = await res.json();
    if (data.error) { showToast(data.error, 'error'); return; }
    raporVerisi = data;
    raporuCiz(data, tip);
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('Rapor yüklenemedi!', 'error');
  }
}

function bugunSec() {
  const bugun = localDateStr();
  document.getElementById('rapor-baslangic').value = bugun;
  document.getElementById('rapor-bitis').value = bugun;
  raporYukle('gunluk');
}

function raporuCiz(data, tip) {
  // Başlık / tarih
  if (tip === 'aralik') {
    document.getElementById('rapor-tarih').textContent = `${data.baslangic} → ${data.bitis} arası`;
  } else {
    document.getElementById('rapor-tarih').textContent =
      new Date().toLocaleDateString('tr-TR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  }

  const toplamAdet = data.toplam?.toplam_adet || 0;
  const toplamSiparis = data.toplam?.toplam_siparis || 0;
  const toplamCiro = data.toplam?.toplam_ciro || 0;

  document.getElementById('rapor-toplam-adet').textContent = toplamAdet;
  document.getElementById('rapor-toplam-siparis').textContent = toplamSiparis;
  document.getElementById('rapor-toplam-ciro').textContent = `${toplamCiro} ₺`;

  const ortalama = toplamSiparis > 0 ? (toplamAdet / toplamSiparis).toFixed(1) : 0;
  document.getElementById('rapor-ortalama').textContent = ortalama;

  // Ödeme özeti (sunucudan hesaplanır)
  const tamamlananlar = data.tamamlananlar || [];
  document.getElementById('rapor-tahsil').textContent = `${data.toplam?.tahsil_ciro || 0} ₺`;
  document.getElementById('rapor-bekleyen-odeme').textContent = `${data.toplam?.bekleyen_ciro || 0} ₺`;

  // Ürün dağılımı
  const urunListEl = document.getElementById('urun-rapor-list');
  if (data.urunRapor && data.urunRapor.length > 0) {
    const maxAdet = Math.max(...data.urunRapor.map(u => u.toplam_adet));
    urunListEl.innerHTML = data.urunRapor.map(u => {
      const yuzde = maxAdet > 0 ? (u.toplam_adet / maxAdet * 100) : 0;
      const ciro = u.ciro || 0;
      return `
        <div class="bg-dark-800/60 rounded-xl p-3.5">
          <div class="flex items-center justify-between mb-2">
            <span class="font-semibold text-gray-200 flex items-center gap-2"><span>${getUrunEmoji(u.urun_turu)}</span> ${escapeHtml(u.urun_turu)}</span>
            <div class="text-right">
              <span class="text-fire-400 font-bold text-lg">${u.toplam_adet}</span>
              <span class="text-dark-500 text-sm ml-1">adet</span>
              <span class="text-emerald-400 font-bold text-sm ml-2">${ciro} ₺</span>
            </div>
          </div>
          <div class="w-full bg-dark-700 rounded-full h-2">
            <div class="bg-gradient-to-r from-fire-500 to-fire-600 h-2 rounded-full transition-all duration-700" style="width:${yuzde}%"></div>
          </div>
          <div class="text-dark-500 text-xs mt-1">${u.siparis_sayisi} sipariş</div>
        </div>`;
    }).join('');
  } else {
    urunListEl.innerHTML = '<p class="text-dark-500 text-center py-4">Henüz veri yok</p>';
  }

  // Teslim edilenler
  const tamamlananEl = document.getElementById('tamamlanan-list');
  if (tamamlananlar.length > 0) {
    tamamlananEl.innerHTML = tamamlananlar.map(s => {
      const cikisZaman = new Date(s.cikis_zamani).toLocaleTimeString('tr-TR', { hour:'2-digit', minute:'2-digit' });
      const tutar = siparisTutar(s);
      const odendi = (s.odeme_durumu === 'Ödendi');
      const odemeIkon = s.odeme_tipi === 'Kart' ? '💳' : '💵';
      return `
        <div class="flex items-center justify-between bg-dark-800/40 rounded-xl px-4 py-3 hover:bg-dark-800/60 transition-colors">
          <div class="flex items-center gap-3">
            <span class="${odendi ? 'text-emerald-400' : 'text-amber-400'}">${odendi ? odemeIkon : '⏳'}</span>
            <div>
              <span class="font-semibold text-gray-200 text-sm">${escapeHtml(s.musteri_adi)}</span>
              <span class="text-dark-500 text-sm ml-2">${escapeHtml(s.urun_turu)}</span>
            </div>
          </div>
          <div class="text-right flex items-center gap-3">
            <span><span class="text-fire-400 font-bold">${s.adet}</span> <span class="text-dark-500 text-xs">adet</span></span>
            <span class="text-emerald-400 font-bold text-sm">${tutar} ₺</span>
            <span class="text-dark-600 text-xs">${cikisZaman}</span>
            ${odemeButonu(s)}
          </div>
        </div>`;
    }).join('');
  } else {
    tamamlananEl.innerHTML = '<p class="text-dark-500 text-center py-4">Henüz teslim yok</p>';
  }

  // Aktif (fırında) sayısı — hem rapor üstünde hem rozet
  document.getElementById('rapor-bekleyen').textContent = document.getElementById('active-count').textContent || '0';

  // Tarih aralığı günlük dökümü
  const gunlerKutu = document.getElementById('rapor-gunler-kutu');
  const gunlerEl = document.getElementById('rapor-gunler');
  if (tip === 'aralik' && data.gunler && data.gunler.length > 0) {
    gunlerKutu.classList.remove('hidden');
    gunlerEl.innerHTML = data.gunler.map(g => `
      <div class="flex items-center justify-between bg-dark-800/40 rounded-xl px-4 py-2.5">
        <span class="text-gray-300 text-sm">${g.gun}</span>
        <span class="text-dark-400 text-sm">${g.siparis_sayisi} sipariş</span>
        <span><span class="text-fire-400 font-bold">${g.toplam_adet}</span> <span class="text-dark-500 text-xs">adet</span></span>
        <span class="text-emerald-400 font-bold text-sm">${g.ciro || 0} ₺</span>
      </div>`).join('');
  } else {
    gunlerKutu.classList.add('hidden');
    gunlerEl.innerHTML = '';
  }
}

// ─── PDF GÜN SONU / ARALIK RAPORU ───────────────────────────────────
async function pdfIndir(zorlaGunluk = false) {
  try {
    const mod = zorlaGunluk ? 'gunluk' : raporModu;
    let data;
    if (!zorlaGunluk && raporVerisi) {
      data = raporVerisi;
    } else {
      const res = await apiFetch(`${API_BASE}/api/rapor/gunluk`);
      data = await res.json();
    }

    const baslik = mod === 'aralik'
      ? `RAPOR: ${data.baslangic} → ${data.bitis}`
      : 'GUN SONU RAPORU';
    const altBaslik = new Date().toLocaleDateString('tr-TR', { weekday:'long', year:'numeric', month:'long', day:'numeric' })
      + ' - Saat: ' + new Date().toLocaleTimeString('tr-TR', { hour:'2-digit', minute:'2-digit' });

    const toplamAdet = data.toplam?.toplam_adet || 0;
    const toplamSiparis = data.toplam?.toplam_siparis || 0;
    const toplamCiro = data.toplam?.toplam_ciro || 0;
    const tahsilCiro = data.toplam?.tahsil_ciro || 0;
    const tahsilNakit = data.toplam?.tahsil_nakit || 0;
    const tahsilKart = data.toplam?.tahsil_kart || 0;
    const bekleyenCiro = data.toplam?.bekleyen_ciro || 0;

    const tamamlananlar = data.tamamlananlar || [];

    const urunRows = (data.urunRapor || []).map(u => {
      const adet = u.toplam_adet || 0;
      const ciro = u.ciro || 0;
      const bf = adet > 0 ? (ciro / adet) : 0;
      return [
        u.urun_turu, (u.siparis_sayisi || 0).toString(), adet.toString(),
        `${bf} TL`, `${ciro} TL`
      ];
    });
    urunRows.push([
      { text:'TOPLAM', bold:true, fillColor:'#fff3e0' },
      { text:toplamSiparis.toString(), bold:true, fillColor:'#fff3e0' },
      { text:toplamAdet.toString(), bold:true, fillColor:'#fff3e0' },
      { text:'', fillColor:'#fff3e0' },
      { text:`${toplamCiro} TL`, bold:true, fillColor:'#fff3e0', color:'#e65100' }
    ]);

    const teslimatRows = tamamlananlar.map((s, i) => {
      const cikisZaman = new Date(s.cikis_zamani).toLocaleTimeString('tr-TR', { hour:'2-digit', minute:'2-digit' });
      const odeme = s.odeme_durumu === 'Ödendi'
        ? ('Odendi' + (s.odeme_tipi ? ` (${s.odeme_tipi})` : ''))
        : 'Bekliyor';
      return [(i+1).toString(), s.musteri_adi, s.urun_turu, s.adet.toString(), `${siparisTutar(s)} TL`, odeme, cikisZaman];
    });

    const docDefinition = {
      pageSize:'A4', pageMargins:[40,60,40,60],
      header: { columns:[
        { text:'EMANET TAKIP SISTEMI', style:'headerLeft', margin:[40,20,0,0] },
        { text:'Gun Sonu Raporu', style:'headerRight', margin:[0,20,40,0] }
      ]},
      footer: function(p,c) { return { columns:[
        { text:'Emanet Lahmacun & Pide Takip Sistemi', style:'footerText', margin:[40,0,0,0] },
        { text:`Sayfa ${p} / ${c}`, style:'footerPage', margin:[0,0,40,0] }
      ]}; },
      content: [
        { text:baslik, style:'title', margin:[0,0,0,5] },
        { text:altBaslik, style:'subtitle', margin:[0,0,0,20] },
        { columns:[
          { width:'*', stack:[{ text:'Toplam Siparis', style:'boxLabel' },{ text:toplamSiparis.toString(), style:'boxValue' }], margin:[0,0,5,0] },
          { width:'*', stack:[{ text:'Toplam Adet', style:'boxLabel' },{ text:toplamAdet.toString(), style:'boxValue' }], margin:[5,0,5,0] },
          { width:'*', stack:[{ text:'Tahsil Edilen', style:'boxLabel' },{ text:`${tahsilCiro} TL`, style:'boxValue' }, { text:`Nakit: ${tahsilNakit} TL - Kart: ${tahsilKart} TL`, style:'boxSub' }], margin:[5,0,5,0] },
          { width:'*', stack:[{ text:'Bekleyen Odeme', style:'boxLabel' },{ text:`${bekleyenCiro} TL`, style:'boxValue' }], margin:[5,0,5,0] },
          { width:'*', stack:[{ text:'TOPLAM CIRO', style:'boxLabel' },{ text:`${toplamCiro} TL`, style:'boxValueHL' }], margin:[5,0,0,0] }
        ], margin:[0,0,0,25] },
        { text:'Urun Bazli Ozet', style:'sectionTitle', margin:[0,0,0,8] },
        { table:{ headerRows:1, widths:['*','auto','auto','auto','auto'], body:[
          [{ text:'Urun Turu', style:'tH' },{ text:'Siparis', style:'tH' },{ text:'Adet', style:'tH' },{ text:'Birim', style:'tH' },{ text:'Tutar', style:'tH' }],
          ...urunRows
        ]}, layout:{ fillColor:r=>r===0?'#e65100':null, hLineWidth:()=>0.5, vLineWidth:()=>0.5, hLineColor:()=>'#e0e0e0', vLineColor:()=>'#e0e0e0' }, margin:[0,0,0,25] },
        { text:'Teslim Edilen Siparisler', style:'sectionTitle', margin:[0,0,0,8] },
        teslimatRows.length > 0 ? { table:{ headerRows:1, widths:[30,'*','auto','auto','auto','auto','auto'], body:[
          [{ text:'#', style:'tH' },{ text:'Musteri', style:'tH' },{ text:'Urun', style:'tH' },{ text:'Adet', style:'tH' },{ text:'Tutar', style:'tH' },{ text:'Odeme', style:'tH' },{ text:'Saat', style:'tH' }],
          ...teslimatRows
        ]}, layout:{ fillColor:r=>r===0?'#e65100':(r%2===0?'#fafafa':null), hLineWidth:()=>0.5, vLineWidth:()=>0.5, hLineColor:()=>'#e0e0e0', vLineColor:()=>'#e0e0e0' }} : { text:'Bu aralikta teslim edilen siparis bulunmamaktadir.', style:'emptyText' }
      ],
      styles: {
        headerLeft:{ fontSize:8, color:'#888', font:'Roboto' },
        headerRight:{ fontSize:8, color:'#888', alignment:'right', font:'Roboto' },
        footerText:{ fontSize:7, color:'#aaa', font:'Roboto' },
        footerPage:{ fontSize:7, color:'#aaa', alignment:'right', font:'Roboto' },
        title:{ fontSize:22, bold:true, color:'#e65100', font:'Roboto' },
        subtitle:{ fontSize:11, color:'#888', font:'Roboto' },
        sectionTitle:{ fontSize:14, bold:true, color:'#333', font:'Roboto' },
        boxLabel:{ fontSize:9, color:'#888', alignment:'center', margin:[8,8,8,2], font:'Roboto' },
        boxValue:{ fontSize:18, bold:true, color:'#333', alignment:'center', margin:[8,0,8,8], font:'Roboto' },
        boxSub:{ fontSize:9, color:'#666', alignment:'center', margin:[0,0,8,8], font:'Roboto' },
        boxValueHL:{ fontSize:18, bold:true, color:'#e65100', alignment:'center', margin:[8,0,8,8], font:'Roboto' },
        tH:{ fontSize:10, bold:true, color:'#fff', fillColor:'#e65100', margin:[4,6,4,6], font:'Roboto' },
        emptyText:{ fontSize:11, color:'#999', italics:true, margin:[0,10,0,0], font:'Roboto' }
      },
      defaultStyle:{ fontSize:10, color:'#333', font:'Roboto' }
    };

    const etiket = mod === 'aralik' ? `${data.baslangic}_${data.bitis}` : localDateStr();
    pdfMake.createPdf(docDefinition).download(`gun-sonu-raporu-${etiket}.pdf`);
    showToast('PDF raporu indiriliyor... 📄', 'success');
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('PDF oluşturulamadı!', 'error');
  }
}

