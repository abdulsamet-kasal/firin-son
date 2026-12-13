// ─────────────────────────────────────────────────────────────────────
// server.js — uygulama giriş noktası (bootstrap)
// Tüm iş mantığı src/ altındaki katmanlı modüllerdedir. Bu dosya yalnızca:
// veritabanını hazırlar, Express uygulamasını dinlemeye alır, tarayıcıyı
// açar (baslat.bat OPEN_BROWSER=1 verirse), WhatsApp'ı başlatır ve
// düzgün kapanışı (SIGINT/SIGTERM) yönetir.
// ─────────────────────────────────────────────────────────────────────
const { exec } = require('child_process');

const app = require('./src/app');
const { PORT, HOST, AUTH_ENABLED } = require('./src/config');
const { initDatabase } = require('./src/db/schema');
const { stopAutoSave, saveDatabase } = require('./src/db');
const { initWhatsApp, shutdownWa } = require('./src/whatsapp');

// ─── DÜZGÜN KAPANIŞ ──────────────────────────────────────────────────
async function gracefulShutdown() {
  console.log('\n  💾 Veritabanı kaydediliyor...');
  stopAutoSave();
  saveDatabase();
  await shutdownWa();
  console.log('  ✅ Her şey kaydedildi. Güle güle!');
  process.exit(0);
}

process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);

// ─── TARAYICIYI AÇ (baslat.bat OPEN_BROWSER=1 verir) ────────────────
function openBrowser(url) {
  try {
    if (process.platform === 'win32') {
      // 'start' bir cmd komutudur; boş başlık ("") şart.
      exec(`start "" "${url}"`, { shell: 'cmd.exe', windowsHide: true });
    } else if (process.platform === 'darwin') {
      exec(`open "${url}"`);
    } else {
      exec(`xdg-open "${url}"`);
    }
    console.log(`  🌐 Tarayıcı açılıyor: ${url}`);
  } catch (err) {
    console.error('  ⚠️  Tarayıcı açılamadı:', err.message);
  }
}

// ─── SUNUCUYU BAŞLAT ─────────────────────────────────────────────────
initDatabase().then(() => {
  const server = app.listen(PORT, HOST, () => {
    console.log('');
    console.log('  ╔══════════════════════════════════════════════════════════╗');
    console.log('  ║   🔥 Emanet Lahmacun/Pide Takip Sistemi Aktif!           ║');
    console.log(`  ║   📍 http://localhost:${PORT}`);
    console.log('  ║   💾 Veritabanı: emanet.db                               ║');
    console.log('  ╠══════════════════════════════════════════════════════════╣');
    if (process.env.WA_DISABLE === '1') {
      console.log('  ║   Otomatik WhatsApp kapalı.');
    } else {
    console.log('  ║   📱 WhatsApp bağlantısı başlatılıyor...                 ║');
    console.log('  ║   🌐 Tarayıcıda QR kodu görünecek, telefondan okutun.   ║');
    }
    console.log('  ╚══════════════════════════════════════════════════════════╝');
    console.log('');

    console.log(`  🔒 Sunucu adresi: ${HOST}:${PORT}`);
    if (AUTH_ENABLED) {
      console.log('  🔐 Şifre koruması: AKTİF');
    } else if (HOST !== '127.0.0.1' && HOST !== 'localhost') {
      console.log('  ⚠️  Şifre koruması kapalı ve sunucu ağa açık! Güvenlik için .env içine APP_PASSWORD ekleyin.');
    }

    // Tarayıcıyı aç (baslat.bat OPEN_BROWSER=1 ile başlatır)
    if (process.env.OPEN_BROWSER === '1') {
      openBrowser(`http://localhost:${PORT}`);
    }

    // WhatsApp'ı sunucu başladıktan sonra başlat
    initWhatsApp();
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error('');
      console.error(`  ❌ ${PORT} portu zaten kullanımda!`);
      console.error('     Başka bir kopya çalışıyor olabilir veya port başka bir program tarafından kullanılıyor.');
      console.error('     Çözüm: .env dosyasına PORT=3001 yazıp tekrar deneyin.');
      console.error('');
    } else {
      console.error('  ❌ Sunucu başlatılamadı:', err.message);
    }
    process.exit(1);
  });
}).catch(err => {
  console.error('Veritabanı başlatılamadı:', err);
  process.exit(1);
});
