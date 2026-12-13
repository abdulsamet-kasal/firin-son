// ─────────────────────────────────────────────────────────────────────
// src/config/defaults.js — varsayılan katalog ve ayar tanımları
// İlk kurulumda (yalnızca ilgili tablolar/ayarlar boşken) yüklenen
// ürünler, stok malzemeleri, reçeteler ve varsayılan ayarlar. Gerçek
// kullanıcı verisi varsa bunlar devreye girmez.
// ─────────────────────────────────────────────────────────────────────
const BIRIM_FIYAT_VARSAYILAN = 15;

const VARSAYILAN_URUNLER = [
  { ad: 'Lahmacun', ikon: '🥙', fiyat: 15 },
  { ad: 'Kıymalı Pide', ikon: '🫓', fiyat: 15 },
  { ad: 'Kaşarlı Pide', ikon: '🧀', fiyat: 15 },
  { ad: 'Karışık Pide', ikon: '🍕', fiyat: 15 },
  { ad: 'Diğer', ikon: '📦', fiyat: 15 }
];

// ── Varsayılan stok malzemeleri (ad, birim, kritik seviye)
// Miktarlar 0 başlar; gerçek stok arayüzdeki "+ Giriş" ile girilir.
const VARSAYILAN_MALZEMELER = [
  { ad: 'Un', birim: 'kg', kritik: 10 },
  { ad: 'Maya', birim: 'kg', kritik: 0.5 },
  { ad: 'Tuz', birim: 'kg', kritik: 1 },
  { ad: 'Şeker', birim: 'kg', kritik: 0.5 },
  { ad: 'Su', birim: 'L', kritik: 5 },
  { ad: 'Sıvı yağ', birim: 'L', kritik: 2 },
  { ad: 'Kıyma', birim: 'kg', kritik: 3 },
  { ad: 'Soğan', birim: 'kg', kritik: 2 },
  { ad: 'Domates', birim: 'kg', kritik: 2 },
  { ad: 'Yeşil biber', birim: 'kg', kritik: 1 },
  { ad: 'Salça', birim: 'kg', kritik: 1 },
  { ad: 'Maydanoz', birim: 'demet', kritik: 3 },
  { ad: 'Kaşar peyniri', birim: 'kg', kritik: 2 },
  { ad: 'Sucuk', birim: 'kg', kritik: 1 },
  { ad: 'Tereyağı', birim: 'kg', kritik: 1 },
  { ad: 'Baharat', birim: 'kg', kritik: 0.5 }
];

// ── Varsayılan reçeteler: 1 adet ürün başına malzeme miktarı (kg / L / demet)
// Kaynak: yaygın ev/fırın tarifleri (lahmacun iç harcı ~%50 kıyma; 1 kg kıyma ≈ 20 pide).
const VARSAYILAN_RECETELER = {
  'Lahmacun': [
    { ad: 'Un', miktar: 0.045 }, { ad: 'Maya', miktar: 0.001 }, { ad: 'Tuz', miktar: 0.001 },
    { ad: 'Şeker', miktar: 0.0005 }, { ad: 'Su', miktar: 0.03 }, { ad: 'Sıvı yağ', miktar: 0.004 },
    { ad: 'Kıyma', miktar: 0.033 }, { ad: 'Soğan', miktar: 0.01 }, { ad: 'Domates', miktar: 0.017 },
    { ad: 'Yeşil biber', miktar: 0.005 }, { ad: 'Salça', miktar: 0.003 }, { ad: 'Maydanoz', miktar: 0.07 },
    { ad: 'Baharat', miktar: 0.001 }
  ],
  'Kıymalı Pide': [
    { ad: 'Un', miktar: 0.14 }, { ad: 'Maya', miktar: 0.003 }, { ad: 'Tuz', miktar: 0.0025 },
    { ad: 'Şeker', miktar: 0.001 }, { ad: 'Su', miktar: 0.085 }, { ad: 'Sıvı yağ', miktar: 0.006 },
    { ad: 'Kıyma', miktar: 0.05 }, { ad: 'Soğan', miktar: 0.02 }, { ad: 'Domates', miktar: 0.025 },
    { ad: 'Yeşil biber', miktar: 0.015 }, { ad: 'Salça', miktar: 0.005 }, { ad: 'Baharat', miktar: 0.001 }
  ],
  'Kaşarlı Pide': [
    { ad: 'Un', miktar: 0.14 }, { ad: 'Maya', miktar: 0.003 }, { ad: 'Tuz', miktar: 0.0025 },
    { ad: 'Şeker', miktar: 0.001 }, { ad: 'Su', miktar: 0.085 }, { ad: 'Sıvı yağ', miktar: 0.006 },
    { ad: 'Kaşar peyniri', miktar: 0.08 }, { ad: 'Tereyağı', miktar: 0.005 }
  ],
  'Karışık Pide': [
    { ad: 'Un', miktar: 0.14 }, { ad: 'Maya', miktar: 0.003 }, { ad: 'Tuz', miktar: 0.0025 },
    { ad: 'Şeker', miktar: 0.001 }, { ad: 'Su', miktar: 0.085 }, { ad: 'Sıvı yağ', miktar: 0.006 },
    { ad: 'Kıyma', miktar: 0.035 }, { ad: 'Kaşar peyniri', miktar: 0.04 }, { ad: 'Sucuk', miktar: 0.02 },
    { ad: 'Domates', miktar: 0.015 }, { ad: 'Yeşil biber', miktar: 0.01 }, { ad: 'Salça', miktar: 0.004 },
    { ad: 'Baharat', miktar: 0.001 }
  ]
};

// ── İlk açılışta ayarlar tablosuna yazılan varsayılan anahtar/değerler
const VARSAYILAN_AYARLAR = {
  birim_fiyat: String(BIRIM_FIYAT_VARSAYILAN),
  urunler: JSON.stringify(VARSAYILAN_URUNLER),
  isletme_adi: 'Fırın',
  sahip_telefon: '',
  kritik_uyari: '1',
  stok_aktif: '1',
  oto_cevap: '1',
  hazirlik_dk: '15',
  mesaj_sablonu: 'Sayın {musteri}, getirmiş olduğunuz iç malzeme ile hazırlanan {adet} adet {urun} fırınımızdan taze çıkmıştır, hazırdır. Toplam hamur ve işçilik bedeli {tutar} TL\'dir. Ödeyip teslim alabilirsiniz. Afiyet olsun! 🔥'
};

module.exports = {
  BIRIM_FIYAT_VARSAYILAN,
  VARSAYILAN_URUNLER,
  VARSAYILAN_MALZEMELER,
  VARSAYILAN_RECETELER,
  VARSAYILAN_AYARLAR
};
