// ─────────────────────────────────────────────────────────────────────
// src/routes/settings.js — işletme ayarları uçları
// GET /ayarlar (herkes) ve PUT /ayarlar (yalnızca admin): birim fiyat,
// ürün listesi, işletme adı, sahip telefonu, kritik stok uyarısı,
// stok takibi aç/kapa, otomatik cevap, hazırlık süresi ve mesaj şablonu.
// ─────────────────────────────────────────────────────────────────────
const express = require('express');
const router = express.Router();

const {
  birimFiyatGetir, urunleriGetir, ayarGetir, ayarKaydet, stokAktif
} = require('../services/settings');
const { BIRIM_FIYAT_VARSAYILAN } = require('../config/defaults');
const { rolGerekli, kullaniciAdi } = require('../auth');
const { islemKaydet } = require('../services/logging');

// Ayarları oku
router.get('/ayarlar', (req, res) => {
  res.json({
    birim_fiyat: birimFiyatGetir(),
    urunler: urunleriGetir(),
    isletme_adi: ayarGetir('isletme_adi', 'Fırın'),
    sahip_telefon: ayarGetir('sahip_telefon', ''),
    kritik_uyari: ayarGetir('kritik_uyari', '1') === '1',
    stok_aktif: stokAktif(),
    oto_cevap: ayarGetir('oto_cevap', '1') === '1',
    hazirlik_dk: parseInt(ayarGetir('hazirlik_dk', '15'), 10) || 15,
    mesaj_sablonu: ayarGetir('mesaj_sablonu', '')
  });
});

// Ayarları güncelle (yalnızca admin)
router.put('/ayarlar', rolGerekli('admin'), (req, res) => {
  try {
    const b = req.body || {};
    const { birim_fiyat, urunler, isletme_adi, sahip_telefon, kritik_uyari, stok_aktif, oto_cevap, hazirlik_dk, mesaj_sablonu } = b;

    if (birim_fiyat !== undefined) {
      const f = parseFloat(birim_fiyat);
      if (!Number.isFinite(f) || f < 0 || f > 100000) {
        return res.status(400).json({ error: 'Geçersiz birim fiyat.' });
      }
      ayarKaydet('birim_fiyat', f);
    }

    if (urunler !== undefined) {
      if (!Array.isArray(urunler)) {
        return res.status(400).json({ error: 'Ürün listesi geçersiz.' });
      }
      const temiz = urunler
        .map((u) => {
          const f = parseFloat(u && u.fiyat);
          return {
            ad: String((u && u.ad) || '').trim(),
            ikon: (u && u.ikon ? String(u.ikon).trim() : '') || '📦',
            fiyat: Number.isFinite(f) && f >= 0 && f <= 100000 ? f : BIRIM_FIYAT_VARSAYILAN
          };
        })
        .filter((u) => u.ad.length > 0 && u.ad.length <= 40);
      if (temiz.length === 0) {
        return res.status(400).json({ error: 'En az bir ürün olmalıdır.' });
      }
      if (temiz.length > 30) {
        return res.status(400).json({ error: 'En fazla 30 ürün tanımlanabilir.' });
      }
      ayarKaydet('urunler', JSON.stringify(temiz));
    }

    if (isletme_adi !== undefined) {
      ayarKaydet('isletme_adi', String(isletme_adi).trim().slice(0, 40) || 'Fırın');
    }
    if (sahip_telefon !== undefined) {
      const t = String(sahip_telefon).replace(/\D/g, '');
      if (t && t.length !== 10 && t.length !== 11 && t.length !== 12) {
        return res.status(400).json({ error: 'Sahip telefonu geçersiz (örn. 05xx xxx xx xx).' });
      }
      ayarKaydet('sahip_telefon', t);
    }
    if (kritik_uyari !== undefined) ayarKaydet('kritik_uyari', kritik_uyari ? '1' : '0');
    if (stok_aktif !== undefined) {
      ayarKaydet('stok_aktif', stok_aktif ? '1' : '0');
      islemKaydet(kullaniciAdi(req), 'stok-durum', stok_aktif ? 'Stok takibi açıldı' : 'Stok takibi kapatıldı');
    }
    if (oto_cevap !== undefined) ayarKaydet('oto_cevap', oto_cevap ? '1' : '0');
    if (hazirlik_dk !== undefined) {
      const h = parseInt(hazirlik_dk, 10);
      if (Number.isFinite(h) && h >= 1 && h <= 600) ayarKaydet('hazirlik_dk', String(h));
    }
    if (mesaj_sablonu !== undefined) ayarKaydet('mesaj_sablonu', String(mesaj_sablonu).slice(0, 1200));

    islemKaydet(kullaniciAdi(req), 'ayar-guncelle', 'Ayarlar güncellendi');
    res.json({
      success: true,
      birim_fiyat: birimFiyatGetir(),
      urunler: urunleriGetir(),
      isletme_adi: ayarGetir('isletme_adi', 'Fırın'),
      sahip_telefon: ayarGetir('sahip_telefon', ''),
      kritik_uyari: ayarGetir('kritik_uyari', '1') === '1',
      stok_aktif: stokAktif(),
      oto_cevap: ayarGetir('oto_cevap', '1') === '1',
      hazirlik_dk: parseInt(ayarGetir('hazirlik_dk', '15'), 10) || 15,
      mesaj_sablonu: ayarGetir('mesaj_sablonu', '')
    });
  } catch (err) {
    console.error('Ayar kaydetme hatası:', err);
    res.status(500).json({ error: 'Ayarlar kaydedilemedi.' });
  }
});

module.exports = router;
