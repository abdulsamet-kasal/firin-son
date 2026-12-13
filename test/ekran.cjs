// Yerel Edge ile boş veritabanında sunum provası. Mesaj göndermez.
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer');
const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'firin-ui-'));
Object.assign(process.env, { EMANET_DATA_DIR: temp, WA_DISABLE: '1', APP_PASSWORD: '' });
const app = require('../src/app');
const { initDatabase } = require('../src/db/schema');
const { stopAutoSave } = require('../src/db');

async function prova() {
  let browser, server;
  try {
    await initDatabase();
    require('../src/whatsapp').initWhatsApp();
    server = app.listen(0, '127.0.0.1');
    await require('node:events').once(server, 'listening');
    const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
    browser = await puppeteer.launch({headless:true, executablePath: fs.existsSync(edge) ? edge : undefined});
    const page = await browser.newPage();
    page.setDefaultTimeout(6500);
    const cdp = await page.createCDPSession();
    await cdp.send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:temp});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
    await page.goto('http://127.0.0.1:' + server.address().port, {waitUntil:'networkidle2'});
    await page.click('#btn-gun-baslat');
    await page.waitForSelector('#start-overlay',{hidden:true});
    await page.type('#musteri-adi','Prova');
    await page.type('#telefon','5000000000');
    await page.select('#urun-turu', await page.$eval('#urun-turu', el => el.options[1].value));
    await page.click('#btn-kaydet');
    await page.waitForSelector('#adet-1',{visible:true});
    await page.type('#adet-1','3');
    await page.click('button[onclick^="siparisiTamamla"]');
    await page.waitForSelector('button[onclick^="odemeAyarla"]',{visible:true});
    await page.waitForSelector('#card-1',{hidden:true});
    await page.click('button[onclick*="Nakit"]');
    await page.waitForSelector('button[onclick*="Bekliyor"]',{visible:true});
    console.log('Sipariş ve nakit ödeme tamam.');
    for (const tab of ['report','stok','kasa','karlilik','main']) {
      await page.click('#tab-'+tab);
      await page.waitForSelector('#panel-'+tab,{visible:true});
      console.log(tab);
      if (tab === 'report' || tab === 'karlilik') {
        const daily = tab === 'report';
        await page.click(daily ? 'button[onclick="pdfIndir()"]' : '#panel-karlilik button[onclick^="detayliPdf"]');
        const prefix = daily ? 'gun-sonu-' : 'detayli-';
        for (let i=0; i<60; i++) {
          await new Promise(resolve=>setTimeout(resolve,150));
          const file = fs.readdirSync(temp).find(f=>f.startsWith(prefix) && f.endsWith('.pdf'));
          if (file && fs.readFileSync(path.join(temp,file)).toString('ascii',0,5)==='%PDF-') {
            console.log(file);
            break;
          }
          if(i===59) throw Error('PDF eksik '+prefix+' '+errors);
        }
      }
    }
    await page.click('#btn-ayarlar');
    await page.waitForSelector('#settings-modal',{visible:true});
    await page.waitForNetworkIdle();
    if(errors.length) throw Error(errors.join(', '));
    console.log('Ekran provası başarılı.');
  } finally {
    await browser?.close();
    server?.close();
    stopAutoSave();
    fs.rmSync(temp,{recursive:true,force:true,maxRetries:3});
  }
}
prova().catch(e => {console.error(e); process.exitCode=1;});
