'use strict';
// ornek/ornek.eyp ve src/ornek.js dosyalarını yeniden üretir. Google Chrome ve openssl gerekir.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { zipYaz, paketUret } = require('./paket.js');

const kok = path.join(__dirname, '..');
const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'eyp-'));
const g = (ad) => path.join(gecici, ad);

function pdf(baslik, govde) {
  fs.writeFileSync(g('a.html'), `<!doctype html><meta charset="utf-8"><title>${baslik}</title><style>body{font:12pt/1.6 serif;margin:2cm}h3{text-align:center}</style>${govde}`);
  execFileSync(process.env.CHROME || 'google-chrome', ['--headless', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${g('a.pdf')}`, `file://${g('a.html')}`], { stdio: 'ignore' });
  return fs.readFileSync(g('a.pdf'));
}

execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '3650', '-utf8', '-subj', '/CN=Deniz Örnek (deneme sertifikası)', '-keyout', g('k.pem'), '-out', g('c.pem')], { stdio: 'ignore' });
const imzala = (veri) => {
  fs.writeFileSync(g('veri'), veri);
  execFileSync('openssl', ['cms', '-sign', '-binary', '-md', 'sha256', '-signer', g('c.pem'), '-inkey', g('k.pem'), '-in', g('veri'), '-outform', 'DER', '-out', g('imza')]);
  return fs.readFileSync(g('imza'));
};

const ustYazi = pdf('Üst yazı (örnek)', '<h3>T.C.<br>ÖRNEK BELEDİYESİ</h3><p>Sayı: E-00000000-000-34 &nbsp; 06.04.2026<br>Konu: Bahar şenliği hazırlıkları</p><p>Bu yazı yalnızca <b>EYP Aç</b> aracını denemek için üretilmiş hayali bir belgedir.</p><p>Bahar şenliği 23 Mayıs günü şehir parkında yapılacaktır. Ekteki programa göre hazırlık yapılmasını rica ederim.</p><p style="text-align:right">Deniz Örnek<br>Belediye Başkan Yardımcısı</p>');
const ek = pdf('Şenlik programı (örnek)', '<h3>Şenlik programı (örnek)</h3><p>10.00 Açılış<br>11.00 Halk oyunları<br>14.00 Uçurtma etkinliği</p>');

const paket = zipYaz(paketUret({ ustYazi, ek, imzala }));
fs.writeFileSync(path.join(kok, 'ornek', 'ornek.eyp'), paket);
fs.writeFileSync(path.join(kok, 'src', 'ornek.js'), `'use strict';\n// tools/ornek-uret.js tarafından üretildi: hayali bir örnek paket.\n(globalThis.EypAc ||= {}).ORNEK = '${paket.toString('base64')}';\n`);
fs.copyFileSync(g('imza'), path.join(kok, 'ornek', 'deneme.imz'));
fs.rmSync(gecici, { recursive: true });
