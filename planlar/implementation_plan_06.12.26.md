# Implementation Plan — 06.12.26

## Hedef

SOS sonrası özet kartını "glassmorphism" görünümden çıkarıp **Bento Grid** düzenine geçirmek
ve metin etiketlerini olabildiğince **ikon + kısa değer** ile değiştirerek kartı tek bakışta
okunur hale getirmek. Kartın mevcut davranışı (portal, odak tuzağı, kademeli animasyon,
düşük güç / reduced-motion desteği) korunacak.

## Beklenen Çıktılar

- Özet kartı 2 sütunlu bento ızgarası: triyaj, sensörler ve tam genişlikte konum karosu.
- Metin etiketleri yerine ikonlar (tıbbi, kan, durum, pil, yükseklik, kat, konum, doğruluk,
  kaynak, saat, kapat); ikonlar `sr-only` metin ve `title` ile erişilebilir kalır.
- `backdrop-filter` / yarı saydam cam yüzeyler kaldırılır (uygulama + dashboard).
- ≤380 px'te tek sütuna düşen, taşmasız düzen; TR/EN sözlük eşitliği korunur.
- Düşük güç ve `prefers-reduced-motion` modunda karolar gecikmesiz görünür.

## Context7 ile Doğrulanan Kütüphane Versiyonları

- Yeni bağımlılık yok. React 19 `createPortal`, CSS Grid ve inline SVG yeterli.
- Mevcut sürümler: React 19, Vite 7, Node test runner. (Önceki planla aynı.)

## Adımlar (Trello/Kanban tarzı)

1. `app/src/components/Icon.jsx`: 24×24 inline SVG ikon seti (lock, close, medic, droplet,
   pulse, check, battery, altitude, floor, pin, pinOff, signal, pencil, clock).
2. `SosSummary`: blok listesini bento karolarına dönüştür; triyaj karosu (şiddet rozeti,
   kan grubu, durum etiketleri), sensör karosu (pil / yükseklik / kat), geniş konum karosu.
3. `styles.css`: `.summary-bento`, `.bento-*` stilleri, `.sr-only`, 380 px tek sütun;
   cam efektlerini kaldır (opak panel + koyu overlay).
4. `dashboard/src/styles.css`: harita lejantındaki `backdrop-filter` kaldır.
5. Doğrulama: build, `npm test`, Playwright 360/412/1280 px TR/EN, odak tuzağı, `Esc`,
   dış tıklama, düşük güç, reduced-motion, yatay taşma, karo yükleme.
6. Belgeler: README, `docs/DEMO.md`, güvenlik raporu, ekran görüntüleri.

## Riskler

- İkon-only etiketler anlaşılmaz olabilir → her ikonda `title` + `sr-only` metin, kritik
  değerlerde (kan grubu, koşullar) metin korunur.
- Küçük ekranda 2 sütun sıkışabilir → 380 px altında tek sütun.
- `sr-only` yardımcı sınıfı global eklenirken başka bileşenlerle çakışma → tek tanım,
  `position: absolute` + 1 px klip.
- Emoji yerine SVG kullanımı paket boyutunu artırır → tek dosyada ~1 KB, kabul edilebilir.

## Yapılanlar (Build modunda doldurulur)

- [x] `Icon.jsx` eklendi: 14 ikon, `currentColor`, `aria-hidden`, isteğe bağlı `title`.
- [x] `SosSummary` bento ızgarasına geçti: triyaj / sensör / geniş konum karoları,
  `--i` ile 60–510 ms kademeli `pop-in`, kan grubu ve koşullar metin olarak korundu.
- [x] Konum karosu: kaynak ikonu (sinyal / kalem), `±22 m` doğruluk, OSM haritası, koordinat.
- [x] `styles.css`: cam efektleri kaldırıldı (opak `#0b1119` panel, `rgba(2,4,7,.84)`
  overlay), `.sr-only`, bento stilleri, ≤380 px tek sütun.
- [x] Dashboard harita lejantındaki `backdrop-filter` kaldırıldı.
- [x] Build + `npm test` 66/66 + `npm audit` 0 açık.
- [x] Playwright: 412 ve 1280 px'te 177/177/362 px karolar, 360 px'te 310 px tek sütun;
  taşma 0, konsol hatası 0, `Esc` sonrası odak `sos-button`, gövde kaydırma kilidi açılıyor.
- [x] Düşük güç ve reduced-motion: tüm karolar opaklık 1.00, gecikme ~0.
- [x] Ekran görüntüleri: `docs/screenshots/app-location-map.png`,
  `app-summary-360.png`, `app-summary-en.png` yenilendi.
- [x] README + `docs/DEMO.md` bento/ikon anlatımına güncellendi;
  `guvenlik/security_report_06.12.26.md` eklendi.
