# Security Report — 02.12.26

## Tarama Kapsamı

- Kod: `protocol/`, `backend/`, `simulator/`, `dashboard/`, `app/` (yerel MVP, demo modu).
- Çalışan hedefler: `http://localhost:4000` (API), `http://localhost:5173` (panel),
  `http://localhost:5174` (uygulama).
- Yöntem: manuel kod incelemesi, `npm audit`, protokol/kripto testleri, canlı Playwright
  akışı, yetkisiz/bozuk paket denemeleri.
- Strix hızlı taraması **çalıştırılmadı**: LLM bütçesi ve Docker sandbox onayı gerekiyor.
  Üretim öncesi `strix --target ./ --scan-mode quick` önerilir.

`npm audit --omit=dev`: **0 açık** (83 prod bağımlılık).

## Bulunan Açıklar

### 1. Varsayılan uydu token'ı — Orta

`backend/src/config.js:30` varsayılan olarak `dev-satellite-token` kullanır. Demo dışında
değiştirilmezse herkes ingest edebilir.

**PoC**

```bash
curl -X POST http://localhost:4000/api/satellite/ingest \
  -H "content-type: application/json" \
  -H "x-satellite-token: dev-satellite-token" \
  -d '{"relay":{"relayId":"attacker"},"packets":[{"envelope":"..."}]}'
```

**Düzeltme:** Üretimde `SATELLITE_TOKEN` zorunlu olsun; eksikse sunucu başlamasın. Uzun
rastgele değer + rotasyon; ideal olarak mTLS veya imzalı relay kimliği.

### 2. Açık CORS ve kimliksiz panel API'leri — Orta

`config.corsOrigin` varsayılanı `*`; `/api/alerts`, `/api/stats` kimlik doğrulaması istemez.
Sunucu localhost dışına açılırsa çözülmüş tıbbi veriler herhangi bir origin'den okunabilir.

**PoC**

```bash
curl http://localhost:4000/api/alerts
```

**Düzeltme:** `CORS_ORIGIN` üretimde panel alan adıyla sınırlandırılsın; panel API'lerine
oturum/rol tabanlı erişim, en azından ters proxy basic auth eklensin.

### 3. Otorite anahtarı diskte düz metin — Orta

`backend/src/authority.js` anahtarı `backend/data/authority-keys.json` içine 0600 ile yazar.
Dosya sistemi erişimi olan biri tüm yakalanmış trafiği geriye dönük çözebilir.

**Düzeltme:** Üretimde KMS/HSM veya OS keychain; anahtar rotasyonu ve incident bazlı kimlik.
MVP'de dosya git-ignore ve 0600, bu yüzden yerel demo için kabul edilebilir.

### 4. Replay / liveness yok — Orta (tasarım sınırı)

Yakalanan bir zarf tekrar gönderilebilir. `sosKey = victimId:createdAtEpoch` sayesinde yeni
satır oluşmaz, yalnızca `duplicates` artar ve sighting eklenir; ancak bu, mağdurun hâlâ canlı
olduğunu kanıtlamaz.

**PoC:** Aynı `envelope` değerini iki kez `/api/satellite/ingest`'e gönderin; ikinci yanıt
`duplicates: 1` döner, panelde yeni alert oluşmaz.

**Düzeltme:** Monoton sayaç + zaman penceresi, relay imzası, isteğe bağlı "canlılık" butonu ve
gelen paketlerde tazelik kontrolü.

### 5. Tıbbi veriler diskte şifresiz — Orta (gizlilik)

`backend/data/alerts.jsonl` çözülmüş triyaj kayıtlarını düz metin tutar.

**Düzeltme:** At-rest şifreleme, saklama süresi (ör. 72 saat), erişim denetimi ve denetim
kaydı. Demo için JSONL bilinçli bir tercih.

### 6. Rate limit / kaynak tüketimi — Düşük

`express.json({ limit: '512kb' })`, batch başına 200 paket ve zarf boyutu sınırı var; ancak
istek hızı sınırı yok. Her paket X25519 + AES-GCM işlemi yapar.

**Düzeltme:** IP/relay bazlı rate limit, eşzamanlı decrypt kuyruğu, 429 ve gecikmeli ret.

### 7. Güvenlik başlıkları / CSP yok — Düşük

Express `helmet` kullanmıyor; Vite dev sunucusu CSP göndermiyor. React çıktıyı escape ettiği
için bilinen bir XSS yolu yok, fakat derinlemesine savunma eksik.

**Düzeltme:** `helmet`, katı CSP, `Referrer-Policy`, HSTS (TLS arkasında).

### 8. Kaba yakınlık ve küçük kimlik — Düşük (bilinçli sınır)

RSSI ile mesafe tahmini spoof edilebilir; 6 baytlık `victimId` ve 4 baytlık tag anonimleştirme
değildir, yalnızca demo ölçeğinde korelasyon sağlar. Panelde ve README'de açıkça belirtildi.

## Düzeltilenler

- **`formatClock` çökmesi:** Panel sayısal zaman damgasını `Date` sanıp `toLocaleTimeString`
  çağırıyordu; render tamamen düşüyordu. `dashboard/src/format.js` sayı/DTO kabul edecek
  şekilde düzeltildi (Playwright konsolu temiz).
- **BLE çerçeve valid-length:** Son chunk sıfır dolgusuyla bozulmasın diye açık uzunluk baytı
  eklendi (`protocol/src/ble.js`).
- **Zarf başlığı AAD:** Versiyon, tip, tag ve ephemeral anahtar GCM AAD'ye alındı; başlık
  değişikliği çözmeyi bozuyor (`protocol/src/envelope.js`, `crypto.js`).
- **Token karşılaştırması:** `crypto.timingSafeEqual` kullanılıyor
  (`backend/src/middleware/auth.js`).
- **Ingest dayanıklılığı:** Bozuk/eksik paket batch'i düşürmüyor; makine kodlu hata kaydı ve
  panelde görünür banner.
- **Dedupe:** Aynı mağdur/zaman için çoklu relay sighting'e dönüşüyor; tekrar paketler yeni
  rescue ticket açmıyor.
- **Doküman uyumsuzluğu:** Ingest örneği `frames` yerine gerçek alan adı `advFrames` olarak
  düzeltildi.
- **Offline mağdur uygulaması:** Otorite public key'i localStorage'da cache'leniyor; üretim
  build'inde service worker app shell'i (HTML/JS/CSS/ikon) önbelleğe alıyor. API yanıtları
  cache'lenmiyor; public key zaten gizli değil. Offline reload + SOS Playwright ile doğrulandı.
- **i18n güvenlik notu:** Dil tercihi (`sos.locale`, `sos.dashboard.locale`) localStorage'da
  tutuluyor; hassas veri değil. Çeviri metinleri sabit sözlükten geliyor ve React tarafından
  escape ediliyor; `{değişken}` yerleşimi HTML üretmiyor, bu yüzden yeni bir XSS yüzeyi
  oluşturmuyor.

## Kalan Riskler

| Risk | Seviye | Sahip / Not |
| --- | --- | --- |
| Varsayılan demo token | Orta | Dağıtımda env zorunlu |
| Kimliksiz panel API + `*` CORS | Orta | Ters proxy / oturum |
| Anahtar ve alarmların diskte düz metni | Orta | KMS + at-rest şifreleme |
| Replay / liveness | Orta | Protokol v2 |
| Gerçek BLE taşıması yok | Orta | Native köprü gerekli |
| Rate limit yok | Düşük | API gateway |
| CSP/helmet yok | Düşük | Sunucu sertleştirme |
| Service worker eski shell servis edebilir | Düşük | `CACHE_VERSION` bump; API cache dışı |

## Önerilen Fix'ler (öncelik sırası)

1. `NODE_ENV=production` iken `SATELLITE_TOKEN` ve `CORS_ORIGIN` zorunlu; zayıf token ile
   başlamayı reddet.
2. Panel API'lerine kimlik doğrulama + rol; `/api/admin/reset` ve `/api/simulate` üretimde
   kapalı olsun (şu an `ALLOW_SIMULATE` ile kapatılabiliyor).
3. Otorite anahtarını KMS/HSM'e taşı; JSONL yerine şifreli veritabanı ve saklama politikası.
4. Ingest'e hız sınırı ve decrypt kuyruğu; 429 + metrik.
5. Protokol v2: monoton sayaç, relay imzası, tazelik penceresi.
6. `helmet` + CSP + HSTS; bağımlılık taramasını CI'ya ekle.
7. Üretim öncesi Strix `quick`/`standard` taraması ve bulguların bu rapora işlenmesi.
