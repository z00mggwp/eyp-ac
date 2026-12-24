'use strict';
// Deneme amaçlı küçük bir e-Yazışma paketi üretir (testler ve örnek için). Resmi belge üretmez.
const { createHash } = require('node:crypto');
const { deflateRawSync, crc32 } = require('node:zlib');

function zipYaz(dosyalar) {
  const yerel = [];
  const merkez = [];
  let konum = 0;
  for (const [ad, icerik] of Object.entries(dosyalar)) {
    const veri = Buffer.from(icerik);
    const sikisik = deflateRawSync(veri);
    const adB = Buffer.from(ad);
    const ortak = Buffer.alloc(26);
    ortak.writeUInt16LE(20, 0);
    ortak.writeUInt16LE(0x800, 2);
    ortak.writeUInt16LE(8, 4);
    ortak.writeUInt16LE(0x21, 8); // 1980-01-01
    ortak.writeUInt32LE(crc32(veri), 10);
    ortak.writeUInt32LE(sikisik.length, 14);
    ortak.writeUInt32LE(veri.length, 18);
    ortak.writeUInt16LE(adB.length, 22);
    const y = Buffer.concat([Buffer.from('504b0304', 'hex'), ortak, adB, sikisik]);
    const m = Buffer.alloc(46);
    m.writeUInt32LE(0x02014b50, 0);
    m.writeUInt16LE(20, 4);
    ortak.copy(m, 6);
    m.writeUInt32LE(konum, 42);
    merkez.push(Buffer.concat([m, adB]));
    yerel.push(y);
    konum += y.length;
  }
  const md = Buffer.concat(merkez);
  const son = Buffer.alloc(22);
  son.writeUInt32LE(0x06054b50, 0);
  son.writeUInt16LE(merkez.length, 8);
  son.writeUInt16LE(merkez.length, 10);
  son.writeUInt32LE(md.length, 12);
  son.writeUInt32LE(konum, 16);
  return Buffer.concat([...yerel, md, son]);
}

const T = 'xmlns:t="urn:dpt:eyazisma:schema:xsd:Tipler-2"';
const kisi = (ad, soyad) => `<t:Kisi><t:IlkAdi>${ad}</t:IlkAdi><t:Soyadi>${soyad}</t:Soyadi></t:Kisi>`;
const kurum = (kkk, ad) => `<t:KurumKurulus><t:KKK>${kkk}</t:KKK><t:Adi>${ad}</t:Adi></t:KurumKurulus>`;

function bolumler(ustYazi, ek) {
  return {
    'Ustveri/Ustveri.xml': `<?xml version="1.0" encoding="utf-8"?>
<UstVeri ${T} xmlns="urn:dpt:eyazisma:schema:xsd:Ustveri-2">
  <t:BelgeId>00000000-0000-0000-0000-000000000001</t:BelgeId>
  <t:Konu>Bahar şenliği hazırlıkları (örnek)</t:Konu>
  <t:GuvenlikKodu>YOK</t:GuvenlikKodu>
  <t:Olusturan>${kurum('00000000000000', 'Örnek Belediyesi')}</t:Olusturan>
  <t:DagitimListesi>
    <t:Dagitim>${kurum('00000000000001', 'Örnek İlçe Milli Eğitim Müdürlüğü')}<t:Ivedilik>GNL</t:Ivedilik><t:DagitimTuru>GRG</t:DagitimTuru></t:Dagitim>
    <t:Dagitim>${kurum('00000000000002', 'Örnek Kaymakamlığı')}<t:Ivedilik>NRM</t:Ivedilik><t:DagitimTuru>BLG</t:DagitimTuru></t:Dagitim>
  </t:DagitimListesi>
  <t:Ekler><t:Ek><t:Id Value="00000000-0000-0000-0000-000000000002"/><t:Tur>DED</t:Tur><t:DosyaAdi>program.pdf</t:DosyaAdi><t:Ad>Şenlik programı</t:Ad><t:SiraNo>1</t:SiraNo></t:Ek></t:Ekler>
  <t:Ilgiler><t:Ilgi><t:BelgeNo>E-00000000-000-12</t:BelgeNo><t:Tarih>2026-03-02T00:00:00+03:00</t:Tarih><t:Etiket>a</t:Etiket><t:Ad>Okul müdürlüğünün yazısı</t:Ad></t:Ilgi></t:Ilgiler>
</UstVeri>`,
    'NihaiUstveri/NihaiUstveri.xml': `<?xml version="1.0" encoding="utf-8"?>
<NihaiUstVeri ${T} xmlns="urn:dpt:eyazisma:schema:xsd:NihaiUstveri-2">
  <t:Tarih>2026-04-06T11:20:00+03:00</t:Tarih>
  <t:BelgeNo>E-00000000-000-34</t:BelgeNo>
  <t:BelgeImzalar><t:Imza><t:Imzalayan>${kisi('Deniz', 'Örnek')}</t:Imzalayan><t:Makam>Belediye Başkan Yardımcısı</t:Makam><t:Tarih>2026-04-06T11:20:00+03:00</t:Tarih></t:Imza></t:BelgeImzalar>
</NihaiUstVeri>`,
    'UstYazi/ustyazi.pdf': ustYazi,
    'Ekler/program.pdf': ek,
  };
}

function ozet(kok, dosyalar) {
  const satirlar = Object.entries(dosyalar).map(([ad, veri]) =>
    `  <Reference URI="/${ad}" Type="http://eyazisma.dpt/bilesen#dahili"><DigestItem><DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha512"/><DigestValue>${createHash('sha512').update(veri).digest('base64')}</DigestValue></DigestItem></Reference>`);
  return `<?xml version="1.0" encoding="utf-8"?>\n<${kok} xmlns="urn:dpt:eyazisma:schema:xsd:${kok}-2">\n${satirlar.join('\n')}\n</${kok}>`;
}

// imzala(Buffer) -> DER (CMS). Verilmezse pakete imza dosyası konmaz.
function paketUret({ ustYazi = '%PDF-1.4 ornek', ek = '%PDF-1.4 ek', imzala } = {}) {
  const dosyalar = bolumler(ustYazi, ek);
  dosyalar['PaketOzeti/PaketOzeti.xml'] = ozet('PaketOzeti', dosyalar);
  if (imzala) dosyalar['Imzalar/ImzaCades.imz'] = imzala(Buffer.from(dosyalar['PaketOzeti/PaketOzeti.xml']));
  dosyalar['NihaiOzet/NihaiOzet.xml'] = ozet('NihaiOzet', dosyalar);
  return dosyalar;
}

module.exports = { zipYaz, paketUret };
