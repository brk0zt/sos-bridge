# Implementation Plan — 02.12.26

## Hedef

Afet sonrası hücresel ağ yokken çalışan bir triyaj sistemi MVP'si: şifreli, BLE'e sığan bir
SOS paketi; mağdur uygulaması; relay (köprü) uygulaması; simüle uydu ağ geçidi; otorite
paneli. Relay'ler içeriği okuyamaz, yalnızca otorite çözebilir.

## Beklenen Çıktılar

- 24 B düz metin + 91 B şifreli zarf + 6 × 21 B BLE reklam çerçevesi.
- X25519 + HKDF-SHA256 + AES-256-GCM hibrit şifreleme.
- Web/PWA mağdur modu (tek dokunuş SOS, GPS/barometre, düşük güç) ve relay modu (tarama,
  çevrimdışı kuyruk, uyduya iletim).
- Express backend: `/api/satellite/ingest`, otorite anahtarı, SSE, JSONL kalıcılık.
- React otorite paneli: Critical öncelikli sıralama, filtreler, harita, detay, tatbikat.
- README, protokol ve demo dokümanları, testler, Playwright ile gerçek tarayıcı doğrulaması.

## Context7 ile Doğrulanan Kütüphane Versiyonları

Context7 MCP bu oturumda yetkilendirilemedi; sürümler kurulu paketlerden ve resmi
API yüzeyinden doğrulandı:

| Paket | Sürüm | Not |
| --- | --- | --- |
| Node.js | ≥ 22 | WebCrypto, `node:test` |
| React / React DOM | 19.3.x | `createRoot`, StrictMode |
| Vite | 8.4.x | React plugin 6.x |
| Express | 5.x | async route handling |
| `@noble/curves` | 2.4.x | `@noble/curves/ed25519.js` X25519 |
| Playwright CLI | 0.1.25 | `npx @playwright/cli` |

## Adımlar (Kanban)

- [x] Workspace iskeleti: protocol, backend, simulator, dashboard, app.
- [x] Protokol: sabitler, bayt/hex/base64url, kimlik, 24 B payload codec.
- [x] Kripto: X25519 + HKDF + AES-GCM zarflama/açma, AAD, hata kodları.
- [x] BLE: 21 B çerçeveleme, sırasız/interleaved reassembly, TTL, boyut sınırları.
- [x] Backend: otorite anahtarı, ingest, dedupe/sighting, store, SSE, simulate, reset.
- [x] Simülatör: sahte mağdur/relay, senaryo sürücüsü, CLI.
- [x] Panel: istatistik, sıralı kuyruk, filtre, harita, detay, aktivite, tatbikat.
- [x] Uygulama: Victim ve Relay modları, mock BLE veri yolu, sensörler, makbuz.
- [x] Testler: 57/57 (protokol 33, i18n 6, backend 14, simülatör 4).
- [x] Playwright: panel + uygulama, canlı SOS, relay kuyruğu, çevrimdışı/online akış.
- [x] Doküman: README, PROTOCOL.md, DEMO.md, ekran görüntüleri.
- [x] Çevrimdışı mağdur uygulaması: otorite public key localStorage cache, üretimde service
      worker ile app-shell cache; offline reload + SOS Playwright ile doğrulandı.
- [x] Türkçe/İngilizce arayüz: `i18n` workspace paketi, tarayıcı dili algılama, TR/EN anahtarı,
      `Intl` tabanlı saat/göreli zaman/kat etiketleri; anahtar eşitliği testi.
- [x] Masaüstü telefon önizlemesi: `npm run preview:mobile` ile Pixel 7 (412×915, dokunmatik, TR)
      Chromium penceresi; mağdur + röle + panel sekmeleri, `?mode=victim|relay` deep link'i.
- [x] Mağdur ekranı sadeleştirildi: düz metin hex dökümü ve "Bu telefondan gerçekte ne çıkıyor"
      kartı kaldırıldı; triyaj sağ kolona alındı (masaüstünde iki kolon dengeli, mobil sırası
      SOS → makbuz → triyaj → sensörler), makbuz `aria-live`, GPS yoksa "GPS konumu yok" etiketi.
- [x] HMR kararlılığı: `LocaleContext` ayrı modüle alındı (`app/src/locale-context.js`,
      `dashboard/src/locale-context.js`); `i18n.jsx` düzenlenirken artık
      "useI18n must be used inside LocaleProvider" hatası oluşmuyor (Playwright konsolu 0 hata).
- [ ] Strix hızlı güvenlik taraması (LLM bütçesi/Docker onayı bekliyor).

## Riskler

| Risk | Etki | Azaltım |
| --- | --- | --- |
| Tarayıcıda gerçek BLE reklamı yok | Demo, gerçek cihazı temsil etmez | BroadcastChannel mock, aynı bayt formatı; native köprü için tek dosya |
| Replay / liveness yok | Eski paket yeniden gönderilebilir | Dedupe; üretimde monoton sayaç + imzalı relay |
| RSSI ile mesafe kaba | Yanlış yakınlık izlenimi | Panelde "arama ipucu" uyarısı, bant gösterimi |
| Barometre sapması | Kat tahmini kayar | ±1 kat tolerans, ground referansı yapılandırılabilir |
| Demo token / açık CORS | Yetkisiz ingest | Varsayılan yalnız demo; üretimde mTLS, token zorunlu |
| Anahtar dosyası diskte | Anahtar sızıntısı | 0600, git-ignore; üretimde HSM/KMS |

## Yapılanlar

- Tüm altı paket çalışır durumda; `npm run dev` üç servisi başlatıyor.
- `npm test` → 57/57 geçti (i18n paketi dahil).
- `npm run build` (dashboard + app) temiz.
- Playwright ile doğrulandı: panelde 12 mağdur tatbikatı, canlı mağdur SOS'u relay üzerinden
  panele ulaştı, çevrimdışı kuyruk 1 paket tuttu ve link açılınca gönderildi.
- Üretim build'i (`vite preview`) üzerinde service worker + localStorage anahtar cache'i ile
  tam offline reload ve offline SOS doğrulandı; yalnızca anahtar yenileme isteği başarısız
  oldu, şifreli yayın çalıştı.
- Konsol hatası yok (dashboard `formatClock` hata düzeltmesi sonrası).
- Türkçe varsayılan arayüz Playwright ile doğrulandı: panel, mağdur, relay, makbuz ve mobil
  düzen; TR↔EN geçişi sayfa başlığı, `lang`, göreli zaman ve etkinlik akışını canlı güncelliyor.
- Ekran görüntüleri: `docs/screenshots/` (`dashboard-tr.png`, `dashboard-tr-mobile.png`,
  `app-victim-tr.png`, `app-receipt-tr.png`, `app-relay-tr.png`, `dashboard-en.png`).
