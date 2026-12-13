# 📋 PROJE TAM DURUM DOSYASI — Emanet Lahmacun & Pide Takip Sistemi

> **Bu dosya projenin "röntgenidir": ne var, ne yok, nerede, nasıl çalışır — hepsi burada.**
> Bu dosya **bugünün gerçek kod durumunu** anlatır.
>
> **Hazırlanma tarihi:** 2026-11-30
> **Son güncelleme:** 2026-11-30 — *Clean Code / modüler mimariye geçiş* (bkz. §2, §4, §11)
> **Depo:** https://github.com/abdulsamet-kasal/firinotomasyonv2
> **Çalışma adresi:** `http://localhost:3000` (varsayılan)

---

## 0) TL;DR — 60 SANİYELİK ÖZET

- Fırın/unlu mamul işletmeleri için **yerel web otomasyonu**: emanet sipariş takibi → fırından
  çıkınca **otomatik WhatsApp bildirimi** → gün sonu **ciro/kâr/PDF raporları**.
- **Mimari (2026-11-30 itibarıyla):** Clean Code / katmanlı modüler yapı. Backend tek dosya
  (`server.js`) yerine **`server.js` (yalnızca bootstrap) + `src/` altında 23 CommonJS modülü**;
  frontend tek dosya (`public/app.js`) yerine **`public/js/` altında orijinal sırayla yüklenen 17
  klasik `<script>`**. Framework yok, vanilla JS; dil değiştirilmedi, hiçbir özellik kaldırılmadı.
- **Veritabanı:** `emanet.db` — sql.js (SQLite WASM). Kurulum gerektirmez; bellekte çalışır,
  her yazımda + 10 sn'de bir diske senkronlanır (`src/db/index.js`).
- **WhatsApp:** whatsapp-web.js + sistemdeki Edge/Chrome (Puppeteer core). QR ile eşleşir,
  oturum `.wwebjs_auth/` klasöründe saklanır (`src/whatsapp/index.js`).
- **Çalıştır:** `baslat.bat` (sunucu + tarayıcı açar). **Kur:** `kurulum.bat` (npm install).
- **Kimlik:** kullanıcı tablosu boşsa ve `.env`'de `APP_PASSWORD` yoksa sistem **şifresiz** çalışır.
  İlk oluşturulan kullanıcı otomatik **admin** olur; son admin silinemez.
- **Durum (2026-11-30):** Tüm API uçları test edildi (**75/75 başarılı**). Gün içinde WhatsApp
  bağlantısı kopunca QR'ın görünmemesi hatası **düzeltildi** (QR modalı eklendi). Modüler
  refactor sonrası **smoke test** ile uçtan uca doğrulandı (bkz. §10).

---

## 1) TEKNOLOJİ YIĞINI

| Katman | Teknoloji | Sürüm | Not |
| :--- | :--- | :--- | :--- |
| Backend | Node.js + Express | ^4.21 | Katmanlı modüler REST API (`server.js` bootstrap + `src/`) |
| Veritabanı | sql.js (SQLite WASM) | ^1.11 | `emanet.db`; cihaza SQLite kurulumu gerekmez |
| WhatsApp | whatsapp-web.js | ^1.26 | WhatsApp Web otomasyonu |
| Tarayıcı motoru | puppeteer-core (whatsapp-web.js içinde) | — | Harici Chromium **indirmez**; sistemdeki Edge/Chrome/Brave'i algılar |
| QR | qrcode | ^1.5 | QR string → DataURL (arayüzde `<img>` olarak gösterilir) |
| Frontend | Vanilla JS + HTML5 | — | Framework yok |
| Stil | TailwindCSS **CDN** | — | Koyu "fırın/ateş" teması (CDN uyarısı konsolda normaldir) |
| PDF | pdfmake + vfs_fonts **CDN** | 0.2.10 | Gün sonu + detaylı rapor PDF'i |
| PWA | manifest.json + sw.js | — | Telefona kurulabilir; service worker statikleri önbellekler |

`package.json`: name `emanet-lahmacun-takip`, script'ler `start`/`dev` → `node server.js`.
Bağımlılıklar yalnızca: express, qrcode, sql.js, whatsapp-web.js.

---

## 2) DOSYA HARİTASI

```text
Firin/
├── server.js              # Bootstrap: DB init + listen + graceful shutdown + tarayıcı + WhatsApp başlat
├── src/                   # Katmanlı backend (CommonJS modülleri)
│   ├── app.js             # Express kurulumu + yönlendirici montaj sırası (auth → guard → özellikler → health)
│   ├── config/
│   │   ├── env.js         # .env yükleyici (dotenv bağımlılığı yok) + ROOT
│   │   ├── index.js       # PORT/HOST/APP_PASSWORD/AUTH_ENABLED + DB_PATH/YEDEK_DIR/WA_AUTH_DIR
│   │   └── defaults.js    # Varsayılan birim fiyat, ürünler, malzemeler, reçeteler, ayarlar
│   ├── utils/
│   │   ├── date.js        # getLocalDateString, tarihAraligi
│   │   └── format.js      # yuvarla, sablonDoldur, csvHucre
│   ├── db/
│   │   ├── index.js       # sql.js tekil örneği (getDb/setDb) + queryAll/One/runSql + auto-save
│   │   └── schema.js      # initDatabase: tablolar + migration + varsayılan stok/reçete + günlük yedek
│   ├── services/
│   │   ├── settings.js    # ayarGetir/Kaydet, birimFiyat, urunleriGetir, urunFiyatGetir, stokAktif
│   │   ├── logging.js     # islemKaydet (denetim izi), mesajKaydet (WhatsApp log)
│   │   ├── backup.js      # gunlukYedekAl
│   │   ├── inventory.js   # receteDus, urunMaliyet, kritikStokUyar
│   │   └── reports.js     # detayliRapor + KART_TUTAR_SQL / NAKIT_TUTAR_SQL
│   ├── auth/
│   │   ├── index.js       # çerez/oturum, scrypt hash+doğrula, rol, rolGerekli, apiGuard
│   │   └── routes.js      # /auth-durum, /login, /auth-cikis (guard'dan önce, açık)
│   ├── whatsapp/
│   │   ├── index.js       # WA motoru: tarayıcı algılama, startWaClient, QR/ready/disconnected, reconnect
│   │   └── routes.js      # /whatsapp/status | send | reconnect | logout
│   └── routes/            # Özellik uçları (hepsi /api altına monte edilir)
│       ├── orders.js      # sipariş ekle/aktif/tamamla/ödeme/sil + tamamlananlar
│       ├── settings.js    # /ayarlar GET (herkes) / PUT (admin)
│       ├── inventory.js   # /stok*, /stok/:id/hareket, /stok/hareketler, /recete*
│       ├── cashier.js     # /giderler*, /kasa, /kasa/aylik, /pos/mutabakat|z|satis (admin)
│       ├── reports.js     # /rapor/gunluk|aralik (açık) + karlilik|musteriler|saatlik|detayli, /disa-aktar/:tur (admin)
│       └── admin.js       # /yedek*, /mesajlar, /loglar, /kullanicilar* (admin)
├── public/
│   ├── index.html         # Tek sayfa arayüz (overlay'ler, 5 sekme, modaller) + 17 <script> sıralı yükleme
│   ├── js/                # Frontend mantığı — orijinal app.js'in birebir sırada 17 parçası
│   │   ├── 01-durum.js        # Global durum değişkenleri (API_BASE, URUNLER, sessionAktif ...)
│   │   ├── 02-kimlik.js       # apiFetch, login UI, authKontrol, uygulaRol, ROL
│   │   ├── 03-whatsapp.js     # WA durum poll, QR modalı, logout/reconnect
│   │   ├── 04-ayarlar.js      # AYARLAR, ayar modalı, ürün haritası, kaydet
│   │   ├── 05-oturum.js       # günü başlat/durdur, otomatik yenileme, toast, bip, saat, sekme
│   │   ├── 06-form.js         # telefon input + sipariş form submit dinleyicileri
│   │   ├── 07-siparisler.js   # aktif liste, fiyat güncelle, tamamla, WA fallback, ödeme, iptal
│   │   ├── 08-raporlar.js     # rapor yükle/çiz, pdfmake ile PDF indir
│   │   ├── 09-yardimcilar.js  # escapeHtml/escapeJs, format yardımcıları
│   │   ├── 10-stok.js         # çıkanlar, stok ekranı, hareket/düzenle/sil
│   │   ├── 11-recete.js       # reçete yönetimi
│   │   ├── 12-kasa.js         # kasa, giderler, POS mutabakat/Z/satış
│   │   ├── 13-karlilik.js     # kârlılık sekmesi, stok takibi aç/kapat
│   │   ├── 14-disa-aktar.js   # CSV + detaylı PDF dışa aktarım
│   │   ├── 15-yonetim.js      # yedekler, kullanıcılar, loglar, mesajlar
│   │   ├── 16-bildirim.js     # masaüstü bildirimleri
│   │   └── 17-baslangic.js    # baslangicAkisi + DOMContentLoaded + service worker kaydı
│   ├── manifest.json      # PWA manifesti
│   └── sw.js              # Service worker (statik önbellek, cache v2 — 17 js dosyası)
├── package.json / package-lock.json
├── baslat.bat             # Sunucuyu + tarayıcıyı başlatır (OPEN_BROWSER=1)
├── kurulum.bat            # Node kontrolü + npm install
├── .env.example           # PORT / HOST / APP_PASSWORD / OPEN_BROWSER / PUPPETEER_EXECUTABLE_PATH / WA_DISABLE
├── LICENSE                # Lisans
├── README.md              # Kullanıcı dokümantasyonu
├── README.txt             # Kısa kurulum notu
├── PROJE-TAM-DURUM.md     # Bu dosya
└── (çalışınca oluşur)
    ├── emanet.db          # SQLite veritabanı
    ├── yedekler/          # Günlük otomatik yedek + manuel yedekler (30 gün saklanır)
    ├── .wwebjs_auth/      # WhatsApp oturum verisi (gizli)
    └── .wwebjs_cache/     # whatsapp-web.js önbelleği
```

> **Not:** Bu depoda `.gitignore`, `PROJE-DURUM.md` ve `GELISTIRME-ONERILERI.md` **bulunmuyor**
> (eski sürümlerde adı geçiyordu). Gizli dosyalar (`emanet.db`, `yedekler/`, `.wwebjs_auth/`,
> `.wwebjs_cache/`, `.env`) bir `.gitignore` ile dışlanmadığından, depoya push edilmeden önce
> dikkat edilmelidir.

### Modül bağımlılık yönü (döngü yok)
`config → utils → db → services → routes`; `auth → config/db`; `services/inventory → whatsapp`;
`services/reports → services/{settings,inventory}`; `whatsapp → services/{settings,logging}/db`.
`app.js` tüm router'ları birleştirir; `server.js` yalnızca `app` + `db/schema` + `whatsapp`'ı çağırır.

---

## 3) KURULUM & ÇALIŞTIRMA

1. **Kurulum:** `kurulum.bat` → Node.js var mı kontrol eder, `npm install` çalıştırır.
2. **Başlatma:** `baslat.bat` → `node server.js` + tarayıcıyı açar. Kapatmak için siyah pencere kapatılır.
3. **İlk açılış:** `emanet.db` yoksa oluşturulur; 16 varsayılan stok malzemesi + 46 reçete kalemi
   bir kez yüklenir (`ayarlar.stok_kurulum_v1` işaretiyle); günün yedeği alınır.
4. **WhatsApp:** Edge/Chrome algılanır → WhatsApp Web açılır → QR arayüzde görünür →
   telefonda *Bağlı Cihazlar → Cihaz Bağla* ile okutulur. Oturum diske yazılır, sonraki
   açılışlarda QR'sız otomatik bağlanır.

### `.env` seçenekleri (`.env.example`'dan kopyalanır; dosya yoksa varsayılanlar geçerli)

| Değişken | Varsayılan | Etkisi |
| :--- | :--- | :--- |
| `PORT` | 3000 | Sunucu portu |
| `HOST` | 127.0.0.1 | `0.0.0.0` yapılırsa ağdaki diğer cihazlar da erişir (şifre şart!) |
| `APP_PASSWORD` | (boş) | Doluysa tek şifreli giriş aktif olur |
| `OPEN_BROWSER` | (baslat.bat 1 yapar) | Tarayıcıyı otomatik açma |
| `PUPPETEER_EXECUTABLE_PATH` | (boş) | Elle Chrome/Edge yolu |
| `WA_DISABLE` | (boş) | `1` ise WhatsApp motoru hiç başlamaz (test/geliştirme) |

`.env` yükleyici `src/config/env.js` içinde elle yazılmıştır (dotenv bağımlılığı yok); `require`
edildiği anda çalışır ve `src/config/index.js` buradan PORT/HOST/APP_PASSWORD/AUTH_ENABLED ile
DB_PATH/YEDEK_DIR/WA_AUTH_DIR yollarını türetir.

---

## 4) MİMARİ

### 4.1 Backend — modül sorumlulukları (`server.js` + `src/`)

| Modül | Sorumluluk |
| :--- | :--- |
| `server.js` | Yalnızca bootstrap: `initDatabase()` → `app.listen` → tarayıcı aç → `initWhatsApp`; SIGINT/SIGTERM'de `stopAutoSave + saveDatabase + shutdownWa` |
| `src/app.js` | Express uygulaması: `express.json`, `express.static(public)`, ardından **sırayla** auth router → `apiGuard` → özellik router'ları → `/api/health`. Montaj sırası davranışı belirler |
| `src/config/*` | `.env` yükleme, tüm yapılandırma sabitleri ve yollar, varsayılan ürün/malzeme/reçete/ayar tanımları |
| `src/utils/*` | Saf yardımcılar: tarih (`getLocalDateString`, `tarihAraligi`), format (`yuvarla`, `sablonDoldur`, `csvHucre`) |
| `src/db/index.js` | sql.js tekil örneği (`getDb`/`setDb`), parametreli `queryAll`/`queryOne`/`runSql`, diske yazma + 10 sn auto-save |
| `src/db/schema.js` | `initDatabase`: tablolar, `PRAGMA table_info` migration'ları, varsayılan ayarlar, ilk kurulumda stok+reçete, günlük yedek |
| `src/services/*` | İş mantığı: ayarlar, loglama, yedekleme, stok/maliyet/kritik uyarı, detaylı rapor motoru |
| `src/auth/*` | Kimlik çekirdeği (scrypt, oturum, rol, `rolGerekli`, `apiGuard`) + açık kimlik uçları |
| `src/whatsapp/*` | WA motoru (tarayıcı algılama, olaylar, reconnect) + HTTP uçları |
| `src/routes/*` | Özellik uçları: orders, settings, inventory, cashier, reports, admin (tüm handler gövdeleri orijinal `server.js` ile birebir) |

### 4.2 Frontend — `public/js/` modül haritası

Orijinal tek dosya `public/app.js`, **bitişik ve aynı sıralı** 17 parçaya bölündü; `index.html`
sonunda aynı DOM konumunda sırayla yüklenir. Klasik `<script>` oldukları için global kapsam ve
inline `onclick` handler'ları korunur → çalışma zamanı davranışı birebir aynıdır.

| Dosya | İçerik |
| :--- | :--- |
| `01-durum.js` | Global durum: `API_BASE`, `BIRIM_FIYAT`, `URUNLER`, ürün emoji/fiyat haritaları, oturum/gün bayrakları, zamanlayıcılar |
| `02-kimlik.js` | `apiFetch` (401'de UNAUTHORIZED), login ekranı, `authKontrol`, `uygulaRol`, `ROL` |
| `03-whatsapp.js` | WA durum takibi (3 sn poll), **QR modalı** (`waQrModalAc/Kapat`, `waBadgeTikla`), logout/reconnect |
| `04-ayarlar.js` | Ayarlar modalı: işletme adı, ürün listesi (ikon+ad+fiyat), stok aç/kapat, `ayarlariKaydet` |
| `05-oturum.js` | Gün başlat/durdur (overlay), localStorage geri yükleme, otomatik yenileme, toast, bip, saat, sekme |
| `06-form.js` | Telefon input maskesi + sipariş formu submit dinleyicisi |
| `07-siparisler.js` | Aktif siparişler, adet/fiyat düzenleme, tamamla (WA mesajı + fallback), ödeme butonu, iptal |
| `08-raporlar.js` | Günlük/aralık rapor çizimi, **pdfmake ile PDF indirme** |
| `09-yardimcilar.js` | `escapeHtml/escapeJs`, telefon/para/miktar format yardımcıları |
| `10-stok.js` | Çıkanlar listesi, stok ekranı (liste/hareket/düzenle/sil), hareket geçmişi |
| `11-recete.js` | Reçete düzenleme |
| `12-kasa.js` | Kasa özeti, giderler, POS mutabakatı, Z raporu, siparişsiz POS satışı |
| `13-karlilik.js` | Kârlılık sekmesi, stok takibi aç/kapat |
| `14-disa-aktar.js` | CSV indirme, detaylı rapor PDF oluşturma |
| `15-yonetim.js` | Yedekler (al/indir/yükle), kullanıcı yönetimi, loglar, mesaj geçmişi |
| `16-bildirim.js` | Masaüstü bildirimleri |
| `17-baslangic.js` | `baslangicAkisi` + `DOMContentLoaded` (service worker kaydı dahil) |

### 4.3 Arayüz yapısı (`public/index.html`)

- **Login overlay** (`login-overlay`): kullanıcı adı (yalnızca kullanıcı tablosu doluysa) + şifre.
- **Başlangıç overlay** (`start-overlay`): WhatsApp durum kutusu (başlatılıyor / **QR** / bağlandı /
  hata) + "GÜNÜ BAŞLAT" butonu. Gün başlayınca gizlenir, gün durdurulunca geri gelir.
- **QR modalı** (`wa-qr-modal`, 2026-11-30 eklendi): gün içinde bağlantı koparsa QR'ı ekranda gösterir.
- **Header**: bildirim 🔔, ayarlar ⚙️, WA durum rozeti (tıklayınca QR modalı), saat, oturum göstergesi, DURDUR.
- **5 sekme:** `Siparişler` (main), `Günlük Rapor`, `Stok`, `Gelir/Gider` (kasa, admin), `Kârlılık` (admin).
  Personel rolünde kasa + kârlılık sekmeleri gizlenir (`uygulaRol`).

---

## 5) VERİTABANI ŞEMASI (`emanet.db`)

### `siparisler` — ana tablo
| Kolon | Tip | Not |
| :--- | :--- | :--- |
| id | INTEGER PK AI | Sipariş no |
| musteri_adi | TEXT NOT NULL | 2-60 karakter |
| telefon | TEXT NOT NULL | 10 hane (0'sız); mesajda 90 eklenir |
| urun_turu | TEXT NOT NULL | Ayarlardaki ürün adlarından biri |
| adet | INTEGER | Tamamlanınca girilir (1-999) |
| durum | TEXT | `Fırında` / `Tamamlandı` |
| odeme_durumu | TEXT | `Bekliyor` / `Ödendi` |
| odeme_tipi | TEXT | `` / `Nakit` / `Kart` (v1.6.2 migration) |
| birim_fiyat | REAL | Tamamlanınca ürün fiyatından yazılır (migration) |
| grup_no, notlar | TEXT | Migration ile eklendi, arayüzde kullanılmaz |
| giris_zamani / cikis_zamani | DATETIME | localtime |
| created_date | DATE | |

### `ayarlar` (anahtar/değer)
`birim_fiyat` (yedek fiyat), `urunler` (JSON: ad+ikon+fiyat listesi), `isletme_adi`,
`stok_aktif` (true/false), `stok_kurulum_v1` (ilk kurulum işareti).

### `stok` — malzemeler
`id, ad, birim, miktar REAL, kritik REAL, birim_maliyet REAL, tedarikci TEXT, created_at`.
`miktar <= kritik` ise "düşük stok" sayılır.

### `stok_hareketleri`
`id, stok_id, tip ('giris'|'cikis'|'fire'), miktar, aciklama, otomatik, zaman`.
Reçeteden otomatik düşüşler `otomatik=1` ile yazılır.

### `recete`
`id, urun_turu, stok_id, miktar` → 1 adet ürün başına malzeme miktarı.

### `giderler`
`id, aciklama, miktar, kategori, tarih, created_at`. Malzeme alımında otomatik gider de buraya yazılır.

### `pos_z` / `pos_satis`
`pos_z`: gün sonu POS Z raporu toplamı (`tarih, tutar, aciklama`) — mutabakat için.
`pos_satis`: siparişsiz POS satışları (ayran, pide üstü vb.) — kasaya gelir yazılır.

### `mesaj_log`
`telefon, musteri_adi, urun_turu, mesaj, durum ('gonderildi'|'hata'), hata, yon, zaman`.

### `islem_log` — denetim izi
`kullanici, islem, detay, zaman` (giriş, sipariş-tamamla, odeme-guncelle, stok-hareket,
kullanici-ekle/sil, yedek-yukle, pos-z-gir ...).

### `kullanicilar`
`id, kullanici UNIQUE, sifre_hash (scrypt salt:hash), rol ('admin'|'personel'), aktif, created_at`.

### Migration'lar (eski DB'ler otomatik güncellenir)
`odeme_durumu`, `birim_fiyat` (+eski kayıtlara 15 TL), `stok.birim_maliyet`, `stok.tedarikci`,
`siparisler.grup_no`, `siparisler.notlar`, `odeme_tipi` — hepsi `PRAGMA table_info` kontrolüyle.

---

## 6) API REFERANSI (tam liste)

Kimlik: kullanıcı yoksa & `APP_PASSWORD` boşsa tüm uçlar açık (`rol=admin`). Aksi halde
`emanet_auth` HttpOnly çerezi gerekir; `rolGerekli('admin')` işaretli uçlar personel rolüne 403 döner.

### Kimlik
| Uç | Metot | Yetki | İş |
| :--- | :--- | :--- | :--- |
| `/api/auth-durum` | GET | açık | `{authRequired, authorized, kullaniciGerekli, rol}` |
| `/api/login` | POST | açık | `{kullanici?, sifre}` → çerez + rol |
| `/api/auth-cikis` | POST | giriş | Oturumu sonlandırır |

### Sipariş
| Uç | Metot | İş / doğrulama |
| :--- | :--- | :--- |
| `/api/siparis` | POST | `{musteri_adi, telefon, urun_turu}`; ad 2-60, telefon 10 hane, ürün geçerli olmalı (yoksa 400) |
| `/api/siparisler/aktif` | GET | `durum='Fırında'` listesi |
| `/api/siparis/:id/tamamla` | PUT | `{adet 1-999}`; fiyatı yazar, reçeteden stok düşer, kritik stok uyarısı tetikler; 2. kez 400 |
| `/api/siparis/:id/odeme` | PUT | `{odeme_durumu, odeme_tipi?}`; Ödendi için Nakit/Kart zorunlu |
| `/api/siparis/:id` | DELETE | Siparişi siler |
| `/api/siparisler/tamamlanan` | GET | Tamamlananlar (filtreli) |

### Raporlar
| Uç | Metot | İş |
| :--- | :--- | :--- |
| `/api/rapor/gunluk` | GET | Bugünün ürün/ciro özeti + tamamlananlar + birim fiyatlar |
| `/api/rapor/aralik` | GET | `?baslangic&bitis` (YYYY-AA-GG, yoksa 400); gün kırılımı dahil |
| `/api/rapor/karlilik` | GET | admin — ciro, malzeme maliyeti, brüt/net kâr |
| `/api/rapor/musteriler` | GET | admin — müşteri bazlı ciro/bekleyen |
| `/api/rapor/saatlik` | GET | admin — saatlik satış dağılımı |
| `/api/rapor/detayli` | GET | admin — özet + ürün kırılımı (PDF/CSV kaynağı) |
| `/api/disa-aktar/:tur` | GET | admin — `siparisler\|giderler\|stok\|karlilik\|detayli\|pos-mutabakat` CSV (`;` ayraçlı, BOM'lu) |

### Stok & reçete
| Uç | Metot | İş |
| :--- | :--- | :--- |
| `/api/stok` | GET/POST | Liste (`dusuk` bayrağıyla) / yeni malzeme (ad 1-50 zorunlu) |
| `/api/stok/:id` | PUT/DELETE | Güncelle / sil (hareket+reçete kayıtları da silinir) |
| `/api/stok/:id/hareket` | POST | `{tip, miktar, aciklama?, tutar?}`; giriş+tutar → otomatik gider + birim maliyet güncelleme |
| `/api/stok/hareketler` | GET | Son 200 hareket |
| `/api/recete` | GET | Tüm reçete kalemleri |
| `/api/recete/:urun` | PUT | `{kalemler:[{stok_id, miktar}]}` — önce eskileri siler |

### Kasa / POS / gider (hepsi admin)
| Uç | Metot | İş |
| :--- | :--- | :--- |
| `/api/giderler` | GET/POST | `{liste, toplam}` / ekle (aciklama 1-80, miktar>0) |
| `/api/giderler/:id` | DELETE | Sil |
| `/api/kasa` | GET | Nakit/kart/POS özet |
| `/api/kasa/aylik` | GET | Aylık kırılım |
| `/api/pos/mutabakat` | GET | Sistem kart toplamı vs Z raporları + fark |
| `/api/pos/z` | POST/DELETE | `{tutar>0, tarih}` Z raporu girişi / silme |
| `/api/pos/satis` | POST/DELETE | Siparişsiz POS satışı ekle/sil |

### WhatsApp
| Uç | Metot | İş |
| :--- | :--- | :--- |
| `/api/whatsapp/status` | GET | `{status: initializing|qr|connected|disconnected|error|disabled, qr(DataURL), error, browser, info}` |
| `/api/whatsapp/send` | POST | `{telefon, mesaj, siparis_id?}`; bağlı değilse 400; mesaj_log'a yazar |
| `/api/whatsapp/reconnect` | POST | İstemciyi yok edip yeniden başlatır |
| `/api/whatsapp/logout` | POST | `client.logout()` + `.wwebjs_auth` silinir + 1 sn sonra yeni QR için yeniden başlatır |

### Sistem / yönetim
| Uç | Metot | Yetki | İş |
| :--- | :--- | :--- | :--- |
| `/api/ayarlar` | GET | giriş | Ürünler, fiyatlar, işletme adı, stok_aktif |
| `/api/ayarlar` | PUT | admin | Güncelle |
| `/api/yedekler` | GET | admin | `[{dosya, boyut, zaman}]` |
| `/api/yedek/al` | POST | admin | Manuel yedek |
| `/api/yedek/indir` | GET | admin | `?dosya=` (yoksa 404) |
| `/api/yedek/yukle` | POST | admin | Raw SQLite dosyası; başlık kontrolü "SQLite format 3"; önce kurtarma yedeği alır |
| `/api/mesajlar` | GET | admin | mesaj_log |
| `/api/loglar` | GET | admin | islem_log |
| `/api/kullanicilar` | GET/POST | admin | Liste / ekle (ad 3-30, şifre ≥4; **ilk kullanıcı zorla admin**) |
| `/api/kullanicilar/:id` | PUT/DELETE | admin | Şifre/rol/aktif güncelle / sil (**son admin silinemez → 400**) |
| `/api/health` | GET | açık | `{ok, zaman}` |

---

## 7) İŞ KURALLARI (davranış sözleşmesi)

1. **Fiyat:** ürün bazlı (`ayarlar.urunler[].fiyat`); tamamlama anında siparişe `birim_fiyat` yazılır
   (sonradan fiyat değişse bile geçmiş raporlar bozulmaz).
2. **Tutar** = adet × birim_fiyat. Günlük rapor **çıkış tarihine** göre hesaplar.
3. **Stok düşme:** stok açıksa tamamlamada reçete × adet stoktan düşer; `miktar <= kritik` olanlar
   için işletme sahibine arka planda WhatsApp uyarısı (`kritikStokUyar`).
4. **Kâr:** brüt = ciro − reçete maliyeti; net = brüt − giderler **+ siparişsiz POS satışları**.
   Stok açıkken "Malzeme Alımı" giderleri çift sayımı önlemek için maliyet tarafında hariç tutulur.
5. **POS mutabakatı:** sistemdeki Kart ödemeleri + siparişsiz kart satışları vs girilen Z raporları; fark gösterilir.
6. **Ödeme:** Ödendi işaretlenirken Nakit/Kart seçimi zorunlu; geri alındığında tip temizlenir.
7. **Gün oturumu:** localStorage (`emanet_gun`) ile sayfa yenilense de gün açık kalır;
   "DURDUR" gün sonu PDF'ini indirip başlangıç overlay'ine döner.
8. **WhatsApp mesajı:** sipariş tamamlanınca otomatik; WA bağlı değilse arayüz
   "WhatsApp'a fallback" penceresiyle mesajı kopyalanabilir gösterir (`whatsappFallback`).
9. **Yedekleme:** her gün ilk açılışta + manuel; `yedekler/` içinde 30 gün tutulur.
10. **Roller:** `personel` → sipariş/stok/rapor kullanır; kasa, kârlılık, ayarlar, yedekler,
    kullanıcılar, dışa aktarım yalnız `admin`.

---

## 8) WHATSAPP MOTORU — DETAY

- **Tarayıcı algılama** (`getBrowserCandidates`, `src/whatsapp/index.js`): `PUPPETEER_EXECUTABLE_PATH` →
  Chrome (3 yol) → Edge (3 yol) → Brave → Linux yolları. Bulunan ilk çalışan kullanılır;
  başlatma hatasında sıradaki aday denenir, hepsi başarısızsa `scheduleReconnect`.
- **Olaylar:** `qr` → qrcode lib ile DataURL'e çevrilir (`waQrDataUrl`); `ready` → `waStatus='connected'`,
  `waInfo` doldurulur; `disconnected`/`auth_failure` → yeniden bağlama planlanır.
- **Oturum:** `LocalAuth` → `.wwebjs_auth/` (`WA_AUTH_DIR`). Logout'ta klasör silinir, 1 sn sonra yeni istemci başlar.
- **QR görünürlüğü (2026-11-30 düzeltmesi):** QR eskiden yalnızca `start-overlay` içindeydi; gün
  başladıktan sonra bağlantı kopunca QR üretiliyor ama **gizli overlay'de** kaldığı için ekranda
  yalnız "QR Bekliyor" rozeti görünüyordu. Çözüm: `wa-qr-modal` (`public/index.html`) +
  `public/js/03-whatsapp.js` içindeki `waQrModalAc/Kapat`, `waBadgeTikla`, `baslangicOverlayGizli`:
  - Gün içinde QR oluşursa modal **bir kez otomatik** açılır (waDurumSon geçişiyle).
  - Kapatılınca polling zorla yeniden açmaz; **WA rozetine tıklayınca** tekrar açılır.
  - Bağlantı kurulunca modal kendiliğinden kapanır.
  - QR beklerken "GÜNÜ BAŞLAT" denirse modal açılır (hemen okutulabilir).

---

## 9) GÜVENLİK NOTLARI

- Varsayılan `HOST=127.0.0.1` (yalnızca bu bilgisayar). `0.0.0.0` + şifresiz kullanım **risklidir**.
- Şifreler `crypto.scryptSync` + rastgele salt; karşılaştırma `timingSafeEqual`.
- Çerez `HttpOnly; SameSite=Lax; Max-Age=604800`.
- SQL: tüm sorgular sql.js `bind` ile parametreli (enjeksiyon yok).
- Yedek yüklemede `path.basename` ile dizin kaçışı engellenir; SQLite sihirli başlığı doğrulanır.
- CSV/HTML çıktıları arayüzde `escapeHtml` ile çizilir.
- Gizli dosyalar (`emanet.db`, `yedekler/`, `.wwebjs_auth/`, `.wwebjs_cache/`, `.env`) repoda
  **bir `.gitignore` ile dışlanmıyor** — push öncesi elle dikkat edilmeli (gerekirse `.gitignore` eklenmeli).

---

## 10) TEST DURUMU (2026-11-30 doğrulaması)

Uçtan uca API test koşusu: **75/75 başarılı**. Kapsam:

- Temel: `/`, statik `public/js/*.js`, `/api/health`, auth-durum, login (şifresiz mod).
- Sipariş: ekleme + 3 doğrulama hatası, aktif liste, tamamlama (tutar doğruluğu), çift tamamlama 400,
  ödeme akışı (tipsiz 400 / Nakit / geri alma), 404 durumları, silme.
- Raporlar: günlük, aralık (+hatalı tarih 400), kârlılık, müşteriler, saatlik, detaylı.
- Stok: ekle/güncelle/sil, hareket (çıkış, giriş+tutar→otomatik gider), geçersiz miktar 400, reçete kaydı.
- Kasa/POS: gider ekle/liste/sil, POS satışı, mutabakat, Z raporu (+tutarsız 400), kasa + aylık.
- Dışa aktarım: 4 CSV türü; yedek: liste/al/indir (+parametresiz 404); mesajlar; loglar.
- Kullanıcı: ilk kullanıcı admin, personel 403 kontrolü, mükerrer ad 400, hatalı şifre 401,
  şifre güncelleme, personel silme, **son admin silinemez 400**, çıkış sonrası çerez geçersiz.
- WhatsApp: `WA_DISABLE=1` modunda `disabled`; gerçek modda Edge algılanıp **QR üretildi**
  (`status:'qr'`, DataURL ~6.5 KB).
- Arayüz: tarayıcıda açılış, QR overlay, gün başlatma, QR modalı aç/kapat/rozet akışı doğrulandı;
  konsolda yalnız Tailwind CDN uyarısı (normal).

### Modüler refactor doğrulaması (2026-11-30)

Clean Code / katmanlı yapıya geçişten sonra:

- **Statik analiz:** `server.js` + `src/**` altındaki tüm dosyalar `node --check`'ten geçti.
- **Bağımlılık:** `npm install` (301 paket) — yalnızca `puppeteer` postinstall (Chromium indirme)
  atlandı; proje `puppeteer-core` + sistem tarayıcısı kullandığı için sorun değil.
- **Smoke test** (`WA_DISABLE=1`, geçici DB ile; gerçek `emanet.db` etkilenmedi): `/api/health`,
  `/api/ayarlar`, sipariş **ekle → aktif listele → tamamla** (reçete stok düşümü doğrulandı),
  `/api/rapor/gunluk`, `/api/stok`, `/api/whatsapp/status` (`disabled`) — tümü doğru yanıt verdi.
- **Davranış koruması:** frontend 17 parçaya *bitişik ve aynı sırada* bölündü; backend route
  gövdeleri orijinal `server.js`'ten *birebir* taşındı. Express montaj sırası (auth → guard →
  özellikler → health) korundu.

Bilinen sınırlar: WhatsApp mesajının gerçekten iletilmesi telefonla QR eşleşmesi gerektirir;
pdfmake/Tailwind CDN olduğu için ilk açılışta internet gerekir (sonrası service worker önbelleği).

---

## 11) SÜRÜM GEÇMİŞİ (özet)

| Sürüm | İçerik |
| :--- | :--- |
| v1.0-1.4 | Sipariş takibi, WhatsApp bildirimi, günlük rapor + PDF, ödeme takibi |
| v1.5 | Stok + reçete + fire + kritik stok uyarısı, mesaj/log kayıtları, kullanıcı/rol, yedekleme |
| v1.6 | Kasa/gider, kârlılık, detaylı rapor, CSV dışa aktarım, PWA |
| v1.6.2 | Ödeme tipi (Nakit/Kart) |
| v1.7 | POS Z raporu mutabakatı + siparişsiz POS satışları, stok aç/kapat butonu belirginleştirildi |
| v1.7+ (2026-11-30) | Gün içinde QR görünmüyordu → QR modalı eklendi; tam API test doğrulaması (75/75) |
| **v2.0-mimari (2026-11-30)** | **Clean Code / modüler refactor:** backend `server.js` (bootstrap) + `src/` (23 CommonJS modülü, katmanlı: config/utils/db/services/auth/whatsapp/routes); frontend `public/app.js` → `public/js/` (17 sıralı klasik script); `sw.js` cache v2. Dil ve özellikler korundu, davranış birebir; smoke test ile doğrulandı |

---

## 12) SUNUM / DEMO AKIŞI ÖNERİSİ

1. `baslat.bat` → tarayıcı açılır → (kayıtlı oturum varsa) "WA Bağlı", yoksa QR modalı/overlay.
2. Yeni sipariş ekle (ad + 10 hane telefon + ürün) → "Fırındaki Siparişler"de görünür.
3. "FIRINDAN ÇIKTI" → adet gir → WhatsApp mesajı gider (bağlıysa) + stok düşer.
4. Ödeme butonu → Nakit/Kart işaretle.
5. Günlük Rapor sekmesi → ciro/adet → **PDF indir**.
6. Stok sekmesi → düşük stok rozetleri + hareket geçmişi.
7. Kasa → gider ekle, POS Z mutabakatı göster.
8. Kârlılık → brüt/net kâr dökümü.
9. Ayarlar ⚙️ → ürün/fiyat düzenleme; WA rozeti → QR modalı demosu.

---

*Bu dosya kodla birlikte güncellenmelidir: yeni uç/sekme/kolon eklenince ilgili bölüm işlenir.*
