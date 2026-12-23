# Ajan Şehri 🏙️

[English](README.md) · **Türkçe**

Claude Code ajanlarının canlandığı 3D bir ofis. Claude Code'a bir iş yazıyorsun; asistan işi dağıtıyor, ilgili kişiler masasına koşuyor, geri kalanlar havuzda kalıyor.

![Ajan Şehri](docs/screenshot.jpg)

## Claude Code ile kur

Bunu Claude Code'a yapıştır, gerisini o yapar:

> Bu repoyu kur: https://github.com/birolisik/agent-city

Repoyu indirir, Node.js'i kontrol eder, şehirdeki sohbetten iş verebilmek isteyip istemediğini sorar ve şehri açar. Claude Code'un izleyeceği adımlar [CLAUDE.md](CLAUDE.md) dosyasında.

## Elle kur

[Node.js 18+](https://nodejs.org) ve kendi hesabınla [Claude Code](https://code.claude.com) gerekiyor. Başka bir şey kurmuyorsun.

1. Bu repoyu indir (**Code → Download ZIP**) ya da klonla.
2. Şehri aç: Windows'ta `start.bat` dosyasına çift tıkla ya da `node server.js` çalıştır. http://localhost:4747 adresinde açılır.
3. **Aynı klasörü** Claude Code'da aç, sorarsa klasöre güven ve bir iş yaz. Örneğin:

> Küçük bir kahveci için tek sayfalık web sitesi yapın. Tasarım, kod ve metin ekibi çalışsın.

Claude Code'dan ilk bilgi gelince üstteki rozet yeşile döner. Yeni dosyalar `work/` klasörüne gelir.

Claude Code yok mu? Rozete tıkla ya da http://localhost:4747/?demo adresini aç, ofisi simülasyon olarak izle.

## Ekip

| Departman | Kişiler |
|---|---|
| Yönetim | Alp Bey (CEO, havuzda), Elif (asistan, her şeyi o yönetiyor) |
| Yazılım | Burak, Deniz, Ayşe, Ceren, Emre |
| Tasarım | Selin, Kaan, Mert, İpek, Tuna |
| Pazarlama | Zeynep, Can, Nehir, Oğuz, Lara |

15 çalışanın her biri `.claude/agents/` klasöründe gerçek bir alt ajan. Ne yapacaklarını o dosyalardan değiştirebilirsin. Explore gibi başka ajanlar boştaki bir çalışanın yerine geçer.

## Nasıl çalışıyor

```
Claude Code ──hook──▶ server.js (127.0.0.1:4747) ──canlı akış──▶ tarayıcıdaki 3D şehir
```

- `CLAUDE.md`, ana oturuma Elif rolünü verir ve yalnız gereken kişileri çağırmasını söyler.
- `.claude/settings.json`, hook (Claude Code'un her adımda gönderdiği bildirim) olaylarını yerel sunucuya yollar. Şehir kapalıysa Claude Code çalışmaya devam eder.
- Yürüyüş, sohbet, tenis ve havuz simülasyondur. Kimin, hangi işte çalıştığı ve ne zaman bitirdiği Claude Code'dan gelir.

## Şehirdeki sohbetten iş ver

Bu özellik kapalı gelir. Açmak için:

1. [Claude Code komut satırını](https://code.claude.com/docs/en/setup) kur ve bir kez `claude auth login` ile giriş yap.
2. `node setup.mjs --chat on` çalıştır.
3. Şehri yenile, Alp Bey'e ya da Elif'e yaz. Cevap sohbette görünür. İşi durdurmak için `dur` yaz, özelliği kapatmak için `node setup.mjs --chat off` çalıştır.

Buradan başlayan işler normal bir Claude Code oturumundan daha kısıtlıdır:

- Yalnız `work/` klasöründe dosya oluşturup düzenler. Bu klasördeki diğer dosyaları okuyabilir.
- Komut çalıştıramaz, web sayfası açamaz, kişisel Claude Code ayarlarını ve bağlayıcılarını kullanamaz. Bunları isteyen işleri doğrudan Claude Code'a yaz.
- Aynı anda tek iş, en fazla 20 dakika çalışır.
- İşi yalnız şehrin kendi sayfası başlatabilir. Sayfa bu özelliği açamaz, yalnız `setup.mjs` açabilir.

## Hangi işi nereye yazmalı

| Şehirdeki sohbet | Bu klasörde açılmış Claude Code |
|---|---|
| Metin, logo (SVG), web sayfası, tasarım, plan: yalnız dosya yazılan işler | MP4 hazırlama, program kurma, test ya da başka komut çalıştırma |

Şehirdeki sohbette komutlar bilerek kilitli, çünkü oradaki işler sana izin sormadan yürür. Claude Code'da kendi izin ayarların geçerlidir ve ekip yine şehirde görünür.

### İsteğe bağlı: video hazırlama

Ekip, şehirdeki sohbetten kısa bir animasyon sahnesini HTML dosyası olarak yazabilir. Örneğin: "work/mini-video içine 2 saniyelik bir HyperFrames girişi hazırla". Bunu MP4'e çevirmek için şunlar da gerekir:

- [Node.js 22.19+](https://nodejs.org)
- [FFmpeg](https://ffmpeg.org/download.html)
- [HyperFrames](https://github.com/heygen-com/hyperframes): bu repoya dahil olmayan, ayrı bir açık kaynak araç

Sonra bu klasörü Claude Code'da aç ve şunu yaz:

> work/mini-video içindeki HyperFrames videosunu MP4'e çevir.

Claude Code, HyperFrames'i indirmeden önce sana sorar. HyperFrames varsayılan olarak kullanım istatistiği toplar; kapatmak için `HYPERFRAMES_NO_TELEMETRY=1` ayarla. Şehri kullanmak için bunların hiçbiri gerekmez.

## Gizlilik

- Sunucu yalnız kendi bilgisayarında çalışır, başka sitelerden gelen istekleri reddeder.
- Hook olaylarının içinde yazdıkların ve dosya içerikleri de bulunur, yani bunlar yerel sunucuya ulaşır. Sunucu sayfaya yalnız ajanın adını, kısa iş başlığını ve araç türünü geçirir, gerisini atar. Hiçbirini kaydetmez.
- Sohbeti açarsan mesajın Claude Code'a gider, cevabı sayfaya döner.
- Tarayıcı sesleri çevrimiçi olabilir. Bu yüzden iş başlığı geçen cümleler onlara gönderilmez, yalnız konuşma baloncuğunda görünür.
- Claude Code ile yaptığın iş, her zamanki gibi kendi hesabınla Anthropic'e gider.

## Bilmen gerekenler

- **Kullanım:** her ajan senin Claude kotandan harcar. Bir iş genelde 1–4 kişi çağırır. Sonnet ile çalışırlar; istersen ajan dosyalarındaki `model` satırını değiştir.
- **İzinler:** ajanlar senin normal Claude Code izin ayarlarına uyar.
- **Dil:** şehrin arayüzü Türkçe.
- **Port:** 4747'yi değiştirmek için `PORT` değişkenini ayarla ve `.claude/settings.json` içindeki adresleri güncelle.

## Geliştirme

```
npm ci --ignore-scripts
npm run build
npm test
```

Kaynak kod `src/`, derlenmiş sayfa `dist/`, karakterler ve diyaloglar `config/` klasöründe.

## Lisans

[MIT](LICENSE). İçindeki kütüphaneler: [THIRD-PARTY-LICENSES.md](THIRD-PARTY-LICENSES.md). Bağımsız bir projedir, Anthropic ile bağlantısı yoktur.
