// ─────────────────────────────────────────────────────────────────────
// src/routes/cashier.js — gider & kasa uçları (hepsi admin korumalı)
// Gider ekleme/listeleme/silme, dönem kasa özeti (ciro + tahsil/bekleyen +
// nakit/kart kırılımı + siparişsiz POS satışları − giderler = net),
// POS mutabakatı (sistem kart toplamı vs girilen Z raporu) ve POS
// Z/satış kayıt uçları.
// ─────────────────────────────────────────────────────────────────────
const express = require('express');
const router = express.Router();

const { queryAll, queryOne, runSql } = require('../db');
const { KART_TUTAR_SQL, NAKIT_TUTAR_SQL } = require('../services/reports');
const { getLocalDateString, tarihAraligi } = require('../utils/date');
const { yuvarla } = require('../utils/format');
const { rolGerekli, kullaniciAdi } = require('../auth');
const { islemKaydet } = require('../services/logging');

// Giderleri listele (opsiyonel tarih aralığı)
router.get('/giderler', rolGerekli('admin'), (req, res) => {
  try {
    let { baslangic, bitis } = req.query;
    const gecerli = (t) => /^\d{4}-\d{2}-\d{2}$/.test(t || '');
    let sql = 'SELECT * FROM giderler';
    const params = [];
    if (gecerli(baslangic) && gecerli(bitis)) {
      if (baslangic > bitis) [baslangic, bitis] = [bitis, baslangic];
      sql += ' WHERE tarih BETWEEN ? AND ?';
      params.push(baslangic, bitis);
    }
    sql += ' ORDER BY tarih DESC, id DESC LIMIT 300';
    const liste = queryAll(sql, params);
    const toplam = liste.reduce((t, g) => t + (g.miktar || 0), 0);
    res.json({ liste, toplam });
  } catch (err) {
    console.error('Gider listesi hatası:', err);
    res.status(500).json({ error: 'Giderler yüklenemedi.' });
  }
});

router.post('/giderler', rolGerekli('admin'), (req, res) => {
  try {
    const { aciklama, miktar, kategori, tarih } = req.body || {};
    const acT = String(aciklama || '').trim();
    if (acT.length < 1 || acT.length > 80) return res.status(400).json({ error: 'Açıklama 1-80 karakter olmalıdır.' });
    const m = parseFloat(miktar);
    if (!Number.isFinite(m) || m <= 0 || m > 100000000) return res.status(400).json({ error: 'Geçerli bir tutar giriniz.' });
    const tarihT = /^\d{4}-\d{2}-\d{2}$/.test(tarih || '') ? tarih : getLocalDateString();
    const katT = String(kategori || 'Diğer').trim().slice(0, 30) || 'Diğer';
    runSql('INSERT INTO giderler (aciklama, miktar, kategori, tarih) VALUES (?, ?, ?, ?)', [acT, m, katT, tarihT]);
    res.json({ success: true, message: 'Gider eklendi.' });
  } catch (err) {
    console.error('Gider ekleme hatası:', err);
    res.status(500).json({ error: 'Gider eklenemedi.' });
  }
});

router.delete('/giderler/:id', rolGerekli('admin'), (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Geçersiz gider.' });
    runSql('DELETE FROM giderler WHERE id = ?', [id]);
    res.json({ success: true, message: 'Gider silindi.' });
  } catch (err) {
    console.error('Gider silme hatası:', err);
    res.status(500).json({ error: 'Gider silinemedi.' });
  }
});

// Dönem kasa özeti
router.get('/kasa', rolGerekli('admin'), (req, res) => {
  try {
    let { baslangic, bitis } = req.query;
    const gecerli = (t) => /^\d{4}-\d{2}-\d{2}$/.test(t || '');
    if (!gecerli(baslangic) || !gecerli(bitis)) {
      const bugun = getLocalDateString();
      baslangic = bugun.slice(0, 8) + '01';
      bitis = bugun;
    }
    if (baslangic > bitis) [baslangic, bitis] = [bitis, baslangic];
    const ciro = queryOne(`
      SELECT
        COALESCE(SUM(CASE WHEN odeme_durumu = 'Ödendi' THEN adet * COALESCE(birim_fiyat, 0) ELSE 0 END), 0) as gelir,
        COALESCE(SUM(CASE WHEN odeme_durumu != 'Ödendi' THEN adet * COALESCE(birim_fiyat, 0) ELSE 0 END), 0) as bekleyen,
        COALESCE(SUM(adet * COALESCE(birim_fiyat, 0)), 0) as ciro,
        COUNT(*) as siparis_sayisi,
        COALESCE(SUM(adet), 0) as toplam_adet
      FROM siparisler WHERE durum = 'Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?`, [baslangic, bitis]);
    const giderRow = queryOne(`SELECT COALESCE(SUM(miktar), 0) as gider FROM giderler WHERE tarih BETWEEN ? AND ?`, [baslangic, bitis]);
    const gider = giderRow ? giderRow.gider : 0;
    const kirilim = queryOne(`
      SELECT ${KART_TUTAR_SQL} as kart, ${NAKIT_TUTAR_SQL} as nakit
      FROM siparisler WHERE durum = 'Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?`, [baslangic, bitis]);
    const posSatisRow = queryOne(`SELECT COALESCE(SUM(tutar), 0) as toplam FROM pos_satis WHERE tarih BETWEEN ? AND ?`, [baslangic, bitis]);
    const posSatis = yuvarla(posSatisRow ? posSatisRow.toplam : 0);
    // pos_satis: siparişsiz POS satışları — gelir olarak net kâra eklenir
    res.json({
      baslangic, bitis,
      gelir: ciro.gelir, bekleyen: ciro.bekleyen, ciro: ciro.ciro,
      gelir_nakit: yuvarla(kirilim?.nakit || 0),
      gelir_kart: yuvarla(kirilim?.kart || 0),
      pos_satis: posSatis,
      siparis_sayisi: ciro.siparis_sayisi, toplam_adet: ciro.toplam_adet,
      gider, net: (ciro.gelir || 0) + posSatis - (gider || 0)
    });
  } catch (err) {
    console.error('Kasa hatası:', err);
    res.status(500).json({ error: 'Kasa hesaplanamadı.' });
  }
});

// Aylık kasa: gün gün gelir/ciro/gider/net dökümü
router.get('/kasa/aylik', rolGerekli('admin'), (req, res) => {
  try {
    const { baslangic, bitis } = tarihAraligi(req.query);
    const gelir = queryAll(`
      SELECT date(cikis_zamani) AS gun,
             COALESCE(SUM(CASE WHEN odeme_durumu = 'Ödendi' THEN adet * COALESCE(birim_fiyat, 0) ELSE 0 END), 0) AS gelir,
             COALESCE(SUM(adet * COALESCE(birim_fiyat, 0)), 0) AS ciro
      FROM siparisler
      WHERE durum = 'Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?
      GROUP BY gun`, [baslangic, bitis]);
    const gider = queryAll(`
      SELECT tarih AS gun, COALESCE(SUM(miktar), 0) AS gider
      FROM giderler WHERE tarih BETWEEN ? AND ? GROUP BY tarih`, [baslangic, bitis]);
    const harita = {};
    gelir.forEach((g) => { harita[g.gun] = { gun: g.gun, gelir: g.gelir, ciro: g.ciro, gider: 0 }; });
    gider.forEach((g) => {
      if (!harita[g.gun]) harita[g.gun] = { gun: g.gun, gelir: 0, ciro: 0, gider: 0 };
      harita[g.gun].gider = g.gider;
    });
    const gunler = Object.values(harita)
      .map((g) => ({ ...g, net: yuvarla((g.gelir || 0) - (g.gider || 0)) }))
      .sort((a, b) => a.gun.localeCompare(b.gun));
    res.json({ baslangic, bitis, gunler });
  } catch (err) {
    console.error('Aylık kasa hatası:', err);
    res.status(500).json({ error: 'Aylık kasa yüklenemedi.' });
  }
});

// POS mutabakatı: girilen Z raporu toplamı vs sistem kart tahsilatı
router.get('/pos/mutabakat', rolGerekli('admin'), (req, res) => {
  try {
    const { baslangic, bitis } = tarihAraligi(req.query);
    const kRow = queryOne(`
      SELECT ${KART_TUTAR_SQL} AS kart, ${NAKIT_TUTAR_SQL} AS nakit
      FROM siparisler WHERE durum = 'Tamamlandı' AND date(cikis_zamani) BETWEEN ? AND ?`,
      [baslangic, bitis]);
    const kartSiparissiz = queryOne(
      `SELECT COALESCE(SUM(tutar), 0) AS toplam FROM pos_satis WHERE tarih BETWEEN ? AND ?`,
      [baslangic, bitis]);
    const zKayit = queryAll(
      `SELECT id, tarih, tutar, aciklama FROM pos_z WHERE tarih BETWEEN ? AND ? ORDER BY tarih, id`,
      [baslangic, bitis]);
    const zToplam = yuvarla(zKayit.reduce((t, z) => t + (z.tutar || 0), 0));
    const sistemKart = yuvarla((kRow?.kart || 0) + (kartSiparissiz?.toplam || 0));
    res.json({
      baslangic, bitis,
      sistem_kart: sistemKart,
      sistem_kart_siparis: yuvarla(kRow?.kart || 0),       // siparişlerden kart tahsilatı
      sistem_kart_siparissiz: yuvarla(kartSiparissiz?.toplam || 0), // siparişsiz POS satışları
      sistem_nakit: yuvarla(kRow?.nakit || 0),
      pos_z: zToplam,
      z_kayitlari: zKayit,
      fark: yuvarla(sistemKart - zToplam)
    });
  } catch (err) {
    console.error('POS mutabakat hatası:', err);
    res.status(500).json({ error: 'POS mutabakatı hesaplanamadı.' });
  }
});

// Z raporu tutarı gir (mutabakat için)
router.post('/pos/z', rolGerekli('admin'), (req, res) => {
  try {
    const tutar = parseFloat((req.body || {}).tutar);
    const aciklama = ((req.body || {}).aciklama || '').trim().slice(0, 120);
    const tarih = ((req.body || {}).tarih || getLocalDateString());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih)) {
      return res.status(400).json({ error: 'Geçerli tarih giriniz (YYYY-AA-GG).' });
    }
    if (!Number.isFinite(tutar) || tutar <= 0) {
      return res.status(400).json({ error: 'Geçerli bir Z tutarı giriniz.' });
    }
    runSql('INSERT INTO pos_z (tarih, tutar, aciklama) VALUES (?, ?, ?)', [tarih, tutar, aciklama]);
    islemKaydet(kullaniciAdi(req), 'pos-z-gir', `${tarih}: ${yuvarla(tutar)} ₺`);
    res.json({ success: true, message: 'Z raporu tutarı kaydedildi.' });
  } catch (err) {
    console.error('POS Z kayıt hatası:', err);
    res.status(500).json({ error: 'Z raporu kaydedilemedi.' });
  }
});

router.delete('/pos/z/:id', rolGerekli('admin'), (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Geçersiz kayıt.' });
    runSql('DELETE FROM pos_z WHERE id = ?', [id]);
    islemKaydet(kullaniciAdi(req), 'pos-z-sil', `#${id}`);
    res.json({ success: true, message: 'Z kaydı silindi.' });
  } catch (err) {
    console.error('POS Z silme hatası:', err);
    res.status(500).json({ error: 'Z kaydı silinemedi.' });
  }
});

// Siparişsiz POS satışı (pide üstü, ayran vb.) — mutabakata ve kasa kart toplamına dahil edilir
router.post('/pos/satis', rolGerekli('admin'), (req, res) => {
  try {
    const tutar = parseFloat((req.body || {}).tutar);
    const aciklama = ((req.body || {}).aciklama || '').trim().slice(0, 120);
    const tarih = ((req.body || {}).tarih || getLocalDateString());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih)) {
      return res.status(400).json({ error: 'Geçerli tarih giriniz (YYYY-AA-GG).' });
    }
    if (!Number.isFinite(tutar) || tutar <= 0) {
      return res.status(400).json({ error: 'Geçerli bir tutar giriniz.' });
    }
    runSql('INSERT INTO pos_satis (tarih, tutar, aciklama) VALUES (?, ?, ?)', [tarih, tutar, aciklama || 'POS satışı']);
    islemKaydet(kullaniciAdi(req), 'pos-satis-ekle', `${tarih}: ${yuvarla(tutar)} ₺`);
    res.json({ success: true, message: 'POS satışı kaydedildi.' });
  } catch (err) {
    console.error('POS satış kayıt hatası:', err);
    res.status(500).json({ error: 'POS satışı kaydedilemedi.' });
  }
});

router.delete('/pos/satis/:id', rolGerekli('admin'), (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Geçersiz kayıt.' });
    runSql('DELETE FROM pos_satis WHERE id = ?', [id]);
    islemKaydet(kullaniciAdi(req), 'pos-satis-sil', `#${id}`);
    res.json({ success: true, message: 'POS satışı silindi.' });
  } catch (err) {
    console.error('POS satış silme hatası:', err);
    res.status(500).json({ error: 'POS satışı silinemedi.' });
  }
});

module.exports = router;
