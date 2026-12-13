// ─────────────────────────────────────────────────────────────────────
// src/auth/routes.js — kimlik doğrulama HTTP uçları
// GET /api/auth-durum, POST /api/login, POST /api/auth-cikis.
// Bu router app.js içinde apiGuard'dan ÖNCE monte edilir; böylece bu üç
// uç giriş gerektirmeden erişilebilir kalır (orijinal davranış).
// ─────────────────────────────────────────────────────────────────────
const express = require('express');
const crypto = require('crypto');
const router = express.Router();

const { APP_PASSWORD, AUTH_ENABLED } = require('../config');
const { queryOne } = require('../db');
const { islemKaydet } = require('../services/logging');
const {
  AUTH_COOKIE, SESSION_TOKEN, oturumlar,
  authGerekliMi, kullaniciSayisi, sifreDogrula,
  isAuthorized, oturumRolu, parseCookies
} = require('./index');

// Şifre/kullanıcı korumasının durumu
router.get('/auth-durum', (req, res) => {
  res.json({
    authRequired: authGerekliMi(),
    authorized: isAuthorized(req),
    kullaniciGerekli: kullaniciSayisi() > 0,
    rol: oturumRolu(req)
  });
});

// Giriş
router.post('/login', (req, res) => {
  if (!authGerekliMi()) return res.json({ success: true, rol: 'admin' });
  const body = req.body || {};
  const sifre = body.sifre ? String(body.sifre) : '';
  const kullanici = body.kullanici ? String(body.kullanici).trim() : '';

  if (kullaniciSayisi() > 0) {
    const u = queryOne('SELECT * FROM kullanicilar WHERE kullanici = ? AND aktif = 1', [kullanici]);
    if (u && sifreDogrula(sifre, u.sifre_hash)) {
      const token = crypto.randomBytes(24).toString('hex');
      oturumlar.set(token, { kullanici: u.kullanici, rol: u.rol });
      res.setHeader('Set-Cookie', `${AUTH_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`);
      islemKaydet(u.kullanici, 'giris', 'Giriş yapıldı');
      return res.json({ success: true, rol: u.rol });
    }
    return res.status(401).json({ error: 'Kullanıcı adı veya şifre hatalı.' });
  }

  if (AUTH_ENABLED) {
    const a = Buffer.from(sifre);
    const b = Buffer.from(APP_PASSWORD);
    const esit = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (esit) {
      res.setHeader('Set-Cookie', `${AUTH_COOKIE}=${SESSION_TOKEN}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`);
      return res.json({ success: true, rol: 'admin' });
    }
    return res.status(401).json({ error: 'Şifre hatalı.' });
  }
  return res.json({ success: true, rol: 'admin' });
});

// Çıkış
router.post('/auth-cikis', (req, res) => {
  const token = parseCookies(req)[AUTH_COOKIE];
  if (token) oturumlar.delete(token);
  res.setHeader('Set-Cookie', `${AUTH_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  res.json({ success: true });
});

module.exports = router;
