// ─────────────────────────────────────────────────────────────────────
// src/whatsapp/index.js — whatsapp-web.js motoru
// Sistemdeki Chromium tabanlı tarayıcıyı (Chrome/Edge/Brave) algılar,
// harici Chromium indirmeden headless istemci başlatır. QR/ready/
// disconnected/auth_failure olaylarını yönetir, bağlantı kopunca artan
// gecikmeyle yeniden dener. Gelen mesajlara otomatik cevap verir, giden
// mesajları iletir (waMesajGonder) ve durum/yeniden-bağlan/çıkış için
// dışa fonksiyon verir. Oturum .wwebjs_auth/ içinde saklanır.
// ─────────────────────────────────────────────────────────────────────
const fs = require('fs');
const path = require('path');
const qrcode = require('qrcode');
const { Client, LocalAuth } = require('whatsapp-web.js');
const { WA_AUTH_DIR } = require('../config');
const { queryAll } = require('../db');
const { ayarGetir } = require('../services/settings');
const { mesajKaydet } = require('../services/logging');

let waClient = null;
let waStatus = 'initializing'; // initializing | qr | connected | disconnected | error | disabled
let waQrDataUrl = null;
let waInfo = null;
let waErrorMessage = null;
let waDetectedBrowser = null;

// Yeniden bağlanma durumu
let reconnectTimer = null;
let reconnectAttempts = 0;
const MAX_RECONNECT = 15;
let kapaniyor = false;

// Tarayıcı adayları (başarısız olan atlanır, sırayla denenir)
let waBrowserCandidates = [];
let waBrowserIndex = 0;

// Sistemde kurulu Chromium tabanlı tarayıcıları (Chrome / Edge / Brave) bul.
// Hepsi bir liste halinde döner; biri açılmazsa sıradaki denenir.
function getBrowserCandidates() {
  const list = [];
  const ekle = (p) => { if (p && fs.existsSync(p) && !list.includes(p)) list.push(p); };

  ekle(process.env.PUPPETEER_EXECUTABLE_PATH);
  ekle(process.env.CHROME_PATH);

  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || '';
    const programFiles = process.env['ProgramFiles'] || 'C:\\Program Files';
    const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';

    [
      // Google Chrome
      path.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      // Microsoft Edge (Windows 10/11 standart)
      path.join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(localAppData, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      // Brave Browser
      path.join(programFiles, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
      path.join(programFilesX86, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
      path.join(localAppData, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe')
    ].forEach(ekle);
  } else if (process.platform === 'linux') {
    [
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium'
    ].forEach(ekle);
  } else if (process.platform === 'darwin') {
    [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
    ].forEach(ekle);
  }

  // Hiçbiri bulunamazsa puppeteer'ın kendi Chromium'unu dene (null = varsayılan)
  if (list.length === 0) list.push(null);
  return list;
}

// Bağlantı koptuğunda artarak tekrar deneme planla
function scheduleReconnect() {
  if (kapaniyor || reconnectTimer) return;
  if (reconnectAttempts >= MAX_RECONNECT) {
    waStatus = 'error';
    waErrorMessage = 'WhatsApp bağlantısı kurulamadı. İnterneti kontrol edip "Tekrar Dene" butonuna basın.';
    console.error('  ❌ Yeniden bağlanma denemeleri tükendi. Manuel "Tekrar Dene" gerekiyor.');
    return;
  }
  const gecikme = Math.min(60000, 5000 * (reconnectAttempts + 1));
  reconnectAttempts++;
  console.log(`  🔄 WhatsApp ${Math.round(gecikme / 1000)} sn sonra yeniden denenecek (deneme ${reconnectAttempts}/${MAX_RECONNECT})...`);
  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    if (kapaniyor) return;
    await destroyWaClient();
    initWhatsApp();
  }, gecikme);
}

function clearReconnect() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

async function destroyWaClient() {
  if (waClient) {
    try { await waClient.destroy().catch(() => {}); } catch (e) {}
    waClient = null;
  }
}

// Belirli bir tarayıcı adayıyla WhatsApp istemcisini başlat
function startWaClient() {
  const browserPath = waBrowserCandidates[waBrowserIndex] || null;
  waDetectedBrowser = browserPath ? path.basename(browserPath) : 'Puppeteer Chromium';
  const toplam = waBrowserCandidates.length;

  console.log(`  📱 WhatsApp başlatılıyor... (tarayıcı ${waBrowserIndex + 1}/${toplam}: ${waDetectedBrowser})`);

  const puppeteerConfig = {
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--disable-gpu'
    ]
  };
  if (browserPath) puppeteerConfig.executablePath = browserPath;

  waClient = new Client({
    authStrategy: new LocalAuth({
      dataPath: WA_AUTH_DIR
    }),
    puppeteer: puppeteerConfig
  });

  // QR kodu oluşturulduğunda
  waClient.on('qr', async (qr) => {
    waStatus = 'qr';
    waErrorMessage = null;
    reconnectAttempts = 0;
    waBrowserIndex = 0;
    clearReconnect();
    try {
      waQrDataUrl = await qrcode.toDataURL(qr, {
        width: 280,
        margin: 2,
        color: { dark: '#1a1a1a', light: '#ffffff' }
      });
      console.log('  📱 QR kod oluşturuldu - tarayıcıdan okutun!');
    } catch (err) {
      console.error('  QR oluşturma hatası:', err);
    }
  });

  // Bağlantı hazır
  waClient.on('ready', () => {
    waStatus = 'connected';
    waQrDataUrl = null;
    waErrorMessage = null;
    reconnectAttempts = 0;
    waBrowserIndex = 0;
    clearReconnect();
    waInfo = waClient.info;
    const numara = waInfo?.wid?.user || 'Bilinmiyor';
    console.log(`  ✅ WhatsApp bağlandı! Numara: ${numara}`);
  });

  // Kimlik doğrulandı (QR tekrar gerekmez)
  waClient.on('authenticated', () => {
    console.log('  🔐 WhatsApp oturumu doğrulandı (kayıtlı oturum).');
  });

  // Gelen mesajlara otomatik cevap (durum sorgusu)
  waClient.on('message', async (msg) => {
    try {
      if (msg.fromMe || !msg.from || !msg.from.endsWith('@c.us')) return;
      const from = msg.from.split('@')[0];
      const govde = (msg.body || '').trim();
      mesajKaydet({ telefon: from, mesaj: govde, yon: 'gelen', durum: 'alindi' });
      if (ayarGetir('oto_cevap', '1') !== '1') return;
      const yerel = from.replace(/^90/, '');
      const bekleyen = queryAll(
        `SELECT musteri_adi, urun_turu FROM siparisler
         WHERE durum = 'Fırında' AND (telefon = ? OR telefon = ?)
         ORDER BY giris_zamani ASC`, [yerel, from]);
      let cevap;
      if (bekleyen.length > 0) {
        const satirlar = bekleyen.map((s) => `• ${s.musteri_adi}: ${s.urun_turu}`).join('\n');
        cevap = `Merhaba! 🔥 Şu an fırında bekleyen siparişiniz:\n${satirlar}\n\nHazır olunca buradan haber vereceğiz. İyi günler!`;
      } else {
        const borclu = queryAll(
          `SELECT urun_turu, adet FROM siparisler
           WHERE durum = 'Tamamlandı' AND odeme_durumu != 'Ödendi' AND telefon = ?
           ORDER BY cikis_zamani DESC LIMIT 5`, [yerel]);
        if (borclu.length > 0) {
          const satirlar = borclu.map((s) => `• ${s.adet} adet ${s.urun_turu}`).join('\n');
          cevap = `Merhaba! Ödenmemiş siparişiniz görünüyor:\n${satirlar}\nÖdeme için teşekkür ederiz. 🙏`;
        } else {
          cevap = 'Merhaba! 👋 Sipariş vermek için adınızı, telefon numaranızı ve ürün türünü yazabilirsiniz. Afiyet olsun! 🔥';
        }
      }
      await waMesajGonder(from, cevap);
      mesajKaydet({ telefon: from, mesaj: cevap, yon: 'giden', durum: 'gonderildi' });
    } catch (e) {
      console.error('  ⚠️  Otomatik cevap gönderilemedi:', e.message);
    }
  });

  // Kimlik doğrulama hatası
  waClient.on('auth_failure', (msg) => {
    waStatus = 'error';
    waErrorMessage = 'Kimlik doğrulama hatası: ' + msg;
    console.error('  ❌ WhatsApp kimlik doğrulama hatası:', msg);
    scheduleReconnect();
  });

  // Bağlantı kesildi
  waClient.on('disconnected', (reason) => {
    waStatus = 'disconnected';
    waInfo = null;
    waErrorMessage = 'Bağlantı kesildi: ' + reason;
    console.log('  ⚠️  WhatsApp bağlantısı kesildi:', reason);
    scheduleReconnect();
  });

  waClient.initialize().catch(async (err) => {
    console.error(`  ❌ WhatsApp başlatılamadı (${waDetectedBrowser}):`, err.message);
    await destroyWaClient();
    if (kapaniyor) return;

    // Bu tarayıcı çalışmadı → sıradaki adayı dene
    if (waBrowserIndex + 1 < waBrowserCandidates.length) {
      waBrowserIndex++;
      const sonraki = waBrowserCandidates[waBrowserIndex];
      console.log(`  ↪️  Farklı tarayıcı deneniyor: ${sonraki ? path.basename(sonraki) : 'Puppeteer Chromium'}`);
      setTimeout(() => { if (!kapaniyor) startWaClient(); }, 1500);
    } else {
      waStatus = 'error';
      waErrorMessage = 'WhatsApp başlatılamadı: ' + err.message;
      console.log('  💡 Chrome veya Microsoft Edge kurulu olduğundan emin olun.');
      console.log('     Sorun sürerse arayüzdeki "Bağlantıyı Kes" ile oturumu sıfırlayıp tekrar deneyin.');
      scheduleReconnect();
    }
  });
}

function initWhatsApp() {
  // Test/geliştirme için WhatsApp'ı kapatma anahtarı (normalde kullanılmaz)
  if (process.env.WA_DISABLE === '1') {
    waStatus = 'disabled';
    waErrorMessage = null;
    console.log('  📴 WhatsApp devre dışı (WA_DISABLE=1).');
    return;
  }
  waStatus = 'initializing';
  waErrorMessage = null;
  waQrDataUrl = null;
  waBrowserCandidates = getBrowserCandidates();
  waBrowserIndex = 0;
  console.log(`  🌐 Bulunan tarayıcı sayısı: ${waBrowserCandidates.length}`);
  startWaClient();
}

// Ortak WhatsApp gönderim yardımcısı (numara temizleme + gönderim)
async function waMesajGonder(telefon, mesaj) {
  if (waStatus !== 'connected' || !waClient) {
    throw new Error('WhatsApp bağlı değil!');
  }
  let cleanPhone = String(telefon).replace(/\D/g, '');
  if (cleanPhone.startsWith('0')) cleanPhone = cleanPhone.substring(1);
  if (!cleanPhone.startsWith('90')) cleanPhone = '90' + cleanPhone;
  // NOT: `waitUntilMsgSent` bilinçli olarak KULLANILMIYOR. Bu seçenek, mesaj
  // WhatsApp'a iletildikten sonra ayrıca sunucu "ack" onayını bekler; bazı
  // sürüm/ağ koşullarında bu bekleme, mesaj GERÇEKTEN gitmiş olsa bile
  // reddeder ve arayüzde yanlış "gönderilemedi" uyarısına yol açar.
  // sendMessage çözümlendiğinde (reject olmadığında) mesaj gönderilmiş sayılır.
  const sentMsg = await waClient.sendMessage(`${cleanPhone}@c.us`, mesaj);
  // Dönen mesaj nesnesi kimi zaman boş olabilir; bu bir hata değildir çünkü
  // gönderim bu noktaya gelmişse mesaj iletilmiştir.
  return { cleanPhone, msgId: sentMsg?.id?._serialized || sentMsg?.id?.id || 'OK' };
}

// Bağlantı hazır mı? (kritik stok uyarısı gibi arka plan gönderimleri için)
function isReady() {
  return waStatus === 'connected' && !!waClient;
}

// /api/whatsapp/status yanıt gövdesi
function statusPayload() {
  return {
    status: waStatus,
    qr: waQrDataUrl,
    error: waErrorMessage,
    browser: waDetectedBrowser,
    info: waStatus === 'connected' ? {
      number: waInfo?.wid?.user || null,
      name: waInfo?.pushname || null
    } : null
  };
}

// İstemciyi yok edip yeniden başlat (arayüzdeki "Tekrar Dene")
async function reconnect() {
  clearReconnect();
  reconnectAttempts = 0;
  await destroyWaClient();
  waStatus = 'initializing';
  waQrDataUrl = null;
  waInfo = null;
  waErrorMessage = null;
  setTimeout(() => {
    if (!kapaniyor) initWhatsApp();
  }, 1000);
}

// Oturumu kapat: logout + .wwebjs_auth silinir + yeni QR için yeniden başlat
async function logout() {
  clearReconnect();
  reconnectAttempts = 0;
  if (waClient) {
    if (waStatus === 'connected') {
      await waClient.logout().catch(() => {});
    }
    await destroyWaClient();
  }

  // .wwebjs_auth klasörünü temizleme
  if (fs.existsSync(WA_AUTH_DIR)) {
    try {
      fs.rmSync(WA_AUTH_DIR, { recursive: true, force: true });
    } catch (e) {
      console.error('Session path temizlenemedi:', e.message);
    }
  }

  waStatus = 'disconnected';
  waQrDataUrl = null;
  waInfo = null;
  waErrorMessage = null;

  // Temizlendikten sonra sıfırdan yeniden başlatıyoruz ki yeni QR kod oluşturabilsin
  setTimeout(() => {
    initWhatsApp();
  }, 1000);
}

// Sunucu kapanırken: yeniden bağlanmayı durdur ve istemciyi yok et
async function shutdownWa() {
  kapaniyor = true;
  clearReconnect();
  if (waClient) {
    console.log('  📱 WhatsApp kapatılıyor...');
    await waClient.destroy().catch(() => {});
    waClient = null;
  }
}

module.exports = {
  initWhatsApp,
  waMesajGonder,
  isReady,
  statusPayload,
  reconnect,
  logout,
  shutdownWa
};
