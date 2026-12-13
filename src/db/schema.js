// ─────────────────────────────────────────────────────────────────────
// src/db/schema.js — veritabanı başlatma, tablolar ve migration'lar
// initDatabase(): emanet.db varsa yükler, yoksa yeni oluşturur; tüm
// tabloları kurar, eski veritabanlarını PRAGMA table_info kontrolüyle
// günceller (migration), varsayılan ayarları yazar, ilk kurulumda örnek
// stok+reçete tohumlar, otomatik kaydı başlatır ve günün yedeğini alır.
// ─────────────────────────────────────────────────────────────────────
const fs = require('fs');
const initSqlJs = require('sql.js');
const { DB_PATH } = require('../config');
const {
  BIRIM_FIYAT_VARSAYILAN,
  VARSAYILAN_MALZEMELER,
  VARSAYILAN_RECETELER,
  VARSAYILAN_AYARLAR
} = require('../config/defaults');
const { getDb, setDb, queryAll, queryOne, runSql, saveDatabase, startAutoSave } = require('../db');
const { urunleriGetir } = require('../services/settings');
const { yuvarla } = require('../utils/format');
const { gunlukYedekAl } = require('../services/backup');

// İlk kurulumda örnek malzemeleri ve reçeteleri yükle (yalnızca stok boşken, bir kez)
function varsayilanStokVeReceteKur() {
  if (queryOne("SELECT 1 AS v FROM ayarlar WHERE anahtar = 'stok_kurulum_v1'")) return;
  const mevcut = queryOne('SELECT COUNT(*) AS c FROM stok');
  if (mevcut && mevcut.c > 0) return; // kullanıcının kendi verisi var, dokunmayalım

  const idHaritasi = {};
  VARSAYILAN_MALZEMELER.forEach((m) => {
    runSql('INSERT INTO stok (ad, birim, miktar, kritik) VALUES (?, ?, 0, ?)', [m.ad, m.birim, yuvarla(m.kritik)]);
    const row = queryOne('SELECT MAX(id) AS id FROM stok');
    if (row) idHaritasi[m.ad] = row.id;
  });

  // Yalnızca kullanıcının ürün listesinde bulunan ürünler için reçete ekle
  const urunler = urunleriGetir().map((u) => u.ad);
  let receteSayisi = 0;
  Object.keys(VARSAYILAN_RECETELER).forEach((urun) => {
    if (!urunler.includes(urun)) return;
    VARSAYILAN_RECETELER[urun].forEach((k) => {
      const stokId = idHaritasi[k.ad];
      if (stokId) {
        getDb().run('INSERT INTO recete (urun_turu, stok_id, miktar) VALUES (?, ?, ?)', [urun, stokId, yuvarla(k.miktar)]);
        receteSayisi++;
      }
    });
  });

  runSql("INSERT OR REPLACE INTO ayarlar (anahtar, deger) VALUES ('stok_kurulum_v1', '1')");
  console.log(`  📦 Varsayılan stok kuruldu: ${VARSAYILAN_MALZEMELER.length} malzeme, ${receteSayisi} reçete kalemi.`);
}

async function initDatabase() {
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    try {
      setDb(new SQL.Database(fs.readFileSync(DB_PATH)));
      console.log('  💾 Mevcut veritabanı yüklendi.');
    } catch (err) {
      console.error('  ⚠️  Veritabanı okunamadı, yeni oluşturuluyor...');
      setDb(new SQL.Database());
    }
  } else {
    setDb(new SQL.Database());
    console.log('  💾 Yeni veritabanı oluşturuldu.');
  }

  const db = getDb();

  db.run(`
    CREATE TABLE IF NOT EXISTS siparisler (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      musteri_adi TEXT NOT NULL,
      telefon TEXT NOT NULL,
      urun_turu TEXT NOT NULL,
      adet INTEGER DEFAULT 0,
      durum TEXT DEFAULT 'Fırında',
      odeme_durumu TEXT DEFAULT 'Bekliyor',
      giris_zamani DATETIME DEFAULT (datetime('now', 'localtime')),
      cikis_zamani DATETIME,
      created_date DATE DEFAULT (date('now', 'localtime'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS ayarlar (
      anahtar TEXT PRIMARY KEY,
      deger TEXT
    )
  `);

  // ── Stok takip tablosu (malzemeler)
  db.run(`
    CREATE TABLE IF NOT EXISTS stok (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ad TEXT NOT NULL,
      birim TEXT DEFAULT 'adet',
      miktar REAL DEFAULT 0,
      kritik REAL DEFAULT 0,
      created_at DATETIME DEFAULT (datetime('now', 'localtime'))
    )
  `);

  // ── Stok hareketleri (giriş/çıkış kayıtları)
  db.run(`
    CREATE TABLE IF NOT EXISTS stok_hareketleri (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stok_id INTEGER NOT NULL,
      tip TEXT NOT NULL,
      miktar REAL NOT NULL,
      aciklama TEXT,
      otomatik INTEGER DEFAULT 0,
      zaman DATETIME DEFAULT (datetime('now', 'localtime'))
    )
  `);

  // ── Reçete (ürün başına malzeme miktarı)
  db.run(`
    CREATE TABLE IF NOT EXISTS recete (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      urun_turu TEXT NOT NULL,
      stok_id INTEGER NOT NULL,
      miktar REAL NOT NULL
    )
  `);

  // ── Giderler (kasa)
  db.run(`
    CREATE TABLE IF NOT EXISTS giderler (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      aciklama TEXT NOT NULL,
      miktar REAL NOT NULL,
      kategori TEXT DEFAULT 'Diğer',
      tarih DATE DEFAULT (date('now', 'localtime')),
      created_at DATETIME DEFAULT (datetime('now', 'localtime'))
    )
  `);

  // ── POS / kart tahsilatı takibi
  // pos_z: gün sonunda POS ekranından okunan Z raporu toplamı (mutabakat girişi)
  db.run(`
    CREATE TABLE IF NOT EXISTS pos_z (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tarih DATE DEFAULT (date('now', 'localtime')),
      tutar REAL NOT NULL,
      aciklama TEXT,
      created_at DATETIME DEFAULT (datetime('now', 'localtime'))
    )
  `);
  // pos_satis: siparişle alakasız POS'tan yapılan satışlar (pide üstü, ayran vb.) — kasaya gelir yazılır
  db.run(`
    CREATE TABLE IF NOT EXISTS pos_satis (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tarih DATE DEFAULT (date('now', 'localtime')),
      tutar REAL NOT NULL,
      aciklama TEXT,
      created_at DATETIME DEFAULT (datetime('now', 'localtime'))
    )
  `);

  // Eski veritabanları için migration: odeme_durumu kolonu
  const kolonlar = queryAll('PRAGMA table_info(siparisler)');
  if (!kolonlar.some((k) => k.name === 'odeme_durumu')) {
    db.run(`ALTER TABLE siparisler ADD COLUMN odeme_durumu TEXT DEFAULT 'Bekliyor'`);
    console.log('  🔧 Veritabanı güncellendi: odeme_durumu kolonu eklendi.');
  }
  // Migration: ürün bazlı fiyat için birim_fiyat kolonu (tamamlanınca doldurulur)
  if (!kolonlar.some((k) => k.name === 'birim_fiyat')) {
    db.run(`ALTER TABLE siparisler ADD COLUMN birim_fiyat REAL`);
    db.run(`UPDATE siparisler SET birim_fiyat = ? WHERE birim_fiyat IS NULL`, [BIRIM_FIYAT_VARSAYILAN]);
    console.log('  🔧 Veritabanı güncellendi: birim_fiyat kolonu eklendi (eski kayıtlar 15 TL).');
  }

  // ── Migration (v1.5): ek kolonlar
  const stokKolonlar = queryAll('PRAGMA table_info(stok)');
  if (!stokKolonlar.some((k) => k.name === 'birim_maliyet')) {
    db.run(`ALTER TABLE stok ADD COLUMN birim_maliyet REAL DEFAULT 0`);
    console.log('  🔧 stok.birim_maliyet kolonu eklendi.');
  }
  if (!stokKolonlar.some((k) => k.name === 'tedarikci')) {
    db.run(`ALTER TABLE stok ADD COLUMN tedarikci TEXT DEFAULT ''`);
  }
  if (!kolonlar.some((k) => k.name === 'grup_no')) {
    db.run(`ALTER TABLE siparisler ADD COLUMN grup_no TEXT`);
  }
  if (!kolonlar.some((k) => k.name === 'notlar')) {
    db.run(`ALTER TABLE siparisler ADD COLUMN notlar TEXT`);
  }
  // ── Migration (v1.6.2): ödeme tipi (Nakit / Kart)
  if (!kolonlar.some((k) => k.name === 'odeme_tipi')) {
    db.run(`ALTER TABLE siparisler ADD COLUMN odeme_tipi TEXT DEFAULT ''`);
    console.log('  🔧 Veritabanı güncellendi: odeme_tipi kolonu eklendi.');
  }

  // ── v1.5 tabloları
  db.run(`
    CREATE TABLE IF NOT EXISTS mesaj_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      telefon TEXT, musteri_adi TEXT, urun_turu TEXT, mesaj TEXT,
      durum TEXT DEFAULT 'gonderildi', hata TEXT,
      yon TEXT DEFAULT 'giden',
      zaman DATETIME DEFAULT (datetime('now', 'localtime'))
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS islem_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kullanici TEXT, islem TEXT, detay TEXT,
      zaman DATETIME DEFAULT (datetime('now', 'localtime'))
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS kullanicilar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kullanici TEXT NOT NULL UNIQUE,
      sifre_hash TEXT NOT NULL,
      rol TEXT DEFAULT 'personel',
      aktif INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT (datetime('now', 'localtime'))
    )
  `);

  // Varsayılan ayarlar
  Object.keys(VARSAYILAN_AYARLAR).forEach((k) => {
    if (!queryOne('SELECT 1 AS v FROM ayarlar WHERE anahtar = ?', [k])) {
      runSql('INSERT INTO ayarlar (anahtar, deger) VALUES (?, ?)', [k, VARSAYILAN_AYARLAR[k]]);
    }
  });

  // İlk kurulum: örnek malzemeler + reçeteler (yalnızca stok boşsa)
  varsayilanStokVeReceteKur();

  saveDatabase();
  startAutoSave(10000);
  gunlukYedekAl();
}

module.exports = { initDatabase, varsayilanStokVeReceteKur };
