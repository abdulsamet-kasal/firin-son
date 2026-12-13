// ─────────────────────────────────────────────────────────────────────
// src/config/index.js — çalışma zamanı yapılandırması
// .env'i yükler (require yan etkisi) ardından PORT/HOST/kimlik ve dosya
// yollarını hesaplar. Diğer tüm modüller sabitleri buradan alır.
// ─────────────────────────────────────────────────────────────────────
require('./env'); // yan etki: .env process.env'e yüklenir
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '127.0.0.1'; // Güvenlik: varsayılan olarak sadece bu bilgisayar
const APP_PASSWORD = (process.env.APP_PASSWORD || '').trim();
const AUTH_ENABLED = APP_PASSWORD.length > 0;
// Test ve sunum verileri ayrı bir dizinde tutulabilir.
const dataDir = process.env.EMANET_DATA_DIR || ROOT;
const DB_PATH = path.join(dataDir, 'emanet.db');
const YEDEK_DIR = path.join(dataDir, 'yedekler');
const WA_AUTH_DIR = path.join(dataDir, '.wwebjs_auth');

module.exports = { ROOT, PORT, HOST, APP_PASSWORD, AUTH_ENABLED, DB_PATH, YEDEK_DIR, WA_AUTH_DIR };
