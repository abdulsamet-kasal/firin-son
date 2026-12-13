// ─────────────────────────────────────────────────────────────────────
// Genel yardımcılar
// escapeHtml/escapeJs, ürün emojisi, sipariş tutarı, telefon/para/miktar biçimlendirme.
// Klasik <script> olarak,
// index.html içinde bu sırayla yüklenir; tüm modüller global kapsamı paylaşır.
// ─────────────────────────────────────────────────────────────────────

// ─── YARDIMCI FONKSİYONLAR ──────────────────────────────────────────
function escapeHtml(t) {
  const d = document.createElement('div');
  d.appendChild(document.createTextNode(t == null ? '' : String(t)));
  return d.innerHTML;
}

function escapeJs(t) {
  return String(t == null ? '' : t)
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"')
    .replace(/</g, '\\x3C');
}

function getUrunEmoji(ad) {
  return urunEmoji[ad] || '📦';
}

// Bir siparişin tutarı: tamamlanma anındaki birim fiyat (yoksa ürünün güncel fiyatı)
function siparisTutar(s) {
  const bf = (typeof s.birim_fiyat === 'number') ? s.birim_fiyat : urunBirimFiyat(s.urun_turu);
  return (s.adet || 0) * bf;
}

function formatTelefon(t) {
  if (!t || t.length !== 10) return t;
  return `${t.substring(0,3)} ${t.substring(3,6)} ${t.substring(6,8)} ${t.substring(8,10)}`;
}

// ─── PARA BİÇİMLENDİRME ─────────────────────────────────────────────
function fmtPara(n) {
  const v = Number(n) || 0;
  return v.toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' ₺';
}

// Miktar biçimlendirme (uzun ondalıkları gizler)
function fmtMiktar(n) {
  return (Number(n) || 0).toLocaleString('tr-TR', { maximumFractionDigits: 3 });
}

