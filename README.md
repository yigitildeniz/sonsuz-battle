# Sonsuz Battle

10 kişilik, tek başına hayatta kalma üzerine kurulu, üstten görünümlü tarayıcı arena oyunu. Three.js ile çizilir; tüm modeller ve sesler kodla üretilir, dış varlık yoktur.

## Çalıştırma

Node.js 22+ gerekir.

| Komut | Ne yapar |
| --- | --- |
| `npm install` | Bağımlılıkları kurar |
| `npm run dev` | Yerel bot modu: http://localhost:5173 |
| `npm run dev:online` | Geliştirme + oyun sunucusu (debug açık) |
| `npm start` | Üretim derlemesi + çevrimiçi sunucu: http://localhost:8787 |
| `npm test` | Simülasyon ve ağ testleri |
| `npm run balance -- 240 normal` | Botlu maçlarla denge raporu |

Aynı ağdaki telefon ya da bilgisayarlar `npm start` çalışan makinenin IP adresine (`http://192.168.x.x:8787`) bağlanabilir. İnternete açmak için sunucuyu bir Node barındırıcısına koyup HTTPS (wss) arkasında çalıştır.

## Kontroller

| | Masaüstü | Mobil |
| --- | --- | --- |
| Hareket | WASD / ok tuşları | Sol çubuk |
| Ateş | Fare + sol tık (basılı tut) | Sağ çubuğu sürükle-bırak; dokun = otomatik nişan |
| Süper | Sağ tık ya da Q: basılı tut, nişan al, bırak | Yıldız çubuğu |
| Kaçış / kalkan | E, Boşluk, Shift | Mavi düğme |
| Duraklat | Esc | Sol üst düğme |

## Çark ve debug sıfırlama

Karakterler ekranından istediğin dövüşçü her an seçilebilir; çark isteğe bağlı rastgele seçimdir. Çark hakkı 48 saatte bir yenilenir. Yerel modda `localStorage` kullanılır; saat kaynağı sayfayı sunan sunucunun saatidir ve saati geri almak işe yaramaz. Çevrimiçi modda sonucu ve süreyi sunucu belirler.

Test için adrese `?debug=1` ekle:

- Çark ekranında **çark hakkını sıfırla** düğmesi çıkar.
- `Ctrl+Shift+Y` ya da konsolda `SonsuzBattle.resetWheel()` / `SonsuzBattle.pick('mira')`.
- Çevrimiçi modda sunucunun da `SB_DEBUG=1` ile başlaması gerekir; yoksa istek reddedilir.

Yerel mod tarayıcıda çalıştığı için `localStorage`'ı düzenleyen biri çarkı atlatabilir. Gerçek kısıt için çevrimiçi mod gerekir.

## Çevrimiçi yapılandırma

`src/net/config.js` içindeki `wsUrl` boşsa oyun yerel bot moduna düşer. Doldurmak için dosyayı düzenle ya da `VITE_WS_URL` ver. Adres dolu ama sunucuya ulaşılamıyorsa da yerel moda geçilir.

Sunucu ortam değişkenleri: `PORT`, `SB_DEBUG`, `SB_DATA` (JSON veri dosyası, varsayılan `server/data/db.json`).

## Yapı

```
src/core/        simülasyon (World), hareket, sabitler, yerel oturum
src/characters/  karakter verileri
src/combat/      mermi, ulti, hasar, alan etkileri, pasifler, çağrılanlar
src/map/         harita üretimi, çarpışma, daralan alan
src/ai/          bot beyni ve A* yol bulma
src/wheel/       çark kuralları ve görünümü
src/net/         NetService arayüzü, yerel ve WebSocket uygulamaları, protokol
src/render/      Three.js sahneleri, modeller, efektler
src/ui/          ekranlar, HUD, girdi
src/audio/       sentezlenmiş sesler
server/          yetkili oyun sunucusu, oda/arkadaş/çark, JSON deposu
```

`src/core`, `map`, `combat` ve `ai` DOM bilmez; aynı kod tarayıcıda, sunucuda ve testlerde çalışır. Başka bir taşıyıcı (örneğin Firebase) için `src/net/netService.js` arayüzünü uygulayıp `src/net/index.js` içinde seç.

Yeni karakter eklemek: `characters/registry.js` içine veri, `render/models.js` içindeki `DRESS` tablosuna görünüm.

## Ücretsiz çevrimiçi yayın (Render)

`render.yaml` hazırdır: projeyi GitHub'a yükle, Render'da **New > Blueprint** ile depoyu seç. Ücretsiz planda sunucu 15 dakika boş kalınca uyur ve ilk giriş yaklaşık bir dakika sürer. Disk kalıcı değildir; sunucu yeniden başlayınca arkadaş listesi ve karakter seçimi sıfırlanır.
