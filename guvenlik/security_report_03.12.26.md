# Security Report — 03.12.26

## Tarama Kapsamı

- Değişen yüzey: `app/src/components/SosSummary.jsx`, `app/src/components/MiniMap.jsx`,
  `app/src/components/PayloadReceipt.jsx`, `app/src/lib/tiles.js`,
  `app/src/modes/VictimMode.jsx`, `app/src/styles.css`, `i18n/src/{tr,en}.js`.
- Yöntem: manuel kod incelemesi, `npm audit` (prod + dev), birim testleri, canlı Playwright
  akışı (modal açılış/kapanış, karo yükleme, çevrimdışı karo hatası, düşük güç modu,
  360–1280 px taşma kontrolü).
- Strix hızlı taraması **çalıştırılmadı**: LLM bütçesi / Docker sandbox onayı gerekiyor.
  Yayın öncesi `strix --target ./ --scan-mode quick` önerilir.

`npm audit --omit=dev`: **0 açık**. `npm audit` (dev dahil): **0 açık**.
Yeni npm bağımlılığı eklenmedi.

## Bulunan Açıklar

### 1. Harita karoları mağdur konumunu üçüncü tarafa iletir — Düşük (tasarım kabulü)

`MiniMap`, SOS'taki koordinat çevresindeki OpenStreetMap karolarını doğrudan
`tile.openstreetmap.org` üzerinden ister. Karo sunucusu, istenen bölgenin yaklaşık konumunu
ve istemci IP'sini görür. Bu, herhangi bir çevrimiçi haritanın doğal davranışıdır ve
koordinat sorgusu (ters geokodlama) gönderilmez; ancak yine de konum sızıntısıdır.

**Azaltma (uygulandı):** yalnızca görüntülenen 148 px önizleme için karo istenir, ön yükleme
yok; ters geokodlama bilinçli olarak kullanılmaz; service worker yabancı origin'i
önbelleklemez; çevrimdışıyken harita yerine ızgara + not gösterilir.

**Öneri (üretim):** kendi karo sunucusu (`switch2osm.org`) veya sözleşmeli sağlayıcı;
mümkünse kullanıcı onayı ve bölge genelleştirme (ör. ~1 km) uygulanmalı.

### 2. Karo URL'lerinde gömme (injection) — Bilgi (sömürülemez)

`buildTileGrid` x/y değerlerini `2^z` aralığına sarar/kırpar ve yalnızca sayısal
`{z}/{x}/{y}` üretir; `lat`/`lng` `Number.isFinite` ile doğrulanır, aksi halde boş ızgara
döner. Kullanıcı girdisi URL yoluna veya `img.src`'ye ham metin olarak akmaz.

**PoC denemesi:** `buildTileGrid(Number.NaN, 0, …)` ve kutup/antimeridyen girdileri →
boş veya sınırlı ızgara; testlerde doğrulandı (`app/test/tiles.test.js`).

### 3. Üçüncü taraf içerik / gizlilik politikası uyumu — Bilgi

- Görünür atıf ("© OpenStreetMap contributors") her zaman haritanın sağ altında ve
  tıklanabilir; politika gereği gizlenmiyor.
- `Referrer-Policy` kısıtı yok; karolar `HTTPS` ve doğru URL şemasıyla isteniyor.
- Toplu indirme/önbellekleme yok: `sw.js` yalnızca same-origin istekleri ele alır.

## Düzeltilenler

- Konum bloğu artık gönderilen snapshot'tan (`receipt.snapshot`) beslenir; canlı sensör
  değeriyle karışma riski yok.
- Harita genişliği `ResizeObserver` ile ölçülür; 0 genişlikte karo isteği üretilmez.
- Düşük güç / `prefers-reduced-motion` modunda animasyon gecikmeleri sıfırlanır; içerik
  animasyon beklerken görünmez kalmaz. Popup `body`'ye portallendiği için düşük güç sınıfı
  ayrıca overlay'e uygulanır.
- Özet popup'ı `createPortal` ile sayfa dışına taşınır; `×`, **Kapat**, `Esc` ve dış tıklama
  ile kapanır, `Tab` odağı kart içinde tutulur ve kapanınca SOS düğmesine döner. Açıkken
  gövde kaydırması kilitlenir; arka planda yanlışlıkla etkileşim oluşmaz.

## Kalan Riskler

- Demo ortamında harita dışa bağımlıdır; OSM erişilemezse görsel önizleme kaybolur
  (SOS ve koordinatlar çalışmaya devam eder).
- Strix otomatik taraması hâlâ yapılmadı; bu rapor manuel incelemeye dayanır.

## Önerilen Fix'ler

1. Üretimde karo proxy'si/self-host ve `SATELLITE_TOKEN`, `CORS_ORIGIN` gibi mevcut
   sertleştirmelerle birlikte dağıtım.
2. Harita isteğini yalnızca kullanıcı onayıyla etkinleştiren bir ayar (özellikle düşük
   bant genişliğinde).
3. Yayın öncesi Strix + `npm audit` kapısı CI'a eklenmeli.
