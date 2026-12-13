// ─────────────────────────────────────────────────────────────────────
// src/utils/format.js — sayı/metin biçimlendirme yardımcıları
// Kayan nokta gürültüsünü gideren yuvarlama, {anahtar} şablon doldurma
// ve CSV hücre güvenliği (tırnak kaçışı).
// ─────────────────────────────────────────────────────────────────────

// Miktarları 3 ondalığa yuvarla (kayan nokta gürültüsünü engeller)
function yuvarla(n) {
  return Math.round((Number(n) || 0) * 1000) / 1000;
}

// Şablon doldurucu: {anahtar} yer tutucularını verilerle değiştirir
function sablonDoldur(sablon, veri) {
  return String(sablon || '').replace(/\{(\w+)\}/g, (m, k) =>
    veri[k] !== undefined && veri[k] !== null ? String(veri[k]) : m);
}

// CSV hücresi: değeri çift tırnağa sarar ve iç tırnakları kaçırır
function csvHucre(deger) {
  const s = deger === null || deger === undefined ? '' : String(deger);
  return '"' + s.replace(/"/g, '""') + '"';
}

module.exports = { yuvarla, sablonDoldur, csvHucre };
