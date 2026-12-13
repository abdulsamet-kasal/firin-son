// ─────────────────────────────────────────────────────────────────────
// src/app.js — Express uygulaması kurulumu ve yönlendirici montajı
// Orta yazılım sırası ÖNEMLİDİR: önce kimlik uçları (auth-durum/login/
// auth-cikis) açık bırakılır, ardından /api guard'ı gelir; guard'dan
// sonra tüm özellik yönlendiricileri korunur. Statik dosyalar public/
// altından sunulur. Sağlık ucu da guard'ın ardından gelir (korunur).
// ─────────────────────────────────────────────────────────────────────
const express = require('express');
const fs = require('fs');
const path = require('path');
const { ROOT } = require('./config');
const { apiGuard } = require('./auth');

const authRouter = require('./auth/routes');
const whatsappRouter = require('./whatsapp/routes');
const ordersRouter = require('./routes/orders');
const settingsRouter = require('./routes/settings');
const inventoryRouter = require('./routes/inventory');
const cashierRouter = require('./routes/cashier');
const reportsRouter = require('./routes/reports');
const adminRouter = require('./routes/admin');

const app = express();
app.disable('x-powered-by');

app.use(express.json());
// Ekranları açılışta bir kez birleştir. Form dinleyicileri çalışmadan önce
// bütün HTML hazır olur. Şablon değiştiğinde sunucuyu yeniden başlat.
const sayfa = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8')
  .replace(/<!-- ekran: ([a-z-]+) -->/g, (_, ad) =>
    fs.readFileSync(path.join(ROOT, 'views', ad + '.html'), 'utf8'));
app.get(['/', '/index.html'], (req, res) => res.send(sayfa));
// PDF motorunu ve Türkçe karakterleri destekleyen yazı tiplerini yerel sun.
for (const file of ['pdfmake.min.js', 'vfs_fonts.js']) {
  app.get('/pdf/' + file, (req, res) => res.sendFile(require.resolve('pdfmake/build/' + file)));
}
app.use(express.static(path.join(ROOT, 'public')));

// 1) Kimlik uçları guard'dan ÖNCE (herkese açık)
app.use('/api', authRouter);

// 2) Bundan sonraki tüm /api uçları korumalıdır
app.use('/api', apiGuard);

// 3) Özellik yönlendiricileri
app.use('/api', whatsappRouter);
app.use('/api', ordersRouter);
app.use('/api', settingsRouter);
app.use('/api', inventoryRouter);
app.use('/api', cashierRouter);
app.use('/api', reportsRouter);
app.use('/api', adminRouter);

// 4) Sağlık kontrolü (guard sonrası → korumalı)
app.get('/api/health', (req, res) => {
  res.json({ ok: true, zaman: new Date().toISOString() });
});

module.exports = app;
