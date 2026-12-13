// ─────────────────────────────────────────────────────────────────────
// Paylaşılan durum ve sabitler
// Tüm modüllerin ortak kullandığı global değişkenler: API tabanı, ürün/fiyat listesi, gün-oturum ve yenileme durumu.
// Klasik <script> olarak,
// index.html içinde bu sırayla yüklenir; tüm modüller global kapsamı paylaşır.
// ─────────────────────────────────────────────────────────────────────

// ─── Emanet Lahmacun/Pide Takip Sistemi - Frontend ───────────────────

const API_BASE = '';
let BIRIM_FIYAT = 15;              // TL / adet (genel varsayılan / eski ayar)
let URUNLER = [
  { ad: 'Lahmacun', ikon: '🥙', fiyat: 15 },
  { ad: 'Kıymalı Pide', ikon: '🫓', fiyat: 15 },
  { ad: 'Kaşarlı Pide', ikon: '🧀', fiyat: 15 },
  { ad: 'Karışık Pide', ikon: '🍕', fiyat: 15 },
  { ad: 'Diğer', ikon: '📦', fiyat: 15 }
];
let urunEmoji = {};
let urunFiyatMap = {};             // ürün adı -> birim fiyat
let aktifUrunMap = {};             // sipariş id -> ürün adı (tutar hesabı için)

// ─── OTURUM / GÜN DURUMU ────────────────────────────────────────────
let sessionAktif = false;
let gunAktif = false;
let refreshTimer = null;
let oncekiAktifSayi = null;
let raporVerisi = null;
let raporModu = 'gunluk';
let audioCtx = null;

