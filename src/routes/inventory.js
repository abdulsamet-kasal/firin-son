// ─────────────────────────────────────────────────────────────────────
// src/routes/inventory.js — stok & reçete uçları
// Malzeme listeleme/ekleme/güncelleme/silme, stok hareketleri (giriş,
// çıkış, fire — alım tutarı girilirse kasaya gider yazar ve birim
// maliyeti günceller), hareket geçmişi ve ürün reçetesi okuma/kaydetme.
// ─────────────────────────────────────────────────────────────────────
const express = require('express');
const router = express.Router();

const { getDb, queryAll, queryOne, runSql, saveDatabase } = require('../db');
const { urunleriGetir } = require('../services/settings');
const { yuvarla } = require('../utils/format');
const { getLocalDateString } = require('../utils/date');
const { kullaniciAdi } = require('../auth');
const { islemKaydet } = require('../services/logging');

// Stok listesi
router.get('/stok', (req, res) => {
  try {
    const liste = queryAll('SELECT * FROM stok ORDER BY ad COLLATE NOCASE ASC')
      .map((r) => ({ ...r, dusuk: (r.miktar || 0) <= (r.kritik || 0) }));
    res.json(liste);
  } catch (err) {
    console.error('Stok listesi hatası:', err);
    res.status(500).json({ error: 'Stok yüklenemedi.' });
  }
});

// Malzeme ekle
router.post('/stok', (req, res) => {
  try {
    const { ad, birim, miktar, kritik, birim_maliyet, tedarikci } = req.body || {};
    const adT = String(ad || '').trim();
    if (adT.length < 1 || adT.length > 50) {
      return res.status(400).json({ error: 'Malzeme adı 1-50 karakter olmalıdır.' });
    }
    const m = parseFloat(miktar);
    const k = parseFloat(kritik);
    const bm = parseFloat(birim_maliyet);
    const miktarV = Number.isFinite(m) && m >= 0 ? yuvarla(m) : 0;
    const kritikV = Number.isFinite(k) && k >= 0 ? yuvarla(k) : 0;
    const bmV = Number.isFinite(bm) && bm >= 0 ? bm : 0;
    const tedT = String(tedarikci || '').trim().slice(0, 60);
    const birimT = String(birim || 'adet').trim().slice(0, 15) || 'adet';
    runSql('INSERT INTO stok (ad, birim, miktar, kritik, birim_maliyet, tedarikci) VALUES (?, ?, ?, ?, ?, ?)', [adT, birimT, miktarV, kritikV, bmV, tedT]);
    const row = queryOne('SELECT MAX(id) AS id FROM stok');
    if (miktarV > 0) {
      runSql('INSERT INTO stok_hareketleri (stok_id, tip, miktar, aciklama) VALUES (?, ?, ?, ?)',
        [row.id, 'giris', miktarV, 'Başlangıç stoğu']);
    }
    res.json({ success: true, id: row ? row.id : null, message: 'Malzeme eklendi.' });
  } catch (err) {
    console.error('Stok ekleme hatası:', err);
    res.status(500).json({ error: 'Malzeme eklenemedi.' });
  }
});

// Malzeme güncelle (miktar değil; miktar hareket ile değişir)
router.put('/stok/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Geçersiz malzeme.' });
    if (!queryOne('SELECT id FROM stok WHERE id = ?', [id])) {
      return res.status(404).json({ error: 'Malzeme bulunamadı.' });
    }
    const { ad, birim, kritik, birim_maliyet, tedarikci } = req.body || {};
    const adT = String(ad || '').trim();
    if (adT.length < 1 || adT.length > 50) return res.status(400).json({ error: 'Malzeme adı 1-50 karakter olmalıdır.' });
    const k = parseFloat(kritik);
    const kritikV = Number.isFinite(k) && k >= 0 ? k : 0;
    const bm = parseFloat(birim_maliyet);
    const bmV = Number.isFinite(bm) && bm >= 0 ? bm : 0;
    const tedT = String(tedarikci || '').trim().slice(0, 60);
    const birimT = String(birim || 'adet').trim().slice(0, 15) || 'adet';
    runSql('UPDATE stok SET ad = ?, birim = ?, kritik = ?, birim_maliyet = ?, tedarikci = ? WHERE id = ?', [adT, birimT, kritikV, bmV, tedT, id]);
    res.json({ success: true, message: 'Malzeme güncellendi.' });
  } catch (err) {
    console.error('Stok güncelleme hatası:', err);
    res.status(500).json({ error: 'Malzeme güncellenemedi.' });
  }
});

// Malzeme sil (bağlı hareket ve reçete kayıtları da silinir)
router.delete('/stok/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Geçersiz malzeme.' });
    const db = getDb();
    db.run('DELETE FROM stok WHERE id = ?', [id]);
    db.run('DELETE FROM stok_hareketleri WHERE stok_id = ?', [id]);
    db.run('DELETE FROM recete WHERE stok_id = ?', [id]);
    saveDatabase();
    res.json({ success: true, message: 'Malzeme silindi.' });
  } catch (err) {
    console.error('Stok silme hatası:', err);
    res.status(500).json({ error: 'Malzeme silinemedi.' });
  }
});

// Stok hareketi (giriş/çıkış/fire)
router.post('/stok/:id/hareket', (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Geçersiz malzeme.' });
    const stok = queryOne('SELECT * FROM stok WHERE id = ?', [id]);
    if (!stok) return res.status(404).json({ error: 'Malzeme bulunamadı.' });
    const g = req.body || {};
    const tip = ['giris', 'cikis', 'fire'].includes(g.tip) ? g.tip : 'giris';
    const miktar = parseFloat(g.miktar);
    if (!Number.isFinite(miktar) || miktar <= 0 || miktar > 1000000) {
      return res.status(400).json({ error: 'Geçerli bir miktar giriniz.' });
    }
    const miktarY = yuvarla(miktar);
    const yon = tip === 'giris' ? 1 : -1;
    const yeni = yuvarla((stok.miktar || 0) + yon * miktarY);
    const varsayilanAc = tip === 'giris' ? 'Manuel giriş' : (tip === 'fire' ? 'Fire / zayi' : 'Manuel çıkış');
    const aciklama = String(g.aciklama || varsayilanAc).slice(0, 120);

    const db = getDb();
    db.run('UPDATE stok SET miktar = ? WHERE id = ?', [yeni, id]);

    // Alım tutarı girildiyse: kasaya otomatik gider + malzeme alış fiyatını güncelle
    let gider = null;
    let yeniMaliyet = null;
    const tutar = parseFloat(g.tutar);
    if (tip === 'giris' && Number.isFinite(tutar) && tutar > 0) {
      gider = tutar;
      yeniMaliyet = yuvarla(tutar / miktarY);
      db.run('UPDATE stok SET birim_maliyet = ? WHERE id = ?', [yeniMaliyet, id]);
      db.run('INSERT INTO giderler (aciklama, miktar, kategori, tarih) VALUES (?, ?, ?, ?)',
        [`${stok.ad} alımı (${miktarY} ${stok.birim})`, gider, 'Malzeme Alımı', getLocalDateString()]);
    }

    db.run('INSERT INTO stok_hareketleri (stok_id, tip, miktar, aciklama) VALUES (?, ?, ?, ?)', [id, tip, miktarY, aciklama]);
    saveDatabase();
    islemKaydet(kullaniciAdi(req), 'stok-hareket', `${stok.ad} ${tip} ${miktarY} ${stok.birim}`);
    const guncel = queryOne('SELECT * FROM stok WHERE id = ?', [id]);
    res.json({
      success: true,
      stok: { ...guncel, dusuk: (guncel.miktar || 0) <= (guncel.kritik || 0) },
      gider, birim_maliyet: yeniMaliyet,
      message: 'Stok güncellendi.'
    });
  } catch (err) {
    console.error('Stok hareket hatası:', err);
    res.status(500).json({ error: 'Stok güncellenemedi.' });
  }
});

// Stok hareket geçmişi
router.get('/stok/hareketler', (req, res) => {
  try {
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const rows = queryAll(`
      SELECT h.*, s.ad AS stok_ad, s.birim
      FROM stok_hareketleri h LEFT JOIN stok s ON s.id = h.stok_id
      ORDER BY h.id DESC LIMIT ?`, [limit]);
    res.json(rows);
  } catch (err) {
    console.error('Hareket listesi hatası:', err);
    res.status(500).json({ error: 'Hareketler yüklenemedi.' });
  }
});

// Reçete listesi
router.get('/recete', (req, res) => {
  try {
    const rows = queryAll(`
      SELECT r.urun_turu, r.stok_id, r.miktar, s.ad AS stok_ad, s.birim
      FROM recete r LEFT JOIN stok s ON s.id = r.stok_id
      ORDER BY r.urun_turu ASC`);
    res.json(rows);
  } catch (err) {
    console.error('Reçete listesi hatası:', err);
    res.status(500).json({ error: 'Reçeteler yüklenemedi.' });
  }
});

// Reçete kaydet (bir ürünün tüm malzeme kalemleri)
router.put('/recete/:urun', (req, res) => {
  try {
    const urun = String(req.params.urun || '').trim();
    if (!urunleriGetir().some((u) => u.ad === urun)) {
      return res.status(400).json({ error: 'Geçersiz ürün.' });
    }
    const kalemler = (req.body || {}).kalemler;
    if (!Array.isArray(kalemler)) return res.status(400).json({ error: 'Reçete geçersiz.' });
    const db = getDb();
    db.run('DELETE FROM recete WHERE urun_turu = ?', [urun]);
    let sayi = 0;
    kalemler.forEach((k) => {
      const stokId = parseInt(k && k.stok_id, 10);
      const mik = parseFloat(k && k.miktar);
      if (Number.isInteger(stokId) && Number.isFinite(mik) && mik > 0 && mik <= 100000) {
        db.run('INSERT INTO recete (urun_turu, stok_id, miktar) VALUES (?, ?, ?)', [urun, stokId, yuvarla(mik)]);
        sayi++;
      }
    });
    saveDatabase();
    res.json({ success: true, message: `Reçete kaydedildi (${sayi} malzeme).` });
  } catch (err) {
    console.error('Reçete kaydetme hatası:', err);
    res.status(500).json({ error: 'Reçete kaydedilemedi.' });
  }
});

module.exports = router;
