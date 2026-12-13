// ─────────────────────────────────────────────────────────────────────
// src/whatsapp/routes.js — WhatsApp HTTP uçları
// GET /api/whatsapp/status  → bağlantı durumu + QR (DataURL) + bilgi
// POST /api/whatsapp/send   → mesaj gönder (mesaj_log'a yazar)
// POST /api/whatsapp/reconnect → istemciyi yeniden başlat
// POST /api/whatsapp/logout → oturumu kapat, .wwebjs_auth'u sil
// Bu router apiGuard'dan sonra monte edilir (giriş gerektirir).
// ─────────────────────────────────────────────────────────────────────
const express = require('express');
const router = express.Router();

const { queryOne } = require('../db');
const { mesajKaydet } = require('../services/logging');
const whatsapp = require('./index');

// WhatsApp durumu
router.get('/whatsapp/status', (req, res) => {
  res.json(whatsapp.statusPayload());
});

// WhatsApp mesaj gönder
router.post('/whatsapp/send', async (req, res) => {
  try {
    const { telefon, mesaj, siparis_id } = req.body || {};

    if (!telefon || !mesaj) {
      return res.status(400).json({ error: 'Telefon ve mesaj zorunludur.' });
    }

    if (!whatsapp.isReady()) {
      return res.status(400).json({
        error: 'WhatsApp bağlı değil!',
        status: whatsapp.statusPayload().status
      });
    }

    console.log('  📤 Mesaj gönderiliyor...');
    const r = await whatsapp.waMesajGonder(telefon, mesaj);
    const sp = siparis_id
      ? queryOne('SELECT musteri_adi, urun_turu FROM siparisler WHERE id = ?', [parseInt(siparis_id, 10)])
      : null;
    mesajKaydet({
      telefon: r.cleanPhone, musteri_adi: sp ? sp.musteri_adi : '', urun_turu: sp ? sp.urun_turu : '',
      mesaj, durum: 'gonderildi', yon: 'giden'
    });
    console.log(`  ✅ Mesaj başarıyla iletildi → +${r.cleanPhone}`);
    res.json({ success: true, message: 'Mesaj başarıyla gönderildi!', messageId: r.msgId });
  } catch (err) {
    console.error('  ❌ Mesaj gönderme hatası:', err.message);
    const b = req.body || {};
    mesajKaydet({
      telefon: String(b.telefon || '').replace(/\D/g, ''), mesaj: b.mesaj,
      durum: 'hata', hata: err.message, yon: 'giden'
    });
    res.status(500).json({ error: 'Mesaj gönderilemedi: ' + err.message });
  }
});

// WhatsApp yeniden bağlan
router.post('/whatsapp/reconnect', async (req, res) => {
  try {
    await whatsapp.reconnect();
    res.json({ success: true, message: 'WhatsApp yeniden başlatılıyor...' });
  } catch (err) {
    res.status(500).json({ error: 'Yeniden bağlanma hatası: ' + err.message });
  }
});

// WhatsApp bağlantısını kes (Logout)
router.post('/whatsapp/logout', async (req, res) => {
  try {
    await whatsapp.logout();
    res.json({ success: true, message: 'WhatsApp bağlantısı kesildi ve oturum temizlendi.' });
  } catch (err) {
    res.status(500).json({ error: 'Bağlantı kesme hatası: ' + err.message });
  }
});

module.exports = router;
