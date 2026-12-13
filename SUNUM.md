# Fırın takip sistemi • Tahtada anlatım rehberi

## Üç dakikalık prova

1. **sunum.bat** dosyasına çift tıkla. Konsol açık kalsın. Tarayıcı açılmazsa http://127.0.0.1:3100 adresine git. HTML dosyasını doğrudan açma. Express ekranları birleştiriyor.
2. **Günü Başlat** düğmesine bas. Müşteri için Prova, telefon için 5000000000 gir. Ürün seç ve kaydet. Bu aşamada müşterinin getirdiği harçtan kaç adet çıkacağı henüz bilinmiyor.
3. Aktif kartta 3 adet gir. Tutarı göster, siparişi tamamla. Fırından çıkanlar listesinde Nakit seç. Manuel WhatsApp bağlantısına tıklama.
4. Raporda satışı, stokta malzeme çıkışını ve kasada nakit tahsilatı göster. Kârlılık sekmesinden detaylı PDF indir. Gün sonunda raporu almak için günü kapat.
5. Sunucuyu Ctrl+C ile kapat. Prova kayıtları sunum-verisi içinde kalır. Aynı gün tekrar açarsan önceki tutarlar da görünür. Normal çalıştırma için baslat.bat gerçek verileri kullanır.

## Tek bir siparişi kodda izle

“Tarayıcı formu gösteriyor. Express isteği karşılıyor ve ürünün geçerli olup olmadığını kontrol ediyor. SQLite siparişi saklıyor. Ürün çıkınca gerçek adedi giriyorum. Siparişin tamamlanmasıyla ödemenin alınmasını ayrı takip ediyorum.”

| Adım | VS Code'da Ctrl+P ile aç | Ctrl+F ile bul |
|---|---|---|
| Veritabanını hazırla, HTTP sunucusunu aç | server.js | initDatabase |
| Ekranları birleştir ve API isteklerini yönlendir | src/app.js | sayfa, apiGuard, ordersRouter |
| Müşteri bilgilerini al | views/siparis.html | siparis-form |
| Sayfayı yenilemeden JSON gönder | public/js/06-form.js | preventDefault, apiFetch |
| Bilgileri doğrula ve kaydet | src/routes/orders.js | INSERT INTO siparisler |
| Kartları çiz ve fiyatı önizle | public/js/07-siparisler.js | fiyatGuncelle, siparisiTamamla |
| Fiyatı kaydet, stoku güncelle | src/routes/orders.js | /siparis/:id/tamamla |
| Reçete miktarını adetle çarp | src/services/inventory.js | receteDus |
| Nakit veya kart ödemesi al | src/routes/orders.js | /siparis/:id/odeme |

## Hoca sorarsa

**Neden hem tarayıcıda hem sunucuda kontrol var?** Tarayıcı kullanıcıya hemen bilgi verir. API doğrudan çağrılabildiği için sunucu isim uzunluğunu, 10 haneli telefonu ve ürün listesini yeniden kontrol eder.

**İki kere tamamlarsam ne olur?** Sunucu yalnızca Fırında durumunu kabul eder. İkinci isteği stok düşümünden önce reddeder.

**Fiyat değişirse eski satış etkilenir mi?** Tamamlama anındaki birim fiyat siparişe yazılır. Detaylı raporda malzeme maliyeti güncel reçete ve maliyetlerden hesaplandığı için eski dönemin tahmini kârı değişebilir.

**Veri nerede?** src/db/schema.js tabloları hazırlar. src/db/index.js içindeki sql.js, SQLite veritabanını bellekte çalıştırır. saveDatabase veriyi emanet.db dosyasına yazar. src/services/backup.js günlük yedeği yönetir.

**Modüller nasıl haberleşiyor?** Sunucuda CommonJS ile require ve module.exports kullanılır. Tarayıcıdaki 17 klasik script ortak kapsamı paylaşır. public/index.html yükleme sırasını belirler. 01-durum ortak değişkenleri tanımlar, 17-baslangic ilk yüklemeyi yönetir.

**Yetki nerede kontrol ediliyor?** src/auth/index.js içindeki apiGuard oturumu kontrol eder. rolGerekli yönetici işlemlerini sınırlar. Boş kurulumda hesap veya parola tanımlanana kadar giriş ekranı atlanabilir.

**İnternet kesilirse?** Node sunucusu açıkken arayüz, kayıt, kasa ve PDF aynı bilgisayarda çalışır. WhatsApp internet ve bağlı hesap ister. Sunum modunda otomatik gönderim kapalıdır. public/sw.js statik dosyaları önbelleğe alır. API için çalışan sunucu gerekir.

## Diğer özellikler

| Konu | Tarayıcıda public/js | Sunucuda src |
|---|---|---|
| Giriş, ayarlar ve kullanıcılar | 02, 04, 15 | auth/routes.js, routes/settings.js, routes/admin.js |
| WhatsApp ve masaüstü bildirimi | 03, 16 | whatsapp/index.js, whatsapp/routes.js |
| Gün ve sekmeler, yardımcılar | 05, 09 | Günün açık olması tarayıcıda localStorage ile saklanır |
| Stok ve reçete | 10, 11 | routes/inventory.js, services/inventory.js |
| Kasa, gider, POS | 12 | routes/cashier.js |
| Rapor, kârlılık, PDF ve CSV | 08, 13, 14 | routes/reports.js, services/reports.js |

## Testi göstermek için

- PowerShell'de proje klasöründe **npm.cmd test** API ve dosya kontrollerini çalıştırır. 3999 portu boş olmalı.
- **node test/ekran.cjs** Edge ile örnek sipariş, nakit ödeme, sekmeler, ayarlar ve iki PDF indirmesini dener. İndirilen dosyaların PDF imzasını kontrol eder.
- İki test de geçici veritabanı kullanır. WhatsApp üzerinden gerçek mesaj göndermez.
- HTML değişirse sunucuyu yeniden başlat. Yeni Tailwind sınıfı eklediysen önce **npm.cmd run stil** çalıştır. public/stil.css otomatik üretilir.
