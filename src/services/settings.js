// ─────────────────────────────────────────────────────────────────────
// src/services/settings.js — ayarlar ve ürün/fiyat servisi
// anahtar/değer ayar okuma-yazma, genel birim fiyat, ürün listesi
// (JSON) ve ürün bazlı güncel fiyat. Stok takibi açık mı sorusu da
// burada (ayarlar.stok_aktif).
// ─────────────────────────────────────────────────────────────────────
const { queryOne, runSql } = require('../db');
const { BIRIM_FIYAT_VARSAYILAN, VARSAYILAN_URUNLER } = require('../config/defaults');

function ayarGetir(anahtar, varsayilan) {
  const row = queryOne('SELECT deger FROM ayarlar WHERE anahtar = ?', [anahtar]);
  return row && row.deger !== null && row.deger !== undefined ? row.deger : varsayilan;
}

function ayarKaydet(anahtar, deger) {
  runSql(
    `INSERT INTO ayarlar (anahtar, deger) VALUES (?, ?)
     ON CONFLICT(anahtar) DO UPDATE SET deger = excluded.deger`,
    [anahtar, String(deger)]
  );
}

function birimFiyatGetir() {
  const v = parseFloat(ayarGetir('birim_fiyat', String(BIRIM_FIYAT_VARSAYILAN)));
  return Number.isFinite(v) && v >= 0 ? v : BIRIM_FIYAT_VARSAYILAN;
}

function urunleriGetir() {
  try {
    const parsed = JSON.parse(ayarGetir('urunler', JSON.stringify(VARSAYILAN_URUNLER)));
    if (Array.isArray(parsed) && parsed.length > 0) {
      const temiz = parsed
        .filter((u) => u && typeof u.ad === 'string' && u.ad.trim())
        .map((u) => {
          const f = parseFloat(u.fiyat);
          return {
            ad: u.ad.trim(),
            ikon: (u.ikon ? String(u.ikon) : '📦'),
            fiyat: Number.isFinite(f) && f >= 0 ? f : BIRIM_FIYAT_VARSAYILAN
          };
        });
      if (temiz.length > 0) return temiz;
    }
  } catch (e) {}
  return VARSAYILAN_URUNLER;
}

// Bir ürünün güncel birim fiyatını döner (yoksa genel birim fiyat/varsayılan)
function urunFiyatGetir(ad) {
  const u = urunleriGetir().find((x) => x.ad === ad);
  if (u) return u.fiyat;
  return birimFiyatGetir();
}

// Stok takibi açık mı? (ayarlardan kapatılabilir; varsayılan: açık)
function stokAktif() {
  return ayarGetir('stok_aktif', '1') === '1';
}

module.exports = { ayarGetir, ayarKaydet, birimFiyatGetir, urunleriGetir, urunFiyatGetir, stokAktif };
