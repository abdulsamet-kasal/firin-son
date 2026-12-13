// ─────────────────────────────────────────────────────────────────────
// src/routes/admin.js — yönetim uçları (hepsi admin korumalı)
// Yedek listeleme/alma/indirme/geri yükleme (SQLite imza doğrulamalı),
// WhatsApp mesaj geçmişi, işlem (denetim) logları ve kullanıcı/rol
// yönetimi (ilk kullanıcı zorunlu admin, son admin silinemez).
// ─────────────────────────────────────────────────────────────────────
const express = require('express');
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const router = express.Router();

const { getDb, setDb, saveDatabase, queryAll, queryOne, runSql } = require('../db');
const { YEDEK_DIR } = require('../config');
const { getLocalDateString } = require('../utils/date');
const { rolGerekli, sifreHash, kullaniciSayisi, kullaniciAdi } = require('../auth');
const { islemKaydet } = require('../services/logging');

// Yedek listesi
router.get('/yedekler', rolGerekli('admin'), (req, res) => {
  try {
    if (!fs.existsSync(YEDEK_DIR)) return res.json([]);
    const liste = fs.readdirSync(YEDEK_DIR)
      .filter((f) => f.endsWith('.db'))
      .map((f) => {
        const st = fs.statSync(path.join(YEDEK_DIR, f));
        return { dosya: f, boyut: st.size, zaman: st.mtime };
      })
      .sort((a, b) => new Date(b.zaman) - new Date(a.zaman));
    res.json(liste);
  } catch (err) {
    console.error('Yedek listesi hatası:', err);
    res.status(500).json({ error: 'Yedekler listelenemedi.' });
  }
});

// Manuel yedek al
router.post('/yedek/al', rolGerekli('admin'), (req, res) => {
  try {
    if (!fs.existsSync(YEDEK_DIR)) fs.mkdirSync(YEDEK_DIR, { recursive: true });
    const ad = `manuel-${getLocalDateString()}-${Date.now()}.db`;
    fs.writeFileSync(path.join(YEDEK_DIR, ad), Buffer.from(getDb().export()));
    islemKaydet(kullaniciAdi(req), 'yedek-al', ad);
    res.json({ success: true, dosya: ad, message: 'Yedek alındı.' });
  } catch (err) {
    console.error('Yedek alma hatası:', err);
    res.status(500).json({ error: 'Yedek alınamadı.' });
  }
});

// Yedek indir
router.get('/yedek/indir', rolGerekli('admin'), (req, res) => {
  try {
    const dosya = path.basename(String(req.query.dosya || ''));
    const tam = path.join(YEDEK_DIR, dosya);
    if (!dosya || !fs.existsSync(tam)) return res.status(404).json({ error: 'Yedek bulunamadı.' });
    res.download(tam, dosya);
  } catch (err) {
    console.error('Yedek indirme hatası:', err);
    res.status(500).json({ error: 'Yedek indirilemedi.' });
  }
});

// Yedek geri yükle (önce mevcut durum kurtarma yedeği olarak saklanır)
router.post('/yedek/yukle', rolGerekli('admin'), express.raw({ type: '*/*', limit: '100mb' }), async (req, res) => {
  try {
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length < 100) {
      return res.status(400).json({ error: 'Geçersiz yedek dosyası.' });
    }
    if (!buf.slice(0, 15).toString('latin1').startsWith('SQLite format 3')) {
      return res.status(400).json({ error: 'Bu dosya geçerli bir veritabanı yedeği değil.' });
    }
    if (!fs.existsSync(YEDEK_DIR)) fs.mkdirSync(YEDEK_DIR, { recursive: true });
    // Geri yükleme öncesi mevcut durumu kurtarma yedeği olarak sakla
    fs.writeFileSync(path.join(YEDEK_DIR, `geri-yukleme-oncesi-${Date.now()}.db`), Buffer.from(getDb().export()));
    try { getDb().close(); } catch (e) {}
    const SQL = await initSqlJs();
    setDb(new SQL.Database(buf));
    saveDatabase();
    islemKaydet(kullaniciAdi(req), 'yedek-yukle', `${buf.length} bayt`);
    res.json({ success: true, message: 'Yedek başarıyla geri yüklendi. Sayfayı yenileyin.' });
  } catch (err) {
    console.error('Yedek yükleme hatası:', err);
    res.status(500).json({ error: 'Yedek yüklenemedi: ' + err.message });
  }
});

// WhatsApp mesaj geçmişi
router.get('/mesajlar', rolGerekli('admin'), (req, res) => {
  try {
    const limit = Math.min(300, Math.max(1, parseInt(req.query.limit, 10) || 100));
    res.json(queryAll('SELECT * FROM mesaj_log ORDER BY id DESC LIMIT ?', [limit]));
  } catch (err) {
    console.error('Mesaj geçmişi hatası:', err);
    res.status(500).json({ error: 'Mesaj geçmişi yüklenemedi.' });
  }
});

// İşlem (denetim) logları
router.get('/loglar', rolGerekli('admin'), (req, res) => {
  try {
    const limit = Math.min(300, Math.max(1, parseInt(req.query.limit, 10) || 100));
    res.json(queryAll('SELECT * FROM islem_log ORDER BY id DESC LIMIT ?', [limit]));
  } catch (err) {
    console.error('İşlem logu hatası:', err);
    res.status(500).json({ error: 'İşlem kayıtları yüklenemedi.' });
  }
});

// Kullanıcıları listele (şifre hash'i döndürülmez)
router.get('/kullanicilar', rolGerekli('admin'), (req, res) => {
  try {
    res.json(queryAll('SELECT id, kullanici, rol, aktif, created_at FROM kullanicilar ORDER BY id'));
  } catch (err) {
    res.status(500).json({ error: 'Kullanıcılar yüklenemedi.' });
  }
});

// Kullanıcı ekle (ilk kullanıcı zorunlu admin)
router.post('/kullanicilar', rolGerekli('admin'), (req, res) => {
  try {
    const { kullanici, sifre, rol } = req.body || {};
    const k = String(kullanici || '').trim();
    if (k.length < 3 || k.length > 30) return res.status(400).json({ error: 'Kullanıcı adı 3-30 karakter olmalıdır.' });
    if (String(sifre || '').length < 4) return res.status(400).json({ error: 'Şifre en az 4 karakter olmalıdır.' });
    if (queryOne('SELECT id FROM kullanicilar WHERE kullanici = ?', [k])) {
      return res.status(400).json({ error: 'Bu kullanıcı adı zaten mevcut.' });
    }
    const rolT = kullaniciSayisi() === 0 ? 'admin' : (['admin', 'personel'].includes(rol) ? rol : 'personel');
    runSql('INSERT INTO kullanicilar (kullanici, sifre_hash, rol) VALUES (?, ?, ?)', [k, sifreHash(sifre), rolT]);
    islemKaydet(kullaniciAdi(req), 'kullanici-ekle', `${k} (${rolT})`);
    res.json({
      success: true,
      ilkKullanici: kullaniciSayisi() === 1,
      message: 'Kullanıcı eklendi.'
    });
  } catch (err) {
    console.error('Kullanıcı ekleme hatası:', err);
    res.status(500).json({ error: 'Kullanıcı eklenemedi.' });
  }
});

// Kullanıcı güncelle (şifre / rol / aktiflik)
router.put('/kullanicilar/:id', rolGerekli('admin'), (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const u = queryOne('SELECT * FROM kullanicilar WHERE id = ?', [id]);
    if (!u) return res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
    const { sifre, rol, aktif } = req.body || {};
    if (sifre !== undefined) {
      if (String(sifre).length < 4) return res.status(400).json({ error: 'Şifre en az 4 karakter olmalıdır.' });
      runSql('UPDATE kullanicilar SET sifre_hash = ? WHERE id = ?', [sifreHash(sifre), id]);
    }
    if (rol !== undefined && ['admin', 'personel'].includes(rol)) {
      runSql('UPDATE kullanicilar SET rol = ? WHERE id = ?', [rol, id]);
    }
    if (aktif !== undefined) runSql('UPDATE kullanicilar SET aktif = ? WHERE id = ?', [aktif ? 1 : 0, id]);
    islemKaydet(kullaniciAdi(req), 'kullanici-guncelle', u.kullanici);
    res.json({ success: true, message: 'Kullanıcı güncellendi.' });
  } catch (err) {
    console.error('Kullanıcı güncelleme hatası:', err);
    res.status(500).json({ error: 'Kullanıcı güncellenemedi.' });
  }
});

// Kullanıcı sil (son yönetici silinemez)
router.delete('/kullanicilar/:id', rolGerekli('admin'), (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const u = queryOne('SELECT * FROM kullanicilar WHERE id = ?', [id]);
    if (!u) return res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
    const adminSay = queryOne("SELECT COUNT(*) AS c FROM kullanicilar WHERE rol = 'admin' AND aktif = 1");
    if (u.rol === 'admin' && adminSay && adminSay.c <= 1) {
      return res.status(400).json({ error: 'Son yönetici silinemez.' });
    }
    runSql('DELETE FROM kullanicilar WHERE id = ?', [id]);
    islemKaydet(kullaniciAdi(req), 'kullanici-sil', u.kullanici);
    res.json({ success: true, message: 'Kullanıcı silindi.' });
  } catch (err) {
    console.error('Kullanıcı silme hatası:', err);
    res.status(500).json({ error: 'Kullanıcı silinemedi.' });
  }
});

module.exports = router;
