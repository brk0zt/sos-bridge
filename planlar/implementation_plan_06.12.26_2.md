# Implementation Plan — 06.12.26 (-2)

## Hedef
Mağdur, röle ve otorite yüzeylerini görsel referanstaki gibi canlı, yüksek kontrastlı bir bento diline taşımak; cam/yarı saydam efektleri tamamen kaldırmak; mağdur arayüzünden anahtar adı ve şifreleme algoritması gibi teknik terimleri çıkarmak; GPS + yükseklik hesabını otomatikleştirmek; bölüm başlıklarını sembollerle değiştirmek.

## Beklenen Çıktılar
- Turuncu / gök mavisi / krem / siyah paletli, opak, kalın köşeli kartlar (app + dashboard).
- Mağdur ekranında: otomatik GPS isteği, GPS yüksekliğinden otomatik yükseklik/kat, opsiyonel barometre sensörü desteği.
- Mağdur ekranında hiçbir yerde `X25519`, `HKDF`, `AES-256-GCM`, anahtar kimliği veya şifreli metin önizlemesi yok.
- Tüm bölüm başlıkları ikon + `sr-only` metin + `title` olarak.
- 66+ test yeşil, Playwright ile üç yüzeyde görsel doğrulama, 0 konsol hatası.

## Context7 ile Doğrulanan Kütüphane Versiyonları
- React 19 (`createPortal`, `useEffect`) — mevcut sürüm korunuyor.
- Generic Sensor API (`PressureSensor` / `AmbientPressureSensor`) — deneysel, destek yoksa GPS yüksekliğine düşülüyor.
- Vite 8 / Express 5 — sürüm değişikliği yok.

## Adımlar (Trello/Kanban tarzı)
1. [ ] Ortak renk/tipografi tokenları: `--ink`, `--cream`, `--orange`, `--blue`, `--red`, `--green`.
2. [ ] Mağdur app CSS: opak bento kartlar, turuncu SOS, mavi triyaj, krem sensör, krem makbuz.
3. [ ] Röle CSS: turuncu link kartı, mavi durum kartı, opak yakalama listesi.
4. [ ] Dashboard CSS: siyah kabuk, turuncu/mavi/krem istatistik kartları, krem detay paneli.
5. [ ] `Icon.jsx` genişletme + dashboard için yeni ikon seti.
6. [ ] Başlıkları ikon + `sr-only` yap (app + dashboard).
7. [ ] Mağdur jargonunu temizle: footer, SOS fact çipleri, makbuz, hata metinleri, i18n.
8. [ ] `useGeolocation` otomatik istek + `useBarometer` (Generic Sensor API, varsa).
9. [ ] `VictimMode`: GPS yüksekliğini otomatik uygula; manuel düzenlemeyi ayrıntı paneline taşı.
10. [ ] `SensorPanel`: otomatik konum/yükseklik/pil, basınç inputu yok.
11. [ ] i18n TR/EN anahtar eşitliği.
12. [ ] `npm test`, build, Playwright ekran görüntüleri, README/DEMO güncellemesi.

## Riskler
- Otomatik GPS izni masaüstünde reddedilebilir → önbellekli son konum ve elle düzenleme yedeği korunuyor.
- Barometre API'si çoğu tarayıcıda yok → GPS yüksekliği birincil, sensör yalnızca varsa.
- Koyu zemin üzerinde turuncu/mavi kartlarda kontrast → beyaz/koyu metin eşleşmeleri WCAG AA hedefli.
- Dashboard'un yoğun bilgi mimarisi → renkli kartlar yalnızca çerçeve/başlık düzeyinde, veri okunabilirliği korunuyor.

## Yapılanlar
- Yeni palet ve opak bento kartlar iki yüzeyde de uygulandı; `backdrop-filter` / yarı saydam katman kalmadı.
- Bölüm başlıkları ikon + görünmez metin oldu; durum çipleri görünür kaldı.
- Mağdur makbuzu sadeleşti: yalnızca "yardım çağrın yola çıktı", triyaj/konum/pil çipleri ve tekrar gönderimi.
- GPS sayfa açılışında otomatik isteniyor; yükseklik GPS'ten veya varsa basınç sensöründen otomatik hesaplanıyor.
- Röle ve panel metinlerindeki algoritma adları kullanıcı dilinden çıkarıldı (teknik doğruluk dokümanlarda korunuyor).
