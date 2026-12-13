// ─────────────────────────────────────────────────────────────────────
// src/services/backup.js — günlük otomatik yedekleme
// Her gün ilk açılışta emanet.db'nin bir kopyasını yedekler/ klasörüne
// alır ve 30 günden eski günlük yedekleri temizler. Manuel yedek uçları
// routes/admin.js içindedir.
// ─────────────────────────────────────────────────────────────────────
const fs = require('fs');
const path = require('path');
const { YEDEK_DIR } = require('../config');
const { getDb } = require('../db');
const { getLocalDateString } = require('../utils/date');

function gunlukYedekAl() {
  try {
    if (!fs.existsSync(YEDEK_DIR)) fs.mkdirSync(YEDEK_DIR, { recursive: true });
    const ad = `emanet-${getLocalDateString()}.db`;
    const hedef = path.join(YEDEK_DIR, ad);
    if (!fs.existsSync(hedef)) {
      fs.writeFileSync(hedef, Buffer.from(getDb().export()));
      console.log(`  🗄️  Günlük yedek alındı → yedekler/${ad}`);
    }
    // 30 günden eski yedekleri temizle
    const esik = Date.now() - 30 * 24 * 60 * 60 * 1000;
    fs.readdirSync(YEDEK_DIR)
      .filter((f) => f.startsWith('emanet-') && f.endsWith('.db'))
      .forEach((f) => {
        const m = f.match(/emanet-(\d{4}-\d{2}-\d{2})\.db/);
        if (!m) return;
        const zaman = new Date(m[1] + 'T00:00:00').getTime();
        if (!Number.isNaN(zaman) && zaman < esik) {
          try { fs.unlinkSync(path.join(YEDEK_DIR, f)); } catch (e) {}
        }
      });
  } catch (err) {
    console.error('  ⚠️  Yedekleme hatası:', err.message);
  }
}

module.exports = { gunlukYedekAl };
