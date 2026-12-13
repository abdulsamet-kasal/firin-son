// ─────────────────────────────────────────────────────────────────────
// CSV ve detaylı PDF dışa aktarım
// CSV indirme (sipariş/gider/stok/kârlılık) ve çok bölümlü detaylı dönem PDF'i.
// Klasik <script> olarak,
// index.html içinde bu sırayla yüklenir; tüm modüller global kapsamı paylaşır.
// ─────────────────────────────────────────────────────────────────────

// ─── CSV / DIŞA AKTARMA ─────────────────────────────────────────────
function csvIndir(tur) {
  let url = `${API_BASE}/api/disa-aktar/${tur}`;
  // Kârlılık / detaylı raporlarda Kârlılık sekmesindeki seçili tarih aralığını kullan
  if (tur === 'karlilik' || tur === 'detayli') {
    const b = document.getElementById('karlilik-baslangic');
    const s = document.getElementById('karlilik-bitis');
    if (b && s && b.value && s.value) url += `?baslangic=${b.value}&bitis=${s.value}`;
  }
  // POS mutabakat raporunda Kasa sekmesindeki seçili aralık kullanılır
  if (tur === 'pos-mutabakat') {
    const { baslangic, bitis } = donemAraligi('kasa');
    url += `?baslangic=${baslangic}&bitis=${bitis}`;
  }
  window.open(url, '_blank');
  showToast(tur === 'detayli'
    ? 'Detaylı rapor (CSV) indiriliyor... Excel ile açabilirsiniz 📊'
    : 'CSV indiriliyor... (Excel ile açabilirsiniz) 📊', 'info');
}

// Ekrandaki tarih aralığını oku ("karlilik" | "kasa")
function donemAraligi(prefix) {
  const b = document.getElementById(prefix + '-baslangic');
  const s = document.getElementById(prefix + '-bitis');
  const t = localDateStr();
  return {
    baslangic: (b && b.value) || t.slice(0, 8) + '01',
    bitis: (s && s.value) || t
  };
}

// Detaylı raporu CSV olarak indir (seçili dönem)
function detayliCsvIndir(prefix) {
  const { baslangic, bitis } = donemAraligi(prefix || 'karlilik');
  window.open(`${API_BASE}/api/disa-aktar/detayli?baslangic=${baslangic}&bitis=${bitis}`, '_blank');
  showToast('Detaylı rapor (CSV) indiriliyor... Excel ile açabilirsiniz 📊', 'info');
}

// ─── DETAYLI PDF RAPORU ─────────────────────────────────────────────
async function detayliPdfIndir(prefix) {
  const { baslangic, bitis } = donemAraligi(prefix || 'karlilik');
  try {
    const res = await apiFetch(`${API_BASE}/api/rapor/detayli?baslangic=${baslangic}&bitis=${bitis}`);
    const r = await res.json();
    if (r.error) { showToast(r.error, 'error'); return; }
    detayliPdfOlustur(r);
  } catch (err) {
    if (err.message !== 'UNAUTHORIZED') showToast('PDF oluşturulamadı!', 'error');
  }
}

function detayliPdfOlustur(r) {
  const o = r.ozet || {};
  const tl = (n) => fmtPara(n || 0);
  const th = (t) => ({ text: t, style: 'tH' });
  const bos = (t) => ({ text: t, italics: true, color: '#999', fontSize: 10, margin: [0, 6, 0, 6] });

  // Özet tablosu (kâr / zarar)
  const ozetBody = [
    [{ text: 'Sipariş Sayısı', style: 'ozL' }, { text: String(o.siparis_sayisi || 0), style: 'ozV' },
     { text: 'Toplam Adet', style: 'ozL' }, { text: String(o.toplam_adet || 0), style: 'ozV' }],
    [{ text: 'Ciro (Satış)', style: 'ozL' }, { text: tl(o.ciro), style: 'ozV' },
     { text: 'Tahsil Edilen', style: 'ozL' }, { text: tl(o.tahsil), style: 'ozV' }],
    [{ text: 'Tahsil – Nakit', style: 'ozL' }, { text: tl(o.tahsil_nakit), style: 'ozV' },
     { text: 'Tahsil – Kart (POS)', style: 'ozL' }, { text: tl(o.tahsil_kart), style: 'ozV' }],
    [{ text: 'POS Satışı (Siparişsiz)', style: 'ozL' }, { text: tl(o.pos_satis), style: 'ozV' },
     { text: 'Bekleyen Ödeme', style: 'ozL' }, { text: tl(o.bekleyen), style: 'ozV' }],
    [{ text: 'Ortalama Sepet', style: 'ozL' }, { text: tl(o.ortalama_sepet), style: 'ozV' },
     { text: '', style: 'ozL' }, { text: '', style: 'ozV' }],
    [{ text: 'Malzeme Maliyeti', style: 'ozL' }, { text: tl(o.malzeme_maliyeti), style: 'ozV' },
     { text: 'Brüt Kâr', style: 'ozL' }, { text: `${tl(o.brut_kar)}  (%${o.brut_marj || 0})`, style: 'ozV' }],
    [{ text: 'Diğer Giderler', style: 'ozL' }, { text: tl(o.gider_diger), style: 'ozV' },
     { text: 'Toplam Gider', style: 'ozL' }, { text: tl(o.gider_toplam), style: 'ozV' }],
    [{ text: 'NET KÂR / ZARAR', style: 'ozLb' }, { text: tl(o.net_kar), style: 'ozVb' },
     { text: 'Net Marj', style: 'ozLb' }, { text: `%${o.net_marj || 0}`, style: 'ozVb' }]
  ];

  const urunBody = [[th('Ürün'), th('Adet'), th('Sipariş'), th('Ciro'), th('Tahsil'), th('Maliyet'), th('Kâr'), th('Marj')]];
  (r.urunler || []).forEach((u) => urunBody.push([
    u.urun_turu, String(u.adet), String(u.siparis), tl(u.ciro), tl(u.tahsil), tl(u.maliyet),
    { text: tl(u.kar), color: (u.kar || 0) >= 0 ? '#2e7d32' : '#c62828', bold: true },
    `%${u.marj}`
  ]));

  const giderBody = [[th('Kategori'), th('Adet'), th('Toplam')]];
  (r.giderKategorileri || []).forEach((g) => giderBody.push([g.kategori, String(g.adet), tl(g.toplam)]));
  giderBody.push([
    { text: 'TOPLAM', bold: true, fillColor: '#fff3e0' }, { text: '', fillColor: '#fff3e0' },
    { text: tl(o.gider_toplam), bold: true, fillColor: '#fff3e0' }
  ]);

  const gunBody = [[th('Tarih'), th('Sipariş'), th('Adet'), th('Ciro'), th('Tahsil'), th('Gider')]];
  (r.gunler || []).forEach((g) => gunBody.push([g.gun, String(g.siparis), String(g.adet), tl(g.ciro), tl(g.tahsil), tl(g.gider)]));

  const musBody = [[th('Müşteri'), th('Telefon'), th('Sipariş'), th('Adet'), th('Ciro'), th('Bekleyen')]];
  (r.musteriler || []).forEach((m) => musBody.push([m.musteri_adi, formatTelefon(m.telefon), String(m.siparis), String(m.adet), tl(m.ciro), tl(m.bekleyen)]));

  const saatAktif = (r.saatlik || []).filter((s) => (s.adet || 0) > 0);
  const saatBody = [[th('Saat'), th('Sipariş'), th('Adet')]];
  saatAktif.forEach((s) => saatBody.push([`${s.saat}:00`, String(s.siparis), String(s.adet)]));

  const tesBody = [[th('#'), th('Müşteri'), th('Ürün'), th('Adet'), th('Tutar'), th('Ödeme'), th('Çıkış')]];
  (r.tamamlananlar || []).forEach((s, i) => tesBody.push([
    String(i + 1), s.musteri_adi, s.urun_turu, String(s.adet), tl(s.tutar),
    s.odeme_durumu === 'Ödendi' ? 'Ödendi' : 'Bekliyor', (s.cikis_zamani || '').slice(11, 16)
  ]));

  const tabloLayout = {
    hLineWidth: () => 0.5, vLineWidth: () => 0.5,
    hLineColor: () => '#e0e0e0', vLineColor: () => '#e0e0e0',
    fillColor: (row) => row === 0 ? '#e65100' : (row % 2 === 0 ? '#fafafa' : null)
  };
  const tablo = (widths, body) => ({ table: { headerRows: 1, widths, body }, layout: tabloLayout });

  const docDefinition = {
    pageSize: 'A4',
    pageMargins: [40, 60, 40, 60],
    header: { columns: [
      { text: (r.isletme_adi || 'Fırın').toUpperCase(), style: 'headerLeft', margin: [40, 20, 0, 0] },
      { text: 'Detaylı Kâr/Zarar Raporu', style: 'headerRight', margin: [0, 20, 40, 0] }
    ] },
    footer: function (p, c) { return { columns: [
      { text: 'Emanet Takip Sistemi — Detaylı Rapor', style: 'footerText', margin: [40, 0, 0, 0] },
      { text: `Sayfa ${p} / ${c}`, style: 'footerPage', margin: [0, 0, 40, 0] }
    ] }; },
    content: [
      { text: 'DETAYLI KÂR / ZARAR RAPORU', style: 'title', margin: [0, 0, 0, 4] },
      { text: `Dönem: ${r.baslangic} → ${r.bitis}    •    Oluşturma: ${new Date().toLocaleString('tr-TR')}`, style: 'subtitle', margin: [0, 0, 0, 16] },
      { text: 'Özet', style: 'sectionTitle', margin: [0, 0, 0, 8] },
      { table: { widths: ['auto', '*', 'auto', '*'], body: ozetBody }, layout: 'lightHorizontalLines', margin: [0, 0, 0, 6] },
      r.stok_aktif
        ? { text: 'Malzeme maliyeti, reçetedeki güncel malzeme alış fiyatlarından hesaplanır.', style: 'dipnot' }
        : { text: 'Stok takibi kapalı: malzeme maliyeti hesaplanmaz, tüm giderler net kâra dahil edilir.', style: 'dipnot' },

      { text: 'Ürün Bazlı Kârlılık', style: 'sectionTitle', margin: [0, 16, 0, 8] },
      (r.urunler || []).length ? tablo(['*', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto'], urunBody) : bos('Bu dönemde satış kaydı yok.'),

      { text: 'Giderler (Kategori)', style: 'sectionTitle', margin: [0, 16, 0, 8] },
      (r.giderKategorileri || []).length ? tablo(['*', 'auto', 'auto'], giderBody) : bos('Bu dönemde gider kaydı yok.'),

      { text: 'Gün Gün Döküm', style: 'sectionTitle', margin: [0, 16, 0, 8] },
      (r.gunler || []).length ? tablo(['auto', 'auto', 'auto', 'auto', 'auto', 'auto'], gunBody) : bos('Bu dönemde satış kaydı yok.'),

      { text: 'Müşteriler (ciroya göre)', style: 'sectionTitle', margin: [0, 16, 0, 8] },
      (r.musteriler || []).length ? tablo(['*', 'auto', 'auto', 'auto', 'auto', 'auto'], musBody) : bos('Bu dönemde müşteri kaydı yok.'),

      { text: 'Saatlik Yoğunluk', style: 'sectionTitle', margin: [0, 16, 0, 8] },
      saatAktif.length ? tablo(['auto', 'auto', 'auto'], saatBody) : bos('Bu dönemde veri yok.'),

      { text: 'Teslim Edilen Siparişler', style: 'sectionTitle', margin: [0, 16, 0, 8] },
      (r.tamamlananlar || []).length ? tablo(['auto', '*', 'auto', 'auto', 'auto', 'auto', 'auto'], tesBody) : bos('Bu dönemde teslim edilen sipariş yok.')
    ],
    styles: {
      headerLeft: { fontSize: 8, color: '#888', font: 'Roboto' },
      headerRight: { fontSize: 8, color: '#888', alignment: 'right', font: 'Roboto' },
      footerText: { fontSize: 7, color: '#aaa', font: 'Roboto' },
      footerPage: { fontSize: 7, color: '#aaa', alignment: 'right', font: 'Roboto' },
      title: { fontSize: 20, bold: true, color: '#e65100', font: 'Roboto' },
      subtitle: { fontSize: 10, color: '#888', font: 'Roboto' },
      sectionTitle: { fontSize: 13, bold: true, color: '#333', font: 'Roboto' },
      tH: { fontSize: 9, bold: true, color: '#fff', fillColor: '#e65100', margin: [4, 5, 4, 5], font: 'Roboto' },
      ozL: { fontSize: 9.5, color: '#666', margin: [6, 4, 6, 4], font: 'Roboto' },
      ozV: { fontSize: 10.5, bold: true, color: '#222', margin: [6, 4, 6, 4], font: 'Roboto' },
      ozLb: { fontSize: 10, bold: true, color: '#e65100', margin: [6, 5, 6, 5], font: 'Roboto' },
      ozVb: { fontSize: 12, bold: true, color: '#e65100', margin: [6, 5, 6, 5], font: 'Roboto' },
      dipnot: { fontSize: 8, color: '#999', italics: true, font: 'Roboto' }
    },
    defaultStyle: { fontSize: 9, color: '#333', font: 'Roboto' }
  };

  pdfMake.createPdf(docDefinition).download(`detayli-rapor-${r.baslangic}_${r.bitis}.pdf`);
  showToast('Detaylı PDF raporu indiriliyor... 📄', 'success');
}

