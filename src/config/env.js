// ─────────────────────────────────────────────────────────────────────
// src/config/env.js — .env yükleyici (harici bağımlılık gerektirmez)
// require edildiği anda proje kökündeki .env dosyasını okur ve henüz
// tanımlı olmayan değişkenleri process.env'e yazar. dotenv yerine elle
// yazılmış minimal bir ayrıştırıcıdır.
// ─────────────────────────────────────────────────────────────────────
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

function loadEnvFile() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    const icerik = fs.readFileSync(envPath, 'utf8');
    icerik.split(/\r?\n/).forEach((satir) => {
      const t = satir.trim();
      if (!t || t.startsWith('#')) return;
      const idx = t.indexOf('=');
      if (idx === -1) return;
      const anahtar = t.slice(0, idx).trim();
      if (!anahtar) return;
      let deger = t.slice(idx + 1).trim();
      if ((deger.startsWith('"') && deger.endsWith('"')) || (deger.startsWith("'") && deger.endsWith("'"))) {
        deger = deger.slice(1, -1);
      }
      if (process.env[anahtar] === undefined) process.env[anahtar] = deger;
    });
  } catch (err) {
    console.error('  ⚠️  .env okunamadı:', err.message);
  }
}

// Yan etki: modül yüklendiği anda .env okunur (config bundan sonra gelir).
loadEnvFile();

module.exports = { loadEnvFile, ROOT };
