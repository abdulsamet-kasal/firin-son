// ─────────────────────────────────────────────────────────────────────
// src/routes/orders.js — sipariş yaşam döngüsü uçları
// Sipariş ekleme (doğrulama: ad 2-60, telefon 10 hane, geçerli ürün),
// aktif liste, tamamlama (fiyat yazımı + reçeteden stok düşümü + kritik
// stok uyarısı), ödeme durumu/tipi güncelleme, silme ve tamamlananlar.
// ─────────────────────────────────────────────────────────────────────
const express = require('express');
const router = express.Router();

const { queryAll, queryOne, runSql } = require('../db');
const { urunleriGetir, urunFiyatGetir, stokAktif } = require('../services/settings');
const { receteDus, urunMaliyet, kritikStokUyar } = require('../services/inventory');
const { islemKaydet } = require('../services/logging');
const { kullaniciAdi } = require('../auth');
const { getLocalDateString } = require('../utils/date');

// 1) Yeni sipariş ekle
router.post('/siparis', (req, res) => {
  try {
    const { musteri_adi, telefon, urun_turu } = req.body || {};
    if (!musteri_adi || !telefon || !urun_turu) {
      return res.status(400).json({ error: 'Tüm alanlar zorunludur.' });
    }
    const isim = String(musteri_adi).trim();
    if (isim.length < 2 || isim.length > 60) {
      return res.status(400).json({ error: 'Müşteri adı 2-60 karakter olmalıdır.' });
    }
    const telefonTemiz = String(telefon).replace(/\s/g, '');
    if (!/^\d{10}$/.test(telefonTemiz)) {
      return res.status(400).json({ error: 'Telefon numarası 10 hane olmalıdır (başında 0 olmadan).' });
    }
    const gecerliUrunler = urunleriGetir().map((u) => u.ad);
    if (!gecerliUrunler.includes(urun_turu)) {
      return res.status(400).json({ error: 'Geçersiz ürün türü.' });
    }
    runSql(`INSERT INTO siparisler (musteri_adi, telefon, urun_turu) VALUES (?, ?, ?)`,
      [isim, telefonTemiz, urun_turu]);
    // Not: sql.js 'export()' çağrısı bağlantıyı yeniden açtığı için last_insert_rowid sıfırlanır.
    // Bu yüzden MAX(id) kullanıyoruz.
    const row = queryOne('SELECT MAX(id) AS id FROM siparisler');
    res.json({ success: true, id: row ? row.id : null, message: 'Sipariş başarıyla eklendi.' });
  } catch (err) {
    console.error('Sipariş ekleme hatası:', err);
    res.status(500).json({ error: 'Sipariş eklenirken bir hata oluştu.' });
  }
});

// 2) Aktif siparişleri getir
router.get('/siparisler/aktif', (req, res) => {
  try {
    res.json(queryAll(`SELECT * FROM siparisler WHERE durum = 'Fırında' ORDER BY giris_zamani ASC`));
  } catch (err) {
    console.error('Aktif siparişler hatası:', err);
    res.status(500).json({ error: 'Siparişler yüklenirken hata oluştu.' });
  }
});

// 3) Siparişi tamamla
router.put('/siparis/:id/tamamla', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: 'Geçersiz sipariş.' });
    }
    const adet = parseInt((req.body || {}).adet, 10);
    if (!Number.isInteger(adet) || adet < 1 || adet > 999) {
      return res.status(400).json({ error: 'Geçerli bir adet giriniz (1-999).' });
    }
    const siparis = queryOne('SELECT * FROM siparisler WHERE id = ?', [id]);
    if (!siparis) return res.status(404).json({ error: 'Sipariş bulunamadı.' });
    // Çift tıklamada aynı sipariş için ikinci kez stok düşülmesini önler.
    if (siparis.durum !== 'Fırında') return res.status(400).json({ error: 'Bu sipariş zaten tamamlanmış.' });

    runSql(`UPDATE siparisler SET durum = 'Tamamlandı', adet = ?, birim_fiyat = ?, cikis_zamani = datetime('now', 'localtime') WHERE id = ?`,
      [adet, urunFiyatGetir(siparis.urun_turu), id]);
    const guncellenmis = queryOne('SELECT * FROM siparisler WHERE id = ?', [id]);
    const tutar = (guncellenmis.adet || 0) * (guncellenmis.birim_fiyat || 0);
    // Reçetedeki malzemeleri stoktan düş (stok takibi açıksa)
    if (stokAktif()) receteDus(id, siparis.urun_turu, adet);
    const dusukStok = stokAktif()
      ? queryAll('SELECT ad FROM stok WHERE miktar <= kritik').map((s) => s.ad)
      : [];
    islemKaydet(kullaniciAdi(req), 'siparis-tamamla', `#${id} ${siparis.urun_turu} ${adet} adet`);
    // Kritik stok varsa işletme sahibine otomatik WhatsApp uyarısı (arka planda)
    if (stokAktif()) kritikStokUyar();
    res.json({
      success: true, siparis: guncellenmis, tutar, dusuk_stok: dusukStok,
      birim_maliyet: stokAktif() ? urunMaliyet(siparis.urun_turu) : 0,
      message: 'Sipariş tamamlandı.'
    });
  } catch (err) {
    console.error('Sipariş tamamlama hatası:', err);
    res.status(500).json({ error: 'Sipariş tamamlanırken hata oluştu.' });
  }
});

// 4) Ödeme durumunu değiştir (Bekliyor / Ödendi) — ödeme tipi de ( Nakit / Kart ) beraberinde gelebilir
router.put('/siparis/:id/odeme', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: 'Geçersiz sipariş.' });
    }
    const odeme = (req.body || {}).odeme_durumu;
    if (!['Bekliyor', 'Ödendi'].includes(odeme)) {
      return res.status(400).json({ error: 'Geçersiz ödeme durumu.' });
    }
    const siparis = queryOne('SELECT * FROM siparisler WHERE id = ?', [id]);
    if (!siparis) return res.status(404).json({ error: 'Sipariş bulunamadı.' });

    // Ödeme tipi: ödeme alındıysa Nakit/Kart seçilmeli; geri alınırken tip temizlenir
    const gonderenTip = ((req.body || {}).odeme_tipi || '').trim();
    let tip = '';
    if (odeme === 'Ödendi') {
      tip = ['Nakit', 'Kart'].includes(gonderenTip) ? gonderenTip : '';
      if (!tip) return res.status(400).json({ error: 'Ödeme tipi seçiniz (Nakit / Kart).' });
    }
    runSql('UPDATE siparisler SET odeme_durumu = ?, odeme_tipi = ? WHERE id = ?', [odeme, tip, id]);
    islemKaydet(kullaniciAdi(req), 'odeme-guncelle',
      `#${id} ${odeme}${tip ? ' (' + tip + ')' : ''}`);
    res.json({ success: true, siparis: queryOne('SELECT * FROM siparisler WHERE id = ?', [id]) });
  } catch (err) {
    console.error('Ödeme güncelleme hatası:', err);
    res.status(500).json({ error: 'Ödeme durumu güncellenemedi.' });
  }
});

// 5) Siparişi sil
router.delete('/siparis/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: 'Geçersiz sipariş.' });
    }
    const siparis = queryOne('SELECT * FROM siparisler WHERE id = ?', [id]);
    if (!siparis) return res.status(404).json({ error: 'Sipariş bulunamadı.' });
    runSql('DELETE FROM siparisler WHERE id = ?', [id]);
    res.json({ success: true, message: 'Sipariş silindi.' });
  } catch (err) {
    console.error('Sipariş silme hatası:', err);
    res.status(500).json({ error: 'Sipariş silinirken hata oluştu.' });
  }
});

// 6) Tamamlanan siparişler (isim/telefon aramalı)
router.get('/siparisler/tamamlanan', (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    let sql = `SELECT * FROM siparisler WHERE durum = 'Tamamlandı'`;
    const params = [];
    if (q) {
      sql += ` AND (musteri_adi LIKE ? OR telefon LIKE ?)`;
      params.push(`%${q}%`, `%${q.replace(/\s/g, '')}%`);
    } else {
      const tarih = /^\d{4}-\d{2}-\d{2}$/.test(req.query.tarih || '') ? req.query.tarih : getLocalDateString();
      sql += ` AND date(cikis_zamani) = ?`;
      params.push(tarih);
    }
    sql += ` ORDER BY cikis_zamani DESC LIMIT 200`;
    res.json(queryAll(sql, params));
  } catch (err) {
    console.error('Tamamlanan siparişler hatası:', err);
    res.status(500).json({ error: 'Liste yüklenemedi.' });
  }
});

module.exports = router;
