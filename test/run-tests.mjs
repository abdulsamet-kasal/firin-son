// ─────────────────────────────────────────────────────────────────────
// test/run-tests.mjs — Emanet Takip Sistemi uçtan uca API test paketi
// Veriler geçici dizinde tutulur.
// ÇALIŞTIRMA:  node test/run-tests.mjs
// SİLME:       tüm `test/` klasörünü silmek yeterli (projeye bağımlılığı yok).
// ─────────────────────────────────────────────────────────────────────
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = 3999;
const HOST = '127.0.0.1';
const BASE = `http://${HOST}:${PORT}`;
const SERVER_LOG = path.join(__dirname, '_server.log');

let pass = 0, fail = 0;
const failures = [];

function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log(`  \x1b[32m✓\x1b[0m ${name}`); }
  else { fail++; failures.push(name + (extra ? ` — ${extra}` : '')); console.log(`  \x1b[31m✗ ${name}\x1b[0m ${extra}`); }
}
function eq(name, actual, expected) {
  ok(name, actual === expected, `beklenen ${JSON.stringify(expected)}, gelen ${JSON.stringify(actual)}`);
}
function section(t) { console.log(`\n\x1b[36m▸ ${t}\x1b[0m`); }

function getCookie(res) {
  const arr = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  for (const c of arr) if (c.startsWith('emanet_auth=')) return c.split(';')[0];
  return null;
}

async function req(method, p, { body, cookie, raw } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers['Cookie'] = cookie;
  const res = await fetch(BASE + p, {
    method, headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const ct = res.headers.get('content-type') || '';
  let data = null;
  if (!raw) {
    try { data = ct.includes('json') ? await res.json() : await res.text(); } catch { data = null; }
  } else { data = await res.text(); }
  return { status: res.status, data, ct, cookie: getCookie(res) };
}

// ── Sunucu yaşam döngüsü ─────────────────────────────────────────────
async function waitForHealth(timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try { const r = await fetch(BASE + '/api/health'); if (r.ok) return true; } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

import os from 'node:os';
import net from 'node:net';
// Port doluysa başka sunucuya test isteği göndermeden dur.
const probe = net.createServer();
await new Promise((resolve, reject) => probe.once('error', reject).listen(PORT, HOST, () => probe.close(resolve)));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'firin-test-'));
const logFd = fs.openSync(SERVER_LOG, 'w');
const child = spawn(process.execPath, ['server.js'], {
  cwd: ROOT,
  env: { ...process.env, EMANET_DATA_DIR: temp, PORT: String(PORT), HOST, WA_DISABLE: '1', APP_PASSWORD: '', OPEN_BROWSER: '' },
  stdio: ['ignore', logFd, logFd]
});
child.on('exit', (code) => { if (code !== 0 && code !== null) console.error(`  [sunucu beklenmedik çıkış: ${code}]`); });

let exitCode = 0;
try {
  const up = await waitForHealth();
  if (!up) {
    console.error('\x1b[31mSunucu başlamadı. test/_server.log:\x1b[0m');
    try { console.error(fs.readFileSync(SERVER_LOG, 'utf8')); } catch {}
    process.exitCode = 1;
    throw new Error('server-not-ready');
  }

  // ─── A) Şifresiz mod: temel & kimlik ─────────────────────────────
  section('A) Temel & kimlik (şifresiz mod)');
  {
    const h = await req('GET', '/api/health');
    eq('GET /api/health 200', h.status, 200);
    ok('health {ok:true}', h.data && h.data.ok === true);
  }
  {
    const s = await req('GET', '/');
    eq('GET / (index.html) 200', s.status, 200);
    ok('index html içerik', typeof s.data === 'string' && /<html/i.test(s.data));
  }
  {
    const html = (await req('GET', '/index.html')).data;
    ok('Şablonlar birleşti', !html.includes('<!-- ekran:') && html.includes('id="siparis-form"'));
    eq('Stil dosyası', (await req('GET','/stil.css')).status, 200);
    eq('PDF motoru', (await req('GET','/pdf/pdfmake.min.js')).status, 200);
    eq('PDF fontları', (await req('GET','/pdf/vfs_fonts.js')).status, 200);
    const j = await req('GET', '/js/01-durum.js');
    eq('GET /js/01-durum.js 200', j.status, 200);
    const j2 = await req('GET', '/js/17-baslangic.js');
    eq('GET /js/17-baslangic.js 200', j2.status, 200);
    const sw = await req('GET', '/sw.js');
    eq('GET /sw.js 200', sw.status, 200);
  }
  {
    const a = await req('GET', '/api/auth-durum');
    eq('auth-durum 200', a.status, 200);
    ok('authRequired:false (şifresiz)', a.data.authRequired === false);
    ok('authorized:true', a.data.authorized === true);
    ok('kullaniciGerekli:false', a.data.kullaniciGerekli === false);
    eq('rol:admin', a.data.rol, 'admin');
  }
  {
    const l = await req('POST', '/api/login', { body: {} });
    eq('login (şifresiz) 200', l.status, 200);
    ok('login success + rol admin', l.data.success === true && l.data.rol === 'admin');
  }
  {
    const ay = await req('GET', '/api/ayarlar');
    eq('GET /api/ayarlar 200', ay.status, 200);
    ok('ayarlar urunler dizi', Array.isArray(ay.data.urunler) && ay.data.urunler.length > 0);
    ok('ayarlar birim_fiyat sayı', typeof ay.data.birim_fiyat === 'number');
  }

  // ─── B) Sipariş akışı & doğrulama ────────────────────────────────
  section('B) Sipariş akışı');
  let siparisId = null;
  {
    eq('siparis eksik alan → 400', (await req('POST', '/api/siparis', { body: { musteri_adi: 'X' } })).status, 400);
    eq('siparis kısa ad → 400', (await req('POST', '/api/siparis', { body: { musteri_adi: 'A', telefon: '5551234567', urun_turu: 'Lahmacun' } })).status, 400);
    eq('siparis kötü telefon → 400', (await req('POST', '/api/siparis', { body: { musteri_adi: 'Test', telefon: '123', urun_turu: 'Lahmacun' } })).status, 400);
    eq('siparis geçersiz ürün → 400', (await req('POST', '/api/siparis', { body: { musteri_adi: 'Test', telefon: '5551234567', urun_turu: 'OlmayanUrun' } })).status, 400);
    const cr = await req('POST', '/api/siparis', { body: { musteri_adi: 'Test Müşteri', telefon: '5551234567', urun_turu: 'Lahmacun' } });
    eq('siparis geçerli → 200', cr.status, 200);
    ok('siparis success + id', cr.data.success === true && cr.data.id > 0, JSON.stringify(cr.data));
    siparisId = cr.data.id;
  }
  {
    const ak = await req('GET', '/api/siparisler/aktif');
    eq('aktif liste 200', ak.status, 200);
    ok('aktif listede yeni sipariş var', Array.isArray(ak.data) && ak.data.some((s) => s.id === siparisId));
  }
  {
    eq('tamamla adet=0 → 400', (await req('PUT', `/api/siparis/${siparisId}/tamamla`, { body: { adet: 0 } })).status, 400);
    eq('tamamla adet=1000 → 400', (await req('PUT', `/api/siparis/${siparisId}/tamamla`, { body: { adet: 1000 } })).status, 400);
    const t = await req('PUT', `/api/siparis/${siparisId}/tamamla`, { body: { adet: 3 } });
    eq('tamamla geçerli → 200', t.status, 200);
    eq('tamamla tutar = 3×15 = 45', t.data.tutar, 45);
    eq('tamamla birim_fiyat 15', t.data.siparis.birim_fiyat, 15);
    eq('durum Tamamlandı', t.data.siparis.durum, 'Tamamlandı');
    eq('2. kez tamamla → 400', (await req('PUT', `/api/siparis/${siparisId}/tamamla`, { body: { adet: 2 } })).status, 400);
  }
  {
    eq('ödeme Ödendi tipsiz → 400', (await req('PUT', `/api/siparis/${siparisId}/odeme`, { body: { odeme_durumu: 'Ödendi' } })).status, 400);
    eq('ödeme geçersiz durum → 400', (await req('PUT', `/api/siparis/${siparisId}/odeme`, { body: { odeme_durumu: 'Saçma' } })).status, 400);
    const o1 = await req('PUT', `/api/siparis/${siparisId}/odeme`, { body: { odeme_durumu: 'Ödendi', odeme_tipi: 'Nakit' } });
    eq('ödeme Ödendi+Nakit → 200', o1.status, 200);
    eq('odeme_tipi Nakit', o1.data.siparis.odeme_tipi, 'Nakit');
    const o2 = await req('PUT', `/api/siparis/${siparisId}/odeme`, { body: { odeme_durumu: 'Bekliyor' } });
    eq('ödeme Bekliyor → 200', o2.status, 200);
    eq('Bekliyor iken tip temiz', o2.data.siparis.odeme_tipi, '');
    // tekrar Ödendi/Kart yap (raporlarda tahsil görünsün)
    await req('PUT', `/api/siparis/${siparisId}/odeme`, { body: { odeme_durumu: 'Ödendi', odeme_tipi: 'Kart' } });
  }
  {
    eq('tamamla olmayan id → 404', (await req('PUT', '/api/siparis/999999/tamamla', { body: { adet: 1 } })).status, 404);
    const gun = await req('GET', '/api/rapor/gunluk');
    eq('rapor/gunluk 200', gun.status, 200);
    ok('gunluk ciro >= 45', gun.data.toplam && gun.data.toplam.toplam_ciro >= 45, JSON.stringify(gun.data.toplam));
    const tm = await req('GET', '/api/siparisler/tamamlanan');
    eq('siparisler/tamamlanan 200', tm.status, 200);
    ok('tamamlananlar dizi', Array.isArray(tm.data));
  }

  // ─── C) Stok & reçete ────────────────────────────────────────────
  section('C) Stok & reçete');
  let stokId = null;
  {
    const st = await req('GET', '/api/stok');
    eq('GET /api/stok 200', st.status, 200);
    ok('stok listesi dizi (varsayılan malzemeler)', Array.isArray(st.data) && st.data.length >= 16, `len=${st.data?.length}`);
  }
  {
    eq('stok ekle boş ad → 400', (await req('POST', '/api/stok', { body: { ad: '' } })).status, 400);
    const e = await req('POST', '/api/stok', { body: { ad: 'Test Malzeme', birim: 'kg', miktar: 10, kritik: 2, birim_maliyet: 5, tedarikci: 'Tedarikçi A' } });
    eq('stok ekle geçerli → 200', e.status, 200);
    ok('stok ekle id', e.data.success === true && e.data.id > 0);
    stokId = e.data.id;
  }
  {
    const g = await req('PUT', `/api/stok/${stokId}`, { body: { ad: 'Test Malzeme G', birim: 'kg', kritik: 3, birim_maliyet: 6, tedarikci: 'B' } });
    eq('stok güncelle → 200', g.status, 200);
    eq('stok güncelle olmayan id → 404', (await req('PUT', '/api/stok/999999', { body: { ad: 'X' } })).status, 404);
  }
  {
    eq('hareket geçersiz miktar → 400', (await req('POST', `/api/stok/${stokId}/hareket`, { body: { tip: 'cikis', miktar: 0 } })).status, 400);
    const c = await req('POST', `/api/stok/${stokId}/hareket`, { body: { tip: 'cikis', miktar: 4, aciklama: 'test çıkış' } });
    eq('hareket çıkış → 200', c.status, 200);
    eq('çıkış sonrası miktar 6', c.data.stok.miktar, 6);
    const gi = await req('POST', `/api/stok/${stokId}/hareket`, { body: { tip: 'giris', miktar: 2, tutar: 20 } });
    eq('hareket giriş+tutar → 200', gi.status, 200);
    eq('giriş sonrası miktar 8', gi.data.stok.miktar, 8);
    eq('alım gideri 20', gi.data.gider, 20);
    eq('birim maliyet 20/2=10', gi.data.birim_maliyet, 10);
  }
  {
    const h = await req('GET', '/api/stok/hareketler');
    eq('stok/hareketler 200', h.status, 200);
    ok('hareketler dizi', Array.isArray(h.data) && h.data.length > 0);
  }
  {
    const r = await req('GET', '/api/recete');
    eq('GET /api/recete 200', r.status, 200);
    ok('reçete dizi (varsayılan 46 kalem)', Array.isArray(r.data) && r.data.length >= 46, `len=${r.data?.length}`);
    eq('reçete geçersiz ürün → 400', (await req('PUT', '/api/recete/OlmayanUrun', { body: { kalemler: [] } })).status, 400);
    const rk = await req('PUT', '/api/recete/Lahmacun', { body: { kalemler: [{ stok_id: stokId, miktar: 0.5 }] } });
    eq('reçete kaydet geçerli → 200', rk.status, 200);
    ok('reçete kaydedildi mesajı', rk.data.success === true && /Reçete kaydedildi/.test(rk.data.message || ''));
  }
  {
    eq('stok sil → 200', (await req('DELETE', `/api/stok/${stokId}`)).status, 200);
  }

  // ─── D) Raporlar (admin/şifresiz) ────────────────────────────────
  section('D) Raporlar');
  {
    const bugun = new Date(); const g = bugun.getDate(), m = bugun.getMonth() + 1, y = bugun.getFullYear();
    const bs = `${y}-${String(m).padStart(2, '0')}-01`, bt = `${y}-${String(m).padStart(2, '0')}-${String(g).padStart(2, '0')}`;
    const ar = await req('GET', `/api/rapor/aralik?baslangic=${bs}&bitis=${bt}`);
    eq('rapor/aralik 200', ar.status, 200);
    eq('rapor/aralik hatalı tarih → 400', (await req('GET', '/api/rapor/aralik?baslangic=x&bitis=y')).status, 400);
    const k = await req('GET', '/api/rapor/karlilik');
    eq('rapor/karlilik 200', k.status, 200);
    ok('karlilik liste+toplam', Array.isArray(k.data.liste) && k.data.toplam);
    const mu = await req('GET', '/api/rapor/musteriler');
    eq('rapor/musteriler 200', mu.status, 200);
    const sa = await req('GET', '/api/rapor/saatlik');
    eq('rapor/saatlik 200', sa.status, 200);
    eq('saatlik 24 kayıt', sa.data.liste.length, 24);
    const de = await req('GET', '/api/rapor/detayli');
    eq('rapor/detayli 200', de.status, 200);
    ok('detayli ozet var', de.data.ozet && typeof de.data.ozet.net_kar === 'number');
  }

  // ─── E) Kasa / gider / POS ───────────────────────────────────────
  section('E) Kasa / gider / POS');
  let giderId = null;
  {
    eq('gider boş açıklama → 400', (await req('POST', '/api/giderler', { body: { aciklama: '', miktar: 10 } })).status, 400);
    eq('gider kötü miktar → 400', (await req('POST', '/api/giderler', { body: { aciklama: 'x', miktar: 0 } })).status, 400);
    const ge = await req('POST', '/api/giderler', { body: { aciklama: 'Test gider', miktar: 50, kategori: 'Diğer' } });
    eq('gider ekle → 200', ge.status, 200);
    const gl = await req('GET', '/api/giderler');
    eq('giderler liste 200', gl.status, 200);
    ok('giderler toplam >= 50', gl.data.toplam >= 50, `toplam=${gl.data.toplam}`);
    giderId = gl.data.liste[0] && gl.data.liste[0].id;
    eq('gider sil → 200', (await req('DELETE', `/api/giderler/${giderId}`)).status, 200);
  }
  {
    const ks = await req('GET', '/api/kasa');
    eq('GET /api/kasa 200', ks.status, 200);
    ok('kasa net sayı', typeof ks.data.net === 'number');
    const ka = await req('GET', '/api/kasa/aylik');
    eq('GET /api/kasa/aylik 200', ka.status, 200);
    ok('kasa/aylik gunler dizi', Array.isArray(ka.data.gunler));
  }
  {
    eq('pos/z tutarsız → 400', (await req('POST', '/api/pos/z', { body: { tutar: 0 } })).status, 400);
    const z = await req('POST', '/api/pos/z', { body: { tutar: 100, aciklama: 'test Z' } });
    eq('pos/z ekle → 200', z.status, 200);
    const mut = await req('GET', '/api/pos/mutabakat');
    eq('pos/mutabakat 200', mut.status, 200);
    ok('mutabakat fark sayı', typeof mut.data.fark === 'number');
    const zId = (mut.data.z_kayitlari || [])[0] && mut.data.z_kayitlari[0].id;
    if (zId) eq('pos/z sil → 200', (await req('DELETE', `/api/pos/z/${zId}`)).status, 200);
    else ok('pos/z sil (id bulunamadı)', false, 'z_kayitlari boş');
  }
  {
    eq('pos/satis tutarsız → 400', (await req('POST', '/api/pos/satis', { body: { tutar: -5 } })).status, 400);
    const ps = await req('POST', '/api/pos/satis', { body: { tutar: 25, aciklama: 'ayran' } });
    eq('pos/satis ekle → 200', ps.status, 200);
    eq('pos/satis sil (var olmayan id) → 200', (await req('DELETE', '/api/pos/satis/999999')).status, 200);
  }

  // ─── F) Dışa aktarım (CSV) ───────────────────────────────────────
  section('F) Dışa aktarım (CSV)');
  for (const tur of ['siparisler', 'giderler', 'stok', 'karlilik', 'detayli', 'pos-mutabakat']) {
    const c = await req('GET', `/api/disa-aktar/${tur}`, { raw: true });
    eq(`disa-aktar/${tur} 200`, c.status, 200);
    ok(`disa-aktar/${tur} CSV içerik`, /text\/csv/.test(c.ct), `ct=${c.ct}`);
  }
  eq('disa-aktar geçersiz tür → 400', (await req('GET', '/api/disa-aktar/gecersiz', { raw: true })).status, 400);

  // ─── G) Yedek / log / mesaj ──────────────────────────────────────
  section('G) Yedek / log / mesaj');
  {
    const yl = await req('GET', '/api/yedekler');
    eq('GET /api/yedekler 200', yl.status, 200);
    ok('yedekler dizi', Array.isArray(yl.data));
    const ya = await req('POST', '/api/yedek/al', { body: {} });
    eq('POST /api/yedek/al 200', ya.status, 200);
    ok('yedek dosya adı döndü', ya.data.success === true && typeof ya.data.dosya === 'string');
    const yi = await req('GET', `/api/yedek/indir?dosya=${encodeURIComponent(ya.data.dosya)}`, { raw: true });
    eq('GET /api/yedek/indir 200', yi.status, 200);
    eq('yedek/indir parametresiz → 404', (await req('GET', '/api/yedek/indir', { raw: true })).status, 404);
  }
  {
    eq('GET /api/mesajlar 200', (await req('GET', '/api/mesajlar')).status, 200);
    const lg = await req('GET', '/api/loglar');
    eq('GET /api/loglar 200', lg.status, 200);
    ok('loglar dizi ve dolu (işlem izi)', Array.isArray(lg.data) && lg.data.length > 0);
  }

  // ─── H) WhatsApp ─────────────────────────────────────────────────
  section('H) WhatsApp (WA_DISABLE=1)');
  {
    const ws = await req('GET', '/api/whatsapp/status');
    eq('whatsapp/status 200', ws.status, 200);
    eq('status disabled', ws.data.status, 'disabled');
    const snd = await req('POST', '/api/whatsapp/send', { body: { telefon: '5551234567', mesaj: 'test' } });
    eq('whatsapp/send bağlı değil → 400', snd.status, 400);
  }

  // ─── I) Ayar güncelleme ──────────────────────────────────────────
  section('I) Ayar güncelleme');
  {
    eq('ayarlar geçersiz birim_fiyat → 400', (await req('PUT', '/api/ayarlar', { body: { birim_fiyat: -5 } })).status, 400);
    const up = await req('PUT', '/api/ayarlar', { body: { isletme_adi: 'Test Fırın', birim_fiyat: 20 } });
    eq('ayarlar güncelle → 200', up.status, 200);
    eq('isletme_adi güncellendi', up.data.isletme_adi, 'Test Fırın');
  }

  // ─── J) Kullanıcı / rol / oturum ─────────────────────────────────
  section('J) Kullanıcı / rol / oturum');
  let cookieA = null;
  {
    const kl = await req('GET', '/api/kullanicilar');
    eq('kullanicilar (başta) 200', kl.status, 200);
    ok('kullanıcı listesi başta boş', Array.isArray(kl.data) && kl.data.length === 0);

    const ilk = await req('POST', '/api/kullanicilar', { body: { kullanici: 'admin1', sifre: '1234' } });
    eq('ilk kullanıcı ekle → 200', ilk.status, 200);
    ok('ilkKullanici true', ilk.data.ilkKullanici === true, JSON.stringify(ilk.data));

    // Artık kimlik zorunlu: çerezsiz istek 401
    eq('kullanıcı varken çerezsiz /api/ayarlar → 401', (await req('GET', '/api/ayarlar')).status, 401);

    const bad = await req('POST', '/api/login', { body: { kullanici: 'admin1', sifre: 'yanlis' } });
    eq('yanlış şifre → 401', bad.status, 401);

    const login = await req('POST', '/api/login', { body: { kullanici: 'admin1', sifre: '1234' } });
    eq('doğru login → 200', login.status, 200);
    eq('login rol admin', login.data.rol, 'admin');
    cookieA = login.cookie;
    ok('admin çerezi alındı', !!cookieA);

    eq('çerezle /api/ayarlar → 200', (await req('GET', '/api/ayarlar', { cookie: cookieA })).status, 200);

    const pers = await req('POST', '/api/kullanicilar', { body: { kullanici: 'personel1', sifre: '1234', rol: 'personel' }, cookie: cookieA });
    eq('personel ekle → 200', pers.status, 200);
    eq('mükerrer kullanıcı adı → 400', (await req('POST', '/api/kullanicilar', { body: { kullanici: 'admin1', sifre: '1234' }, cookie: cookieA })).status, 400);

    const pLogin = await req('POST', '/api/login', { body: { kullanici: 'personel1', sifre: '1234' } });
    eq('personel login → 200', pLogin.status, 200);
    const cookieP = pLogin.cookie;
    eq('personel rol', pLogin.data.rol, 'personel');
    eq('personel /api/kasa → 403', (await req('GET', '/api/kasa', { cookie: cookieP })).status, 403);
    eq('personel /api/siparisler/aktif → 200 (erişebilir)', (await req('GET', '/api/siparisler/aktif', { cookie: cookieP })).status, 200);

    const liste = await req('GET', '/api/kullanicilar', { cookie: cookieA });
    const persRow = liste.data.find((u) => u.kullanici === 'personel1');
    const adminRow = liste.data.find((u) => u.kullanici === 'admin1');
    ok('kullanıcı listesinde 2 kişi', liste.data.length === 2);
    eq('personel sil → 200', (await req('DELETE', `/api/kullanicilar/${persRow.id}`, { cookie: cookieA })).status, 200);
    eq('son admin silinemez → 400', (await req('DELETE', `/api/kullanicilar/${adminRow.id}`, { cookie: cookieA })).status, 400);
    eq('admin şifre güncelle → 200', (await req('PUT', `/api/kullanicilar/${adminRow.id}`, { body: { sifre: '5678' }, cookie: cookieA })).status, 200);

    const cikis = await req('POST', '/api/auth-cikis', { cookie: cookieA });
    eq('auth-cikis → 200', cikis.status, 200);
    eq('çıkış sonrası eski çerez → 401', (await req('GET', '/api/ayarlar', { cookie: cookieA })).status, 401);
  }

} catch (err) {
  if (err.message !== 'server-not-ready') { console.error('\x1b[31mTest sırasında hata:\x1b[0m', err); exitCode = 1; }
  else exitCode = 1;
} finally {
  child.kill('SIGKILL');
  await new Promise((r) => setTimeout(r, 300));
  fs.rmSync(temp, {recursive:true, force:true, maxRetries:3});
  console.log('\n' + '═'.repeat(52));
  console.log(`  SONUÇ:  \x1b[32m${pass} başarılı\x1b[0m,  \x1b[31m${fail} başarısız\x1b[0m  (toplam ${pass + fail})`);
  if (fail > 0) {
    console.log('\n  Başarısız testler:');
    failures.forEach((f) => console.log('   • ' + f));
    exitCode = 1;
  }
  console.log('═'.repeat(52));
  process.exit(exitCode);
}
