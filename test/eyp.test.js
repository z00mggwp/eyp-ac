'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { zipOku } = require('../src/zip.js');
const { xmlOku, yazi } = require('../src/xml.js');
const { emlOku } = require('../src/eml.js');
const { eypOku, butunluk } = require('../src/eyp.js');
const { imzalariOku } = require('../src/der.js');
const { zipYaz, paketUret } = require('../tools/paket.js');

const oku = (d) => new Uint8Array(zipYaz(d));
const ornek = new Uint8Array(fs.readFileSync(path.join(__dirname, '..', 'ornek', 'ornek.eyp')));

test('üstveri, dağıtım, ekler ve ilgiler okunur', async () => {
  const p = await eypOku(oku(paketUret()));
  assert.equal(p.konu, 'Bahar şenliği hazırlıkları (örnek)');
  assert.equal(p.sayi, 'E-00000000-000-34');
  assert.equal(p.guvenlik, 'Yok');
  assert.equal(p.olusturan, 'Örnek Belediyesi');
  assert.deepEqual(p.dagitim.map((d) => [d.tur, d.ivedilik]), [['Gereği', 'Günlü'], ['Bilgi', 'Normal']]);
  assert.equal(p.ekler[0].ad, 'Şenlik programı');
  assert.equal(p.ekDosyalari[0].ad, 'program.pdf');
  assert.equal(p.ilgiler[0].etiket, 'a');
  assert.equal(p.imzaBilgisi[0].ad, 'Deniz Örnek');
  assert.equal(p.ustYazi.ad, 'ustyazi.pdf');
});

test('yüzde kodlu Türkçe ek adı üstverideki adla eşleşir', async () => {
  const d = paketUret();
  d['Ustveri/Ustveri.xml'] = d['Ustveri/Ustveri.xml'].replace('program.pdf', 'şenlik programı.pdf');
  d[`Ekler/${encodeURIComponent('şenlik programı.pdf')}`] = d['Ekler/program.pdf'];
  delete d['Ekler/program.pdf'];
  const p = await eypOku(oku(d));
  assert.equal(p.ekDosyalari[0].ad, p.ekler[0].dosyaAdi);
});

test('dokunulmamış paket özetlerle uyuşur', async () => {
  assert.equal(butunluk(await eypOku(oku(paketUret()))), 'uyuyor');
});

test('değiştirilmiş üst yazı yakalanır', async () => {
  const d = paketUret();
  d['UstYazi/ustyazi.pdf'] = '%PDF-1.4 degisti';
  const p = await eypOku(oku(d));
  assert.equal(butunluk(p), 'uymuyor');
  assert.equal(p.kontroller[0].satirlar.find((s) => s.uri === '/UstYazi/ustyazi.pdf').durum, 'farkli');
});

test('sonradan eklenen ek ve silinen ek yakalanır', async () => {
  const fazla = paketUret();
  fazla['Ekler/gizlice.pdf'] = '%PDF-1.4 x';
  const p = await eypOku(oku(fazla));
  assert.deepEqual(p.fazladan, ['Ekler/gizlice.pdf']);
  assert.equal(butunluk(p), 'uymuyor');

  const eksik = paketUret();
  delete eksik['Ekler/program.pdf'];
  assert.equal(butunluk(await eypOku(oku(eksik))), 'uymuyor');
});

test('özet dosyası olmayan paket "uyuyor" sayılmaz', async () => {
  const d = paketUret();
  delete d['PaketOzeti/PaketOzeti.xml'];
  delete d['NihaiOzet/NihaiOzet.xml'];
  assert.equal(butunluk(await eypOku(oku(d))), 'eksik');
});

test('imzacı adı okunur ve imza paket özetine bağlanır', async () => {
  const p = await eypOku(ornek);
  assert.equal(butunluk(p), 'uyuyor');
  assert.equal(p.imzalar[0].imzacilar[0].ad, 'Deniz Örnek (deneme sertifikası)');
  assert.equal(p.imzalar[0].imzacilar[0].bagli, true);
});

test('başka pakete ait imza yakalanır', async () => {
  const imz = fs.readFileSync(path.join(__dirname, '..', 'ornek', 'deneme.imz'));
  const p = await eypOku(oku(paketUret({ imzala: () => imz })));
  assert.equal(p.imzalar[0].imzacilar[0].bagli, false);
  assert.equal(butunluk(p), 'uymuyor');
});

test('bozuk imza dosyası paketi okunmaz yapmaz', async () => {
  const p = await eypOku(oku(paketUret({ imzala: () => Buffer.from('abcd') })));
  assert.equal(p.imzalar[0].okunamadi, true);
  assert.throws(() => imzalariOku(new Uint8Array([0x30, 0x84, 0xff, 0xff, 0xff, 0xff])));
});

test('ZIP olmayan ya da e-Yazışma olmayan dosya anlaşılır hata verir', async () => {
  await assert.rejects(eypOku(new TextEncoder().encode('merhaba dünya, bu bir paket değil')), /ZIP/);
  await assert.rejects(eypOku(oku({ 'a.txt': 'a' })), /e-Yazışma paketi değil/);
  await assert.rejects(zipOku(oku(paketUret()).slice(0, 500)), /ZIP/);
});

test('XML: ön ekler atılır, karakterler çözülür', () => {
  const k = xmlOku('\uFEFF<?xml version="1.0"?><a:K xmlns:a="x"><a:Ad>A &amp; B &#350;</a:Ad></a:K>');
  assert.equal(k.ad, 'K');
  assert.equal(yazi(k, 'Ad'), 'A & B Ş');
});

test('KEP iletisinden .eyp eki çıkarılır', () => {
  const paket = Buffer.from(ornek);
  const eml = [
    'Subject: =?UTF-8?B?S0VQIMWfZW5sacSfaQ==?=',
    'From: ornek@hs01.kep.tr',
    'Content-Type: multipart/signed; boundary="dis"; protocol="application/pkcs7-signature"',
    '',
    '--dis',
    'Content-Type: multipart/mixed; boundary=ic',
    '',
    '--ic',
    'Content-Type: text/plain; charset=utf-8',
    '',
    'Merhaba',
    '--ic',
    'Content-Type: application/octet-stream',
    'Content-Transfer-Encoding: base64',
    "Content-Disposition: attachment; filename*0*=UTF-8''yaz%C4%B1;",
    ' filename*1=".eyp"',
    '',
    paket.toString('base64').replace(/.{76}/g, '$&\r\n'),
    '--ic--',
    '--dis',
    'Content-Type: application/pkcs7-signature; name=smime.p7s',
    '',
    'x',
    '--dis--',
    '',
  ].join('\r\n');
  const ileti = emlOku(new TextEncoder().encode(eml));
  assert.equal(ileti.konu, 'KEP şenliği');
  assert.equal(ileti.ekler[0].ad, 'yazı.eyp');
  assert.deepEqual(Buffer.from(ileti.ekler[0].veri), paket);
});

test('sarılı imzalı ileti (smime.p7m) açılır', () => {
  const p7 = fs.readFileSync(path.join(__dirname, 'sarili.p7m'));
  const eml = `Subject: x\r\nContent-Type: application/pkcs7-mime; smime-type=signed-data; name=smime.p7m\r\nContent-Transfer-Encoding: base64\r\n\r\n${p7.toString('base64')}\r\n`;
  const [ek] = emlOku(new TextEncoder().encode(eml)).ekler;
  assert.equal(ek.ad, 'a.eyp');
  assert.deepEqual(Buffer.from(ek.veri), Buffer.from(ornek));
});
