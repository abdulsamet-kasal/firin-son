// ─────────────────────────────────────────────────────────────────────
// src/auth/index.js — kimlik doğrulama çekirdeği
// Çerez/oturum yönetimi, scrypt tabanlı şifre hash'leme ve doğrulama,
// rol çözümleme ve yetki orta fonksiyonları. İki mod vardır:
//  (1) kullanıcı tablosu doluysa kullanıcı adı+şifre (rol: admin/personel)
//  (2) yalnızca APP_PASSWORD tanımlıysa tek şifreli giriş (rol: admin)
// Hiçbiri yoksa sistem şifresiz çalışır (herkes admin).
// ─────────────────────────────────────────────────────────────────────
const crypto = require('crypto');
const { APP_PASSWORD, AUTH_ENABLED } = require('../config');
const { queryOne } = require('../db');

const AUTH_COOKIE = 'emanet_auth';
const SESSION_TOKEN = AUTH_ENABLED ? crypto.randomBytes(24).toString('hex') : null;
const oturumlar = new Map(); // token -> { kullanici, rol }

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  header.split(';').forEach((parca) => {
    const idx = parca.indexOf('=');
    if (idx === -1) return;
    const k = parca.slice(0, idx).trim();
    if (!k) return;
    out[k] = decodeURIComponent(parca.slice(idx + 1).trim());
  });
  return out;
}

// ── Kullanıcı / rol yardımcıları ────────────────────────────────────
function kullaniciSayisi() {
  try {
    const r = queryOne('SELECT COUNT(*) AS c FROM kullanicilar WHERE aktif = 1');
    return r ? r.c : 0;
  } catch (e) { return 0; }
}

function authGerekliMi() {
  return AUTH_ENABLED || kullaniciSayisi() > 0;
}

function sifreHash(sifre) {
  const salt = crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(String(sifre), salt, 64).toString('hex');
  return `${salt}:${h}`;
}

function sifreDogrula(sifre, kayit) {
  try {
    const [salt, h] = String(kayit).split(':');
    if (!salt || !h) return false;
    const test = crypto.scryptSync(String(sifre), salt, 64);
    const gercek = Buffer.from(h, 'hex');
    return test.length === gercek.length && crypto.timingSafeEqual(test, gercek);
  } catch (e) { return false; }
}

function oturumRolu(req) {
  if (!authGerekliMi()) return 'admin';
  if (kullaniciSayisi() > 0) {
    const o = oturumlar.get(parseCookies(req)[AUTH_COOKIE]);
    return o ? o.rol : null;
  }
  return parseCookies(req)[AUTH_COOKIE] === SESSION_TOKEN ? 'admin' : null;
}

function isAuthorized(req) {
  if (!authGerekliMi()) return true;
  if (kullaniciSayisi() > 0) return oturumlar.has(parseCookies(req)[AUTH_COOKIE]);
  return parseCookies(req)[AUTH_COOKIE] === SESSION_TOKEN;
}

function kullaniciAdi(req) {
  if (kullaniciSayisi() > 0) {
    const o = oturumlar.get(parseCookies(req)[AUTH_COOKIE]);
    return o ? o.kullanici : 'bilinmeyen';
  }
  return 'yonetici';
}

// Yalnızca yöneticinin erişebileceği uçlar için
function rolGerekli(rol) {
  return (req, res, next) => {
    const r = oturumRolu(req);
    if (!r) return res.status(401).json({ error: 'Yetkisiz. Giriş yapmalısınız.' });
    if (rol === 'admin' && r !== 'admin') {
      return res.status(403).json({ error: 'Bu işlem için yönetici yetkisi gerekir.' });
    }
    next();
  };
}

// Kimlik uçları (login/auth-durum) HARİÇ tüm /api isteklerini koruyan guard.
// app.js içinde auth router'ından SONRA monte edilir.
function apiGuard(req, res, next) {
  if (isAuthorized(req)) return next();
  return res.status(401).json({ error: 'Yetkisiz. Giriş yapmalısınız.' });
}

module.exports = {
  AUTH_COOKIE, SESSION_TOKEN, oturumlar,
  parseCookies, kullaniciSayisi, authGerekliMi,
  sifreHash, sifreDogrula, oturumRolu, isAuthorized, kullaniciAdi,
  rolGerekli, apiGuard
};
