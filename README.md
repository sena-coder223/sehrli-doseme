# Sehrli Döşəmə

Proyektor və veb-kamera ilə döşəməni və ya divarı interaktiv oyun sahəsinə çevirən brauzer tətbiqi. Xüsusi qayğıya ehtiyacı olan uşaqlarla seanslar üçün hazırlanıb.

## Oyunlar

- **Balıq gölü** — uşaq yaxınlaşanda balıqlar qaçır, suda dalğalar yaranır.
- **Rəngli şarlar** — toxunulan şar partlayır, rəngin adı görünür.
- **Ulduz say** — 1-dən 10-a qədər səviyyələr, say və sözü göstərilir.
- **Rəngli izlər** — hərəkət yumşaq, sönən rəngli iz buraxır.

## Qurulum

1. Proyektoru tavana və ya hündür ştativə qoyun, görüntünü döşəməyə salın.
2. Kameranı proyeksiyanın hamısını görəcək yerə yerləşdirin.
3. Saytı açın: **Kameranı aç** → **Ayarlar** → **Proyeksiyanı kalibrlə**.
4. Kamera görüntüsündə 1–4 nöqtələrini proyeksiyanın künclərindəki işarələrin üstünə çəkin və yadda saxlayın.
5. Lazım olsa, həssaslığı ayarlayın. **Hərəkət xəritəsini göstər** seçimi nəyin aşkarlandığını göstərir.

Kamera olmadan da toxunuşla və ya siçanla sınamaq olar.

Ayarlar paneli loqoya 5 dəfə toxunmaqla da açılır.

## Texniki qeydlər

- Build tələb etmir: statik HTML/CSS/JS. GitHub Pages və ya istənilən statik hostinqdə işləyir.
- Kamera üçün HTTPS lazımdır (localhost istisnadır).
- Kamera görüntüsü yalnız cihazda emal olunur, heç yerə göndərilmir və saxlanmır.
- Ayarlar brauzerin `localStorage`-ında saxlanır.
