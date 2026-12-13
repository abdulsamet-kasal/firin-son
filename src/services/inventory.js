// ─────────────────────────────────────────────────────────────────────
// src/services/inventory.js — stok/reçete iş mantığı
// receteDus: sipariş tamamlanınca reçetedeki malzemeleri stoktan düşer
// ve otomatik çıkış hareketi yazar. urunMaliyet: ürün başına iç maliyet.
// kritikStokUyar: kritik seviyeye inen malzemeler için işletme sahibine
// (saatte en fazla bir kez) WhatsApp uyarısı gönderir.
// ─────────────────────────────────────────────────────────────────────
const { getDb, queryAll, queryOne, saveDatabase } = require('../db');
const { ayarGetir, ayarKaydet } = require('./settings');
const { mesajKaydet } = require('./logging');
const { yuvarla } = require('../utils/format');
const whatsapp = require('../whatsapp');

// Sipariş tamamlanınca ilgili reçetedeki malzemeleri stoktan otomatik düş
function receteDus(siparisId, urunTuru, adet) {
  try {
    const kalemler = queryAll(`
      SELECT r.stok_id, r.miktar, s.ad AS stok_ad
      FROM recete r JOIN stok s ON s.id = r.stok_id
      WHERE r.urun_turu = ?`, [urunTuru]);
    let dokunulan = false;
    kalemler.forEach((k) => {
      const dusulen = yuvarla((k.miktar || 0) * adet);
      if (dusulen <= 0) return;
      const stokRow = queryOne('SELECT miktar FROM stok WHERE id = ?', [k.stok_id]);
      if (!stokRow) return;
      const yeni = yuvarla((stokRow.miktar || 0) - dusulen);
      getDb().run('UPDATE stok SET miktar = ? WHERE id = ?', [yeni, k.stok_id]);
      getDb().run('INSERT INTO stok_hareketleri (stok_id, tip, miktar, aciklama, otomatik) VALUES (?, ?, ?, ?, 1)',
        [k.stok_id, 'cikis', dusulen, `Sipariş #${siparisId} (${adet} ${urunTuru})`]);
      dokunulan = true;
    });
    if (dokunulan) saveDatabase();
  } catch (e) {
    console.error('Reçete düşüm hatası:', e.message);
  }
}

// Ürün başına malzeme (iç maliyet) tutarı — reçeteden hesaplanır
function urunMaliyet(urunTuru) {
  try {
    const kalemler = queryAll(`
      SELECT r.miktar, s.birim_maliyet
      FROM recete r JOIN stok s ON s.id = r.stok_id
      WHERE r.urun_turu = ?`, [urunTuru]);
    return yuvarla(kalemler.reduce((t, k) => t + (k.miktar || 0) * (k.birim_maliyet || 0), 0));
  } catch (e) {
    return 0;
  }
}

// Kritik seviyeye inen malzemeler için işletme sahibine WhatsApp uyarısı
async function kritikStokUyar() {
  try {
    if (ayarGetir('kritik_uyari', '1') !== '1') return;
    const sahip = String(ayarGetir('sahip_telefon', '')).replace(/\D/g, '');
    if (sahip.length < 10) return;
    if (!whatsapp.isReady()) return;
    const dusukler = queryAll('SELECT ad, miktar, birim, kritik FROM stok WHERE miktar <= kritik');
    if (dusukler.length === 0) return;
    const son = parseInt(ayarGetir('son_kritik_uyari', '0'), 10) || 0;
    if (Date.now() - son < 60 * 60 * 1000) return; // saatte en fazla bir uyarı
    const satirlar = dusukler.map((s) => `• ${s.ad}: ${s.miktar} ${s.birim} (kritik: ${s.kritik})`).join('\n');
    const mesaj = `⚠️ Stok uyarısı (${ayarGetir('isletme_adi', 'Fırın')}):\nŞu malzemeler kritik seviyede:\n${satirlar}\n\nLütfen sipariş verin. 🙏`;
    await whatsapp.waMesajGonder(sahip, mesaj);
    ayarKaydet('son_kritik_uyari', String(Date.now()));
    mesajKaydet({ telefon: sahip, mesaj, yon: 'giden', durum: 'gonderildi' });
    console.log('  ⚠️  Kritik stok uyarısı gönderildi.');
  } catch (e) {
    console.error('  ⚠️  Kritik stok uyarısı gönderilemedi:', e.message);
  }
}

module.exports = { receteDus, urunMaliyet, kritikStokUyar };
