# Security Report — 06.12.26

## Tarama Kapsamı

- Değişen yüzey: `app/src/components/SosSummary.jsx`, `app/src/components/Icon.jsx`,
  `app/src/styles.css`, `dashboard/src/styles.css` (harita lejantı).
- Değişiklik türü: yalnızca sunum katmanı — bento ızgarası, inline SVG ikon seti, cam
  efektlerinin (`backdrop-filter`) kaldırılması. Veri akışı, kripto, BLE/relay ve API
  yüzeyi değişmedi.
- Yöntem: manuel kod incelemesi, `npm audit` (prod + dev), `npm test`, canlı Playwright
  akışı (modal açılış/kapanış, odak tuzağı, `Esc` / dış tıklama, düşük güç, reduced-motion,
  360–1280 px taşma ve konsol kontrolü).
- Strix hızlı taraması **çalıştırılmadı**: LLM bütçesi / Docker sandbox onayı gerekiyor.

`npm audit --omit=dev`: **0 açık**. `npm audit` (dev dahil): **0 açık**.
Yeni npm bağımlılığı eklenmedi.

## Bulunan Açıklar

### 1. Harita karoları mağdur konumunu üçüncü tarafa iletir — Düşük (tasarım kabulü)

Değişmedi: `MiniMap`, SOS'taki koordinat çevresindeki OpenStreetMap karolarını doğrudan
`tile.openstreetmap.org` üzerinden ister. Ters geokodlama yok, ön yükleme yok, service
worker yabancı origin'i önbelleklemez. Ayrıntı ve üretim önerisi:
`guvenlik/security_report_03.12.26.md` → Bulgu 1.

### 2. İkon setinde kullanıcı verisi — Bilgi (sömürülemez)

`Icon` yalnızca önceden tanımlı `PATHS` anahtarlarını çizer; `name` prop'u bir nesne
anahtarı olarak kullanılır (`PATHS[name] ?? null`), SVG'ye ham HTML enjekte edilmez.
`title` prop'u React tarafından metin olarak kaçırılır. Kullanıcı/uzak veri ikon adına
veya `title`'a akmıyor; `t()` çevirileri yerel sözlükten gelir.

### 3. `sr-only` yardımcı sınıfı — Bilgi

`.sr-only` global olarak tanımlandı (1 px klip, `position: absolute`). Görsel gizleme
yaparken ekran okuyucu metni korunur; odaklanabilir öğelerde kullanılmadı, dolayısıyla
"görünmez odak tuzağı" oluşmuyor.

## Düzeltilenler

- `backdrop-filter` kaldırıldı (uygulama overlay'i ve dashboard harita lejantı); GPU
  maliyeti düşük cihazlarda azaldı, yarı saydam katman arkasından içerik sızması yok.
- Bento karolarında değerler gönderilen snapshot'tan (`receipt.snapshot`) okunmaya devam
  ediyor; canlı sensör değeriyle karışma riski yok.
- Odak yönetimi korundu ve yeniden doğrulandı: açılışta odak karta, `Tab` kart içinde
  döner, `Esc` / dış tıklama / **Kapat** sonrası odak `sos-button`'a döner, gövde
  kaydırması eski haline getirilir.
- `aria-hidden` ikonlar + `sr-only` etiketler sayesinde ikon-only düzen ekran okuyucuda
  hâlâ tam metinle okunuyor (kan grubu, koşullar, pil, yükseklik, kat, konum kaynağı).
- Düşük güç / `prefers-reduced-motion`: karolar gecikmesiz ve opak (1.00) görünür;
  içerik animasyon beklerken görünmez kalmıyor.

## Kalan Riskler

- Demo ortamında harita dışa bağımlıdır; OSM erişilemezse görsel önizleme kaybolur
  (SOS ve koordinatlar çalışmaya devam eder).
- Strix otomatik taraması hâlâ yapılmadı; bu rapor manuel incelemeye dayanır.

## Önerilen Fix'ler

1. Üretimde karo proxy'si/self-host; `security_report_03.12.26.md`'deki öneriler geçerli.
2. Yayın öncesi Strix + `npm audit` kapısı CI'a eklenmeli.
3. İkon-only düzeni gerçek kullanıcılarla test et; anlaşılmayan ikonlarda kısa metin
   etiketine dönüş için hazır ol.
