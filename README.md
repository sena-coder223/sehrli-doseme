# Sehrli Döşəmə

Proyektor və veb-kamera ilə döşəməni və ya divarı interaktiv oyun sahəsinə çevirən brauzer tətbiqi. Xüsusi qayğıya ehtiyacı olan uşaqlarla seanslar üçün hazırlanıb.

## Oyunlar

- **Balıq gölü** — uşaq yaxınlaşanda balıqlar qaçır, suda dalğalar yaranır.
- **Rəngli şarlar** — toxunulan şar partlayır, rəngin adı görünür.
- **Ulduz say** — 1-dən 10-a qədər səviyyələr, say və sözü göstərilir.
- **Rəngli izlər** — hərəkət yumşaq, sönən rəngli iz buraxır.
- **Sabun köpükləri** — yavaş qalxan köpüklər, toxunanda yumşaq səs.
- **Rəngi tap** — yalnız adı çəkilən rəngdəki dairələr partlayır.
- **Fiqurlar** — dairə, kvadrat, üçbucaq, ulduz, ürək arasında adı çəkiləni tapmaq.
- **Musiqi pilləsi** — səkkiz rəngli pillə, hər birinin öz notu.
- **Gizli şəkil** — hərəkətlə örtük silinir, altındakı şəkil açılır.
- **Futbol** — topu vurub qapılardan birinə salmaq.

## Terapevtik əsas

Oyunlar özləri təsdiqlənmiş terapiya protokolu deyil. Onlar beynəlxalq dəlil bazasında olan praktikaların prinsipləri ilə qurulub və mütəxəssisin apardığı seansda alət kimi istifadə üçündür. Əsas mənbə NCAEP-in 2020 icmalıdır (Steinbrenner və b., UNC): 972 tədqiqat əsasında autizmli uşaqlar üçün 28 sübuta əsaslanan praktika.

| Oyun | Praktika (NCAEP 2020) | Oyunda necə tətbiq olunur |
|---|---|---|
| Balıq gölü, Rəngli izlər, Sabun köpükləri | Sensory Integration® | Bütün bədənlə sensor-motor oyun, səbəb–nəticə əlaqəsi |
| Rəngli şarlar, Futbol | Exercise and Movement | İri motorika, göz–əl və göz–ayaq koordinasiyası |
| Ulduz say | Visual Supports, Reinforcement | Rəqəm və söz vizual göstərilir, hər səviyyədən sonra mükafat |
| Rəngi tap, Fiqurlar | Discrete Trial Training, Prompting, Time Delay | Qısa təlimat → cavab → mükafat. 5 saniyə düzgün cavab olmasa, düzgün obyektlər parıldayır (ipucu). Səhv cavab cəzalandırılmır |
| Musiqi pilləsi | Music-Mediated Intervention | Hərəkətlə not çalmaq, səs–hərəkət əlaqəsi |
| Gizli şəkil | Exercise and Movement, Reinforcement | Davamlı hərəkət, açılan şəkil mükafat rolunu oynayır |

**Sakit rejim** səs həcmini və vizual effektləri azaldır. Sensor həssaslığı olan uşaqlar üçün stimulun dozasını tənzimləmək sensor inteqrasiya yanaşmasının əsas prinsiplərindəndir.

Qeyd: NCAEP-dəki Sensory Integration® dəlili təlim keçmiş erqoterapevtin apardığı Ayres metoduna aiddir. Oyun bu metodu əvəz etmir, yalnız onun daxilində istifadə oluna bilər.

## Rejimlər

- **Proyektor** — oyun döşəməyə və ya divara salınır, arxa kamera hərəkəti izləyir, kalibrləmə tələb olunur.
- **Güzgü** — ekran uşağın qarşısında durur, ön kamera onu güzgü kimi göstərir, oyun obyektləri görüntünün üstündədir. Proyektor və kalibrləmə lazım deyil.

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
