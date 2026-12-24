# EYP Aç

Resmi yazışma paketlerini (`.eyp`, e-Yazışma Paketi) ve KEP iletilerini (`.eml`) tarayıcıda açar.
Kurulum, üyelik ve sunucu yok: dosya bilgisayarınızdan çıkmaz.

**[Hemen kullan](https://z00mggwp.github.io/eyp-ac/)** · [örnek yazıyla dene](https://z00mggwp.github.io/eyp-ac/#ornek)

![Örnek bir yazının açılmış hali](docs/ekran.png)

## Ne gösterir

- Konu, sayı, tarih, oluşturan, gizlilik derecesi, dağıtım listesi, ilgiler
- Üst yazıyı (PDF) sayfanın içinde; ekleri indirilebilir olarak
- **Bütünlük kontrolü:** paketteki özet dosyalarına (PaketOzeti, NihaiOzet, ParafOzeti) göre her dosyayı yeniden hesaplar; değişen, silinen ve sonradan eklenen dosyaları söyler
- İmza dosyasındaki sertifika adını ve imzanın bu pakete ait olup olmadığını
- KEP iletisinin içindeki `.eyp` paketini (imzalı `smime.p7m` sarılı olsa da)

## Ne yapmaz

**Elektronik imzayı doğrulamaz.** İmzanın matematiksel geçerliliği, sertifika zinciri, iptal durumu ve
zaman damgası denetlenmez. "Özetlerle uyuşuyor" demek, belgenin gerçek olduğunu kanıtlamaz: baştan
sahte bir paket de kendi içinde tutarlı olabilir. Resmi işlemde kurumun doğrulama adresini kullanın.

Şifreli paketler (`.eyps`) açılmaz.

## Çevrimdışı kullanım

Depoyu indirip `index.html` dosyasını tarayıcıda açmanız yeterli. Sayfanın ağ erişimi içerik güvenlik
politikasıyla (CSP) kapalıdır.

## Geliştirme

Bağımlılık yoktur. Node 22 ve üstü ile:

```sh
npm test
node tools/ornek-uret.js   # örnek paketi yeniden üretir (Google Chrome ve openssl ister)
```

Okuyucu, e-Yazışma paketinin 1.x ve 2.x sürümleriyle, açık kaynak kütüphanelerin ürettiği örnek paketler üzerinde denendi.
Gerçek bir pakette sorun görürseniz bir issue açın; **paketin kendisini yüklemeyin**, hata iletisini ve
paketteki dosya adlarını yazmak yeterli (bkz. [CONTRIBUTING.md](CONTRIBUTING.md)).

## Benzer araçlar

- [Evrak](https://github.com/symbuzzer/Evrak): Android için EYP, UDF ve ofis dosyası görüntüleyici
- [uyap-eyp-goruntuleyici](https://github.com/mustafayildiran/uyap-eyp-goruntuleyici): UYAP Avukat Portal için tarayıcı eklentisi

## Lisans

MIT
