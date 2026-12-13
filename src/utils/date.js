// ─────────────────────────────────────────────────────────────────────
// src/utils/date.js — tarih yardımcıları
// Yerel takvim tarihi üretimi ve sorgu parametrelerinden güvenli tarih
// aralığı çıkarma (geçersiz/eksikse içinde bulunulan ay varsayılır).
// ─────────────────────────────────────────────────────────────────────
function getLocalDateString(d = new Date()) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Sorgu parametrelerinden tarih aralığı çıkar (yoksa içinde bulunulan ay)
function tarihAraligi(q) {
  const gecerli = (t) => /^\d{4}-\d{2}-\d{2}$/.test(t || '');
  let baslangic = (q || {}).baslangic;
  let bitis = (q || {}).bitis;
  if (!gecerli(baslangic) || !gecerli(bitis)) {
    const bugun = getLocalDateString();
    baslangic = bugun.slice(0, 8) + '01';
    bitis = bugun;
  }
  if (baslangic > bitis) [baslangic, bitis] = [bitis, baslangic];
  return { baslangic, bitis };
}

module.exports = { getLocalDateString, tarihAraligi };
