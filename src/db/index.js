// ─────────────────────────────────────────────────────────────────────
// src/db/index.js — sql.js (SQLite WASM) veritabanı erişim katmanı
// Bellek içi tek `db` örneğini tutar. Diğer modüller getDb()/setDb() ve
// parametreli sorgu yardımcıları (queryAll/queryOne/runSql) üzerinden
// erişir; her yazımda ve periyodik olarak diske (emanet.db) senkronlar.
// Tüm sorgular bind ile parametrelenir (SQL enjeksiyonuna kapalı).
// ─────────────────────────────────────────────────────────────────────
const fs = require('fs');
const { DB_PATH } = require('../config');

let db = null;
let saveInterval = null;

function getDb() { return db; }
function setDb(instance) { db = instance; }

function saveDatabase() {
  try {
    const data = db.export();
    fs.writeFileSync(DB_PATH, Buffer.from(data));
  } catch (err) {
    console.error('DB kaydetme hatası:', err);
  }
}

function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length > 0) stmt.bind(params);
  const results = [];
  while (stmt.step()) results.push(stmt.getAsObject());
  stmt.free();
  return results;
}

function queryOne(sql, params = []) {
  const results = queryAll(sql, params);
  return results.length > 0 ? results[0] : null;
}

function runSql(sql, params = []) {
  if (params.length > 0) {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    stmt.step();
    stmt.free();
  } else {
    db.run(sql);
  }
  saveDatabase();
}

// Her `ms` milisaniyede bir diske yaz (varsayılan 10 sn)
function startAutoSave(ms = 10000) {
  if (saveInterval) clearInterval(saveInterval);
  saveInterval = setInterval(saveDatabase, ms);
}

function stopAutoSave() {
  if (saveInterval) { clearInterval(saveInterval); saveInterval = null; }
}

module.exports = { getDb, setDb, saveDatabase, queryAll, queryOne, runSql, startAutoSave, stopAutoSave };
