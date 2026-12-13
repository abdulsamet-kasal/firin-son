// ─────────────────────────────────────────────────────────────────────
// src/services/logging.js — denetim izi ve mesaj günlüğü
// islemKaydet: kullanıcı işlemlerini islem_log'a yazar (giriş, sipariş
// tamamlama, ödeme, stok hareketi, yedek vb.). mesajKaydet: giden/gelen
// WhatsApp mesajlarını mesaj_log'a kaydeder.
// ─────────────────────────────────────────────────────────────────────
const { getDb } = require('../db');

// İşlem günlüğü (denetim izi)
function islemKaydet(kullanici, islem, detay) {
  try {
    getDb().run('INSERT INTO islem_log (kullanici, islem, detay) VALUES (?, ?, ?)',
      [kullanici || 'sistem', islem || '', detay ? String(detay).slice(0, 300) : '']);
  } catch (e) {}
}

// Mesaj gönderim kaydı (giden/gelen)
function mesajKaydet(veri) {
  try {
    getDb().run('INSERT INTO mesaj_log (telefon, musteri_adi, urun_turu, mesaj, durum, hata, yon) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [veri.telefon || '', veri.musteri_adi || '', veri.urun_turu || '',
       String(veri.mesaj || '').slice(0, 2000), veri.durum || 'gonderildi',
       veri.hata || '', veri.yon || 'giden']);
  } catch (e) {}
}

module.exports = { islemKaydet, mesajKaydet };
