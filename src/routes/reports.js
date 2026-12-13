// ─────────────────────────────────────────────────────────────────────
// src/routes/reports.js — rapor & dışa aktarma uçları
// Günlük ve tarih aralığı raporları (herkese açık), kârlılık / müşteri /
// saatlik / detaylı dönem raporları (admin) ve CSV dışa aktarma
// (siparisler, giderler, stok, karlilik, detayli, pos-mutabakat — admin).
// Detaylı raporun hesap mantığı services/reports.detayliRapor içindedir.
// ─────────────────────────────────────────────────────────────────────
const express = require('express');
const router = express.Router();

const { queryAll, queryOne } = require('../db');
const { birimFiyatGetir } = require('../services/settings');
const { urunMaliyet } = require('../services/inventory');
const { detayliRapor, KART_TUTAR_SQL, NAKIT_TUTAR_SQL } = require('../services/reports');
const { getLocalDateString, tarihAraligi } = require('../utils/date');
const { yuvarla, csvHucre } = require('../utils/format');
const { rolGerekli } = require('../auth');

// Günlük rapor (teslim edilenleri ÇIKIŞ tarihine göre sayar)
router.get('/rapor/gunluk', (req, res) => {
  try {
    const bugun = getLocalDateString();

    const urunRapor = queryAll(`
      SELECT urun_turu, SUM(adet) as toplam_adet, COUNT(*) as siparis_sayisi,
             COALESCE(SUM(adet * COALESCE(birim_fiyat, 0)), 0) as ciro
      FROM siparisler WHERE durum = 'Tamamlandı' AND date(cikis_zamani) = ?
      GROUP BY urun_turu
      ORDER BY ciro DESC`, [bugun]);

    const toplamRow = queryOne(`
      SELECT COALESCE(SUM(adet), 0) as toplam_adet,
             COUNT(*) as toplam_siparis,
             COALESCE(SUM(adet * COALESCE(birim_fiyat, 0)), 0) as toplam_ciro,
             COALESCE(SUM(CASE WHEN odeme_durumu = 'Ödendi' THEN adet * COALESCE(birim_fiyat, 0) ELSE 0 END), 0) as tahsil_ciro,
             COALESCE(SUM(CASE WHEN odeme_durumu != 'Ödendi' THEN adet * COALESCE(birim_fiyat, 0) ELSE 0 END), 0) as bekleyen_ciro
      FROM siparisler WHERE durum = 'Tamamlandı' AND date(cikis_zamani) = ?`, [bugun]);

    const tamamlananlar = queryAll(`
      SELECT * FROM siparisler WHERE durum = 'Tamamlandı' AND date(cikis_zamani) = ?
      ORDER BY cikis_zamani DESC`, [bugun]);

    res.json({ tarih: bugun, urunRapor, toplam: toplamRow, tamamlananlar, birim_fiyat: birimFiyatGetir() });
  } catch (err) {
    console.error('Rapor hatası:', err);
    res.status(500).json({ error: 'Rapor yüklenirken hata oluştu.' });
  }
});

// Tarih aralığı raporu
router.get('/rapor/aralik', (req, res) => {
  try {
    const tarihRegex = /^\d{4}-\d{2}-\d{2}$/;
    let { baslangic, bitis } = req.query;
    if (!tarihRegex.test(baslangic || '') || !tarihRegex.test(bitis || '')) {
      return res.status(400).json({ error: 'Geçerli tarih giriniz (YYYY-AA-GG).' });
    }
    if (baslangic > bitis) [baslangic, bitis] = [bitis, baslangic];

    const urunRapor = queryAll(`
      SELECT urun_turu, SUM(adet) as toplam_adet, COUNT(*) as siparis_sayisi,
             COALESCE(SUM(adet * COALESCE(birim_fiyat, 0)), 0) as ciro
      FROM siparisler WHERE durum = 'Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?
      GROUP BY urun_turu
      ORDER BY ciro DESC`, [baslangic, bitis]);

    const toplamRow = queryOne(`
      SELECT COALESCE(SUM(adet), 0) as toplam_adet,
             COUNT(*) as toplam_siparis,
             COALESCE(SUM(adet * COALESCE(birim_fiyat, 0)), 0) as toplam_ciro,
             COALESCE(SUM(CASE WHEN odeme_durumu = 'Ödendi' THEN adet * COALESCE(birim_fiyat, 0) ELSE 0 END), 0) as tahsil_ciro,
             COALESCE(SUM(CASE WHEN odeme_durumu != 'Ödendi' THEN adet * COALESCE(birim_fiyat, 0) ELSE 0 END), 0) as bekleyen_ciro
      FROM siparisler WHERE durum = 'Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?`, [baslangic, bitis]);

    const gunler = queryAll(`
      SELECT date(cikis_zamani) as gun, COUNT(*) as siparis_sayisi, COALESCE(SUM(adet), 0) as toplam_adet,
             COALESCE(SUM(adet * COALESCE(birim_fiyat, 0)), 0) as ciro
      FROM siparisler WHERE durum = 'Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?
      GROUP BY gun ORDER BY gun ASC`, [baslangic, bitis]);

    const tamamlananlar = queryAll(`
      SELECT * FROM siparisler WHERE durum = 'Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?
      ORDER BY cikis_zamani DESC`, [baslangic, bitis]);

    res.json({ baslangic, bitis, urunRapor, toplam: toplamRow, gunler, tamamlananlar, birim_fiyat: birimFiyatGetir() });
  } catch (err) {
    console.error('Aralık raporu hatası:', err);
    res.status(500).json({ error: 'Rapor yüklenirken hata oluştu.' });
  }
});

// Kârlılık raporu (ürün bazlı maliyet/kâr/marj)
router.get('/rapor/karlilik', rolGerekli('admin'), (req, res) => {
  try {
    const { baslangic, bitis } = tarihAraligi(req.query);
    const urunler = queryAll(`
      SELECT urun_turu,
             COALESCE(SUM(adet), 0) AS toplam_adet,
             COUNT(*) AS siparis_sayisi,
             COALESCE(SUM(adet * COALESCE(birim_fiyat, 0)), 0) AS ciro
      FROM siparisler
      WHERE durum = 'Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?
      GROUP BY urun_turu`, [baslangic, bitis]);
    const liste = urunler.map((u) => {
      const maliyetBirim = urunMaliyet(u.urun_turu);
      const maliyet = yuvarla(maliyetBirim * (u.toplam_adet || 0));
      const kar = yuvarla((u.ciro || 0) - maliyet);
      return {
        ...u,
        maliyet_birim: maliyetBirim,
        maliyet,
        kar,
        marj: u.ciro > 0 ? Math.round((kar / u.ciro) * 1000) / 10 : 0
      };
    }).sort((a, b) => b.kar - a.kar);
    const toplam = liste.reduce(
      (t, u) => ({ ciro: yuvarla(t.ciro + u.ciro), maliyet: yuvarla(t.maliyet + u.maliyet), kar: yuvarla(t.kar + u.kar) }),
      { ciro: 0, maliyet: 0, kar: 0 });
    toplam.marj = toplam.ciro > 0 ? yuvarla((toplam.kar / toplam.ciro) * 100) : 0;
    res.json({ baslangic, bitis, liste, toplam });
  } catch (err) {
    console.error('Kârlılık raporu hatası:', err);
    res.status(500).json({ error: 'Kârlılık raporu yüklenemedi.' });
  }
});

// Müşteri raporu (ciroya göre)
router.get('/rapor/musteriler', rolGerekli('admin'), (req, res) => {
  try {
    const { baslangic, bitis } = tarihAraligi(req.query);
    const liste = queryAll(`
      SELECT musteri_adi, telefon,
             COUNT(*) AS siparis_sayisi,
             COALESCE(SUM(adet), 0) AS toplam_adet,
             COALESCE(SUM(adet * COALESCE(birim_fiyat, 0)), 0) AS ciro,
             COALESCE(SUM(CASE WHEN odeme_durumu != 'Ödendi' THEN adet * COALESCE(birim_fiyat, 0) ELSE 0 END), 0) AS bekleyen
      FROM siparisler
      WHERE durum = 'Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?
      GROUP BY telefon, musteri_adi
      ORDER BY ciro DESC LIMIT 100`, [baslangic, bitis]);
    res.json({ baslangic, bitis, liste });
  } catch (err) {
    console.error('Müşteri raporu hatası:', err);
    res.status(500).json({ error: 'Müşteri raporu yüklenemedi.' });
  }
});

// Saatlik yoğunluk raporu (0-23 saatleri doldurulur)
router.get('/rapor/saatlik', rolGerekli('admin'), (req, res) => {
  try {
    const { baslangic, bitis } = tarihAraligi(req.query);
    const rows = queryAll(`
      SELECT strftime('%H', cikis_zamani) AS saat,
             COUNT(*) AS siparis_sayisi,
             COALESCE(SUM(adet), 0) AS toplam_adet
      FROM siparisler
      WHERE durum = 'Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?
      GROUP BY saat ORDER BY saat`, [baslangic, bitis]);
    const harita = {};
    rows.forEach((r) => { harita[r.saat] = r; });
    const liste = [];
    for (let h = 0; h < 24; h++) {
      const k = String(h).padStart(2, '0');
      liste.push(harita[k] || { saat: k, siparis_sayisi: 0, toplam_adet: 0 });
    }
    res.json({ baslangic, bitis, liste });
  } catch (err) {
    console.error('Saatlik rapor hatası:', err);
    res.status(500).json({ error: 'Saatlik rapor yüklenemedi.' });
  }
});

// Detaylı dönem raporu (kâr/zarar + tüm dökümler) — PDF/CSV dışa aktarmanın kaynağı
router.get('/rapor/detayli', rolGerekli('admin'), (req, res) => {
  try {
    const { baslangic, bitis } = tarihAraligi(req.query);
    res.json(detayliRapor(baslangic, bitis));
  } catch (err) {
    console.error('Detaylı rapor hatası:', err);
    res.status(500).json({ error: 'Detaylı rapor yüklenemedi.' });
  }
});

// CSV dışa aktarma
router.get('/disa-aktar/:tur', rolGerekli('admin'), (req, res) => {
  try {
    const tur = req.params.tur;
    let basliklar, satirlar, ad;
    if (tur === 'siparisler') {
      basliklar = ['id', 'musteri_adi', 'telefon', 'urun_turu', 'adet', 'birim_fiyat', 'tutar', 'durum', 'odeme_durumu', 'odeme_tipi', 'giris_zamani', 'cikis_zamani'];
      satirlar = queryAll('SELECT * FROM siparisler ORDER BY id DESC LIMIT 5000')
        .map((r) => [r.id, r.musteri_adi, r.telefon, r.urun_turu, r.adet, r.birim_fiyat,
          yuvarla((r.adet || 0) * (r.birim_fiyat || 0)), r.durum, r.odeme_durumu, r.odeme_tipi || '', r.giris_zamani, r.cikis_zamani]);
      ad = 'siparisler';
    } else if (tur === 'giderler') {
      basliklar = ['id', 'tarih', 'kategori', 'aciklama', 'miktar'];
      satirlar = queryAll('SELECT * FROM giderler ORDER BY id DESC LIMIT 5000')
        .map((r) => [r.id, r.tarih, r.kategori, r.aciklama, r.miktar]);
      ad = 'giderler';
    } else if (tur === 'stok') {
      basliklar = ['id', 'ad', 'birim', 'miktar', 'kritik', 'birim_maliyet', 'tedarikci', 'stok_degeri'];
      satirlar = queryAll('SELECT * FROM stok ORDER BY ad COLLATE NOCASE')
        .map((r) => [r.id, r.ad, r.birim, r.miktar, r.kritik, r.birim_maliyet, r.tedarikci,
          yuvarla((r.miktar || 0) * (r.birim_maliyet || 0))]);
      ad = 'stok';
    } else if (tur === 'karlilik') {
      // Özet (kâr/zarar) + ürün bazlı döküm
      const { baslangic, bitis } = tarihAraligi(req.query);
      const r = detayliRapor(baslangic, bitis);
      const o = r.ozet;
      const satir = (...h) => h.map(csvHucre).join(';');
      const parcalar = [];
      parcalar.push(satir(`${r.isletme_adi} — KÂRLILIK RAPORU`));
      parcalar.push(satir(`Dönem: ${baslangic} → ${bitis}`));
      parcalar.push('');
      parcalar.push(satir('Sipariş Sayısı', o.siparis_sayisi, 'Toplam Adet', o.toplam_adet));
      parcalar.push(satir('Ciro', o.ciro, 'Tahsil Edilen', o.tahsil, 'Bekleyen', o.bekleyen));
      parcalar.push(satir('Tahsil - Nakit', o.tahsil_nakit, 'Tahsil - Kart', o.tahsil_kart, 'POS Satışı (Siparişsiz)', o.pos_satis));
      parcalar.push(satir('Malzeme Maliyeti', o.malzeme_maliyeti, 'Brüt Kâr', o.brut_kar, 'Brüt Marj %', o.brut_marj));
      parcalar.push(satir('Diğer Giderler', o.gider_diger, 'Toplam Gider', o.gider_toplam));
      parcalar.push(satir('NET KÂR / ZARAR', o.net_kar, 'Net Marj %', o.net_marj));
      parcalar.push('');
      parcalar.push(satir('Ürün', 'Adet', 'Sipariş', 'Ciro', 'Tahsil', 'Maliyet', 'Kâr', 'Marj (%)'));
      r.urunler.forEach((u) => parcalar.push(satir(u.urun_turu, u.adet, u.siparis, u.ciro, u.tahsil, u.maliyet, u.kar, u.marj)));
      const csvKarlilik = '\uFEFF' + parcalar.join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="karlilik-${baslangic}_${bitis}.csv"`);
      return res.send(csvKarlilik);
    } else if (tur === 'detayli') {
      // Kâr/zarar + tüm dökümleri içeren çok bölümlü detaylı rapor
      const { baslangic, bitis } = tarihAraligi(req.query);
      const r = detayliRapor(baslangic, bitis);
      const o = r.ozet;
      const satir = (...h) => h.map(csvHucre).join(';');
      const bosluk = '';
      const bolum = (b) => ['', satir(String(b).toUpperCase())].join('\r\n');
      const parcalar = [];
      parcalar.push(satir(`${r.isletme_adi} — DETAYLI RAPOR`));
      parcalar.push(satir(`Dönem: ${r.baslangic} → ${r.bitis}`));
      parcalar.push(satir(`Oluşturma: ${getLocalDateString()}`));
      parcalar.push(bosluk);
      parcalar.push(bolum('ÖZET (KÂR / ZARAR)'));
      parcalar.push(satir('Alan', 'Değer'));
      parcalar.push(satir('Sipariş Sayısı', o.siparis_sayisi));
      parcalar.push(satir('Toplam Adet', o.toplam_adet));
      parcalar.push(satir('Ciro (Satış)', o.ciro));
      parcalar.push(satir('Tahsil Edilen', o.tahsil));
      parcalar.push(satir('Tahsil - Nakit', o.tahsil_nakit));
      parcalar.push(satir('Tahsil - Kart', o.tahsil_kart));
      parcalar.push(satir('POS Satışı (Siparişsiz)', o.pos_satis));
      parcalar.push(satir('Bekleyen Ödeme', o.bekleyen));
      parcalar.push(satir('Malzeme Maliyeti', o.malzeme_maliyeti));
      parcalar.push(satir('Brüt Kâr', o.brut_kar));
      parcalar.push(satir('Brüt Marj (%)', o.brut_marj));
      parcalar.push(satir('Diğer Giderler', o.gider_diger));
      parcalar.push(satir('Toplam Gider', o.gider_toplam));
      parcalar.push(satir('NET KÂR / ZARAR', o.net_kar));
      parcalar.push(satir('Net Marj (%)', o.net_marj));
      parcalar.push(satir('Ortalama Sepet', o.ortalama_sepet));
      parcalar.push(bolum('ÜRÜN BAZLI KÂRLILIK'));
      parcalar.push(satir('Ürün', 'Adet', 'Sipariş', 'Ciro', 'Tahsil', 'Maliyet', 'Kâr', 'Marj (%)'));
      r.urunler.forEach((u) => parcalar.push(satir(u.urun_turu, u.adet, u.siparis, u.ciro, u.tahsil, u.maliyet, u.kar, u.marj)));
      parcalar.push(bolum('GİDERLER (KATEGORİ)'));
      parcalar.push(satir('Kategori', 'Adet', 'Toplam'));
      if (r.giderKategorileri.length) r.giderKategorileri.forEach((g) => parcalar.push(satir(g.kategori, g.adet, g.toplam)));
      else parcalar.push(satir('(Kayıt yok)', '', ''));
      parcalar.push(bolum('GÜN GÜN DÖKÜM'));
      parcalar.push(satir('Tarih', 'Sipariş', 'Adet', 'Ciro', 'Tahsil', 'Gider'));
      r.gunler.forEach((g) => parcalar.push(satir(g.gun, g.siparis, g.adet, g.ciro, g.tahsil, g.gider)));
      parcalar.push(bolum('MÜŞTERİLER (ciroya göre)'));
      parcalar.push(satir('Müşteri', 'Telefon', 'Sipariş', 'Adet', 'Ciro', 'Bekleyen'));
      r.musteriler.forEach((m) => parcalar.push(satir(m.musteri_adi, m.telefon, m.siparis, m.adet, m.ciro, m.bekleyen)));
      parcalar.push(bolum('SAATLİK YOĞUNLUK'));
      parcalar.push(satir('Saat', 'Sipariş', 'Adet'));
      r.saatlik.filter((s) => s.siparis > 0).forEach((s) => parcalar.push(satir(s.saat + ':00', s.siparis, s.adet)));
      parcalar.push(bolum('TESLİM EDİLEN SİPARİŞLER'));
      parcalar.push(satir('id', 'Müşteri', 'Telefon', 'Ürün', 'Adet', 'Birim Fiyat', 'Tutar', 'Ödeme', 'Tip', 'Çıkış'));
      r.tamamlananlar.forEach((s) => parcalar.push(satir(s.id, s.musteri_adi, s.telefon, s.urun_turu, s.adet, s.birim_fiyat, s.tutar, s.odeme_durumu, s.odeme_tipi, s.cikis_zamani)));
      const csvDetay = '\uFEFF' + parcalar.join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="detayli-rapor-${baslangic}_${bitis}.csv"`);
      return res.send(csvDetay);
    } else if (tur === 'pos-mutabakat') {
      // POS mutabakat dökümü: sistem kart tahsilatı vs girilen Z raporu tutarları
      const { baslangic, bitis } = tarihAraligi(req.query);
      const satir = (...h) => h.map(csvHucre).join(';');
      const parcalar = [];
      parcalar.push(satir('POS MUTABAKAT RAPORU'));
      parcalar.push(satir(`Dönem: ${baslangic} → ${bitis}`));
      parcalar.push('');
      parcalar.push(satir('Tarih', 'Sipariş Kart Tahsilatı', 'Siparişsiz POS Satışı', 'Sistem Kart Toplamı', 'POS Z Raporu', 'Fark'));
      // Gün gün hesapla (mutabakat endpoint'indeki mantığın aynısı)
      const gunler = new Set([
        ...queryAll(`SELECT DISTINCT date(cikis_zamani) AS g FROM siparisler WHERE durum='Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?`, [baslangic, bitis]).map((r) => r.g),
        ...queryAll(`SELECT DISTINCT tarih AS g FROM pos_satis WHERE tarih BETWEEN ? AND ?`, [baslangic, bitis]).map((r) => r.g),
        ...queryAll(`SELECT DISTINCT tarih AS g FROM pos_z WHERE tarih BETWEEN ? AND ?`, [baslangic, bitis]).map((r) => r.g)
      ].filter(Boolean));
      [...gunler].sort().forEach((gun) => {
        const siparisKart = yuvarla(queryOne(`
          SELECT ${KART_TUTAR_SQL} AS t FROM siparisler
          WHERE durum = 'Tamamlandı' AND date(cikis_zamani) = ?`, [gun])?.t || 0);
        const siparissiz = yuvarla(queryOne(
          `SELECT COALESCE(SUM(tutar),0) AS t FROM pos_satis WHERE tarih = ?`, [gun])?.t || 0);
        const z = yuvarla(queryOne(
          `SELECT COALESCE(SUM(tutar),0) AS t FROM pos_z WHERE tarih = ?`, [gun])?.t || 0);
        const sistem = yuvarla(siparisKart + siparissiz);
        parcalar.push(satir(gun, siparisKart, siparissiz, sistem, z, yuvarla(sistem - z)));
      });
      const csvPos = '\uFEFF' + parcalar.join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="pos-mutabakat-${baslangic}_${bitis}.csv"`);
      return res.send(csvPos);
    } else {
      return res.status(400).json({ error: 'Geçersiz dışa aktarma türü.' });
    }
    const csv = '\uFEFF' + [basliklar.map(csvHucre).join(';')]
      .concat(satirlar.map((s) => s.map(csvHucre).join(';')))
      .join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${ad}-${getLocalDateString()}.csv"`);
    res.send(csv);
  } catch (err) {
    console.error('Dışa aktarma hatası:', err);
    res.status(500).json({ error: 'Dışa aktarma başarısız.' });
  }
});

module.exports = router;
