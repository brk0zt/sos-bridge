# Implementation Plan — 03.12.26

## Hedef

SOS'a basıldıktan sonra gönderilen bilgileri (tıbbi triyaj, konum, sensörler) ayrı bir
popup kart üzerinde, sırayla "pop-in" animasyonuyla göstermek. Konum bloğunda koordinatların
yanı sıra gerçek bir harita göstermek ve harita servisi olarak ücretsiz / açık kaynaklı
bir sağlayıcı kullanmak.

## Beklenen Çıktılar

- SOS sonrası sayfanın üzerinde ayrı bir özet kartı (modal) açılır ve şu blokları sırayla
  gösterir:
  1. Tıbbi triyaj (şiddet, kan grubu, kronik durumlar)
  2. Konum (OpenStreetMap raster karoları + işaretçi + koordinat/doğruluk)
  3. Sensörler (pil, yükseklik, kat tahmini)
- Teknik makbuz (şifreli paket istatistikleri / cipher önizleme / tekrar anahtarı) arkada,
  sayfada kalır.
- Kart; `×`, **Kapat**, `Esc` ve dış tıklama ile kapanır; odak karta taşınır ve kapanınca
  SOS düğmesine döner.
- Aynı bloklar `prefers-reduced-motion` ve "Düşük güç" modunda animasyonsuz görünür.
- Konum yoksa harita yerine açıklayıcı boş durum; karolar yüklenemezse (çevrimdışı)
  ızgara arka planı ve "harita yüklenemedi" notu.
- TR/EN sözlük eşitliği korunur; yeni anahtarlar iki sözlükte de bulunur.
- `npm test` içinde harita karosu matematiği için birim testleri.

## Context7 ile Doğrulanan Kütüphane Versiyonları

- Yeni npm bağımlılığı **yok** (Leaflet/Mapbox eklenmez): React 19.3.1 + Vite 8.4.1
  mevcut sürümleriyle kalır, harita sıfır bağımlılıkla çizilir.
- Harita servisi: OpenStreetMap standart raster karoları —
  `https://tile.openstreetmap.org/{z}/{x}/{y}.png`. Resmî kullanım politikası
  (operations.osmfoundation.org/policies/tiles) tarandı:
  - görünür atıf zorunlu: "© OpenStreetMap contributors", alt sağda, tıklanabilir;
  - yalnızca görüntülenen alan için karo isteği; ön yükleme/çevrimdışı arşiv yasak;
  - `Referrer-Policy` kısıtlanmamalı (uygulamada tanımlı değil);
  - tarayıcı önbelleği yeterli; service worker yalnızca same-origin önbelleklediği
    için karoları önbelleklemez (politikaya uygun).
- Konum kaynağı: tarayıcı Geolocation API (ücretsiz, açık standart) + elle koordinat.
  Ters geokodlama (Nominatim) bilinçli olarak **kullanılmadı**: mağdur konumunu üçüncü
  tarafa sorgu olarak göndermek OSM gizlilik politikasıyla çelişir.

## Adımlar

- [x] 1. `app/src/lib/tiles.js`: Web Mercator projeksiyonu, karo ızgarası, antimeridyen
      sarma ve kutup kırpma saf fonksiyonları.
- [x] 2. `app/test/tiles.test.js` + `npm test` betiğine `app/test/` eklenmesi.
- [x] 3. `app/src/components/MiniMap.jsx`: karo katmanı, işaretçi, OSM atfı, çevrimdışı
      ve "konum yok" durumları, `ResizeObserver` ile genişlik ölçümü.
- [x] 4. `SosSummary`: ayrı popup kart, triyaj / konum / sensör blokları, kademeli `pop-in`
      animasyonu, `createPortal`, odak tuzağı, gövde kaydırma kilidi; `sendSeq` anahtarıyla
      her manuel gönderimde animasyon yeniden oynar, tekrarlarda açılmaz.
- [x] 5. `VictimMode`: gönderilen snapshot'ı popup'a taşı, `sendSeq` sayacı, `summaryOpen`
      durumu, `fix` meta bilgisini ilet.
- [x] 6. `PayloadReceipt`: yalnızca teknik makbuz kalacak şekilde sadeleştirme.
- [x] 7. `styles.css`: modal/kart/blok animasyonları, harita stilleri, responsive
      düzenlemeler; düşük güç ve reduced-motion için `animation-delay: 0`.
- [x] 8. `i18n/src/{tr,en}.js`: `summary.*` (close dahil) ve `map.*` anahtarları.
- [x] 9. README + docs/DEMO.md güncellemesi (popup akışı, harita sağlayıcısı, atıf, ağ
      davranışı).
- [x] 10. Doğrulama: build, test, Playwright ile 412×915 ve 1280×900 TR/EN, konsol,
      yatay taşma, ekran görüntüleri.

## Riskler

- OSM karo sunucusu çevrimdışı/erişilemez → kartta ızgara + not; uygulama işlevi bozulmaz.
- Karo istekleri mağdur konumunun yaklaşık bölgesini OSM'ye iletir; README'de açıkça
  belirtilir, üretimde kendi karo sunucusu önerilir.
- Animasyon gecikmeleri düşük güç modunda içeriği geciktirebilir → gecikmeler sıfırlanır.
- `ResizeObserver` desteği (modern tarayıcılar) → yoksa `window.resize` dinleyicisi.

## Yapılanlar (Build modunda doldurulur)

- [x] `app/src/lib/tiles.js`: Web Mercator projeksiyonu, karo ızgarası; antimeridyen sarma,
      kutup kırpma, geçersiz girdi ve 0 genişlik korumaları.
- [x] `app/test/tiles.test.js` (9 test) ve `npm test` betiğine `app/test/` eklendi → 66/66.
- [x] `app/src/components/MiniMap.jsx`: OSM karo katmanı (`tile.openstreetmap.org`), sabit
      işaretçi + nabız, zorunlu atıf bağlantısı, çevrimdışı notu, `ResizeObserver` ölçümü.
- [x] `SosSummary` (ayrı popup kart): SOS sonrası `createPortal` ile sayfanın üstünde açılan
      modal; triyaj → konum → sensör blokları 60–510 ms arayla `pop-in` ile beliriyor,
      `×` / **Kapat** / `Esc` / dış tıklama ile kapanıyor, odak tuzağı ve SOS düğmesine odak
      dönüşü var, gövde kaydırması kilitleniyor; `sendSeq` anahtarıyla her manuel gönderimde
      animasyon yeniden oynuyor, otomatik tekrarlarda açılmıyor.
- [x] `PayloadReceipt`: teknik makbuz (bayt sayıları, taşıma kimliği, cipher önizlemesi,
      tekrar anahtarı) sadeleştirildi; özet blokları popup'a taşındı, `card-pop` korundu.
- [x] `VictimMode`: gönderilen snapshot popup'a taşındı, `sendSeq` sayacı ve `summaryOpen`
      durumu; kart ekranın altında kaldığında kaydırma davranışı kaldırıldı (popup artık
      görünür alanda).
- [x] `styles.css`: kart/blok/harita stilleri, koyu tema için karo filtresi, responsive
      etiket genişlikleri; düşük güç ve `prefers-reduced-motion` için `animation-delay: 0`.
- [x] TR/EN `summary.*` + `map.*` anahtarları; sözlük eşitliği testi geçiyor.
- [x] README (harita sağlayıcısı, atıf, gizlilik, çevrimdışı davranışı, popup akışı) ve
      `docs/DEMO.md` (yeni kart anlatımı) güncellendi; `app-location-map.png`,
      `app-summary-en.png` ve `app-summary-360.png` eklendi/yenilendi.
- [x] Doğrulama: `npm test` 66/66, app + dashboard build temiz, `npm audit` 0 açık;
      Playwright ile 360/412/430/1280 px TR+EN: popup viewport'a ortalanıyor, yatay taşma
      yok, konsol hatası yok; `Esc`, dış tıklama ve **Kapat** kapanışı, odak dönüşü,
      gövde kaydırma kilidi, düşük güçte gecikmesiz içerik, karo yükleme ve çevrimdışı
      karo hatası ayrıca test edildi.
- [x] Güvenlik raporu: `guvenlik/security_report_03.12.26.md` (Strix hâlâ çalıştırılamadı —
      LLM bütçesi/Docker onayı; manuel inceleme + `npm audit`).

> **06.12.26 güncellemesi:** kart daha sonra Bento Grid + ikon ağırlıklı düzene taşındı,
> cam efektleri kaldırıldı. Ayrıntı: `planlar/implementation_plan_06.12.26.md` ve
> `guvenlik/security_report_06.12.26.md`.
