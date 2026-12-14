# Házdashboard Home Assistanthoz – valós idejű 3D-s házzal

Teljes képernyős Home Assistant-dashboard (falitabletre, gépre, telefonra), amelynek a közepén a saját házad 3D-s modellje van. A ház élő:
a lámpák a valódi beégetett fényükkel gyulladnak fel, a redőnyök lemennek, az ablakok kinyílnak, a nap és az éjszaka látszik rajta, és a
szobákra koppintva nyílnak a vezérlők. Körülötte saját kártyák: időjárás, naptár, személyek, bevásárlólista, kamerák, riasztó.

> Ez egy működő otthoni rendszer kódja, megosztva. **Nem beállítható termék**: a saját házadra a kód adatfájljainak átírásával
> igazítod, és kell hozzá a saját házad 3D-modellje (Blenderben). Ehhez segít az [`AI_PROMPT.md`](AI_PROMPT.md) és a [`BLENDER.md`](BLENDER.md).
> Az eredeti ház alaprajza és eszköznevei nincsenek benne: az eszköznevek kitaláltak, a szobák helye semleges alapérték.

## Mit tud

**A 3D-s ház (főoldal közepe)**
- Szintenként (pl. földszint, emelet) és kívülről nézhető, ujjal forgatható, nagyítható; a szintek között animált váltás.
- Lámpák: minden lámpakör saját, Blenderben beégetett fénytérképpel – a bekapcsolt lámpa a valódi fényfoltját veti a szobára.
- Napszak: nappali és éjszakai fény, a redőnyök állása szerint (a beeső napfény redőnyönként külön réteg).
- Redőnyök a valódi állásukban, mozgás közben is; nyitásérzékelős ablakok és ajtók kinyílnak; huzat a nyitott ablakoknál.
- Szobajelölők állapotgyűrűvel (lámpa, fűtés, riasztás); hosszú nyomás a jelölőn: a szoba lámpái.
- Hő- és páratérkép a szobákra vetítve; a klíma légárama, a radiátorok és a kazán jelzése.
- Robotporszívó a képen (útvonal, takarított sáv), TV-képernyőn a futó alkalmazás logója, kuka a szállítás napján.
- Kamerapontok: élőkép (go2rtc), PTZ-vezérlés, reflektor, sziréna, Frigate-eseménynapló a kamera képén, személyészlelésnél beúszó élőkép.

**Felugró ablakok:** szobaablak (lámpák, redőny, klíma, kamera, porszívó, eszközök), lapozva nyíló alablakok, kamera- és naplóablak,
eszközablak; minden ablak a koppintott ikonból nő ki.

**Keret:** óra és dátum, személyek (otthon / távol, telefon akkuja), értesítés-chipek, időjárás-háttér (eső, hó, köd, villám, évszakos jelenet),
dokk (szintek, hőtérkép, kapu, riasztó PIN-nel, összes redőny, bevásárlás), „Több” menü saját oldalakkal (redőnyök, fűtés, rendszer, beállítások),
képernyővédő, visszavonható műveletek.

**Saját kártyák** (más dashboardon is használhatók): `house-weather-card`, `house-forecast-card`, `house-calendar-card`, `house-month-card`,
`house-clock-card`, `house-person-card`, `house-person-detail-card` (testsúly, testösszetétel), `house-shopping-card`, `house-covers-card`,
`house-device-card`, `house-thermostat-tile`, `house-heating-flow-card` (fűtési folyamatábra), `house-doorbell-card`, `house-zigbee-card`,
`house-guest-wifi-card`, `house-settings-card`, `house-section-card`, `house-energy-card` (fogyasztás és költség nap / hét / hónap / év bontásban),
`house-bills-card` (befizetendő számlák), `house-reminders-card` (emlékeztetők és időzítők), `house-notifications-card` (értesítések),
`house-day-card` (a nap összesítője: „Mi történt?”), `house-maintenance-card` (mentés és frissítések).

**Szobapanel** (`house-room-panel`): egy szobai tablet egyetlen kártyája – lámpák, redőny, klíma, porszívó, időjárás, a szoba hangulata.

**Égbolt-háttér** (`house-sky`): napszak és időjárás szerinti égbolt a dashboardok mögé.

## Követelmények

- Home Assistant (2025 vagy újabb), egy böngésző WebGL-lel (falitableten Fully Kiosk Browser vagy Chrome).
- A saját házad 3D-modellje a [`BLENDER.md`](BLENDER.md) szerint (GLB + fénytérképek + `manifest.json`).
- Node.js 20+ a fordításhoz (a saját gépeden vagy a HA-n).
- Amit a kód használ, ha van (ami hiányzik, az a funkció egyszerűen nem jelenik meg):
  Frigate + go2rtc (kamerák, napló), Alarmo (riasztó), browser_mod (a tablet frissítése, tartalék felugró ablak), kiosk-mode (fejléc nélkül),
  a „Több” oldalakon mushroom, auto-entities, card-mod, Music Assistant kártya; a Számlák ablakhoz a Rezsikövető (`hu_rezsi`), az emlékeztetőkhöz egy
  `todo` lista. A kártyák beállítása a fájljuk fejlécében olvasható (`src/cards/*.js`).
- Ha PIN-kódot használsz (`"pin": true` egy oldalon, illetve a riasztó), két szkript kell a HA-ban, válaszadással (`response_variable`), hogy a kód
  ne jusson le a böngészőbe: `script.dashboard_settings_pin_check` – kap: `code`, válasza: `{ ok: true | false, len: a kód hossza }` (kód nélkül hívva
  csak a hossz számít); `script.dashboard_alarm_pin_length` – válasza: `{ len: a riasztókód hossza }`. Ha nincs meg a második, az `alarm_pin_len` beállítás számít.

## Felépítés

```
src/
  entries/      belépési pontok: cards.js (saját kártyák), dashboard.js (főoldal), loader.js (kis betöltő)
  common/       közös: ha-compat.js (MINDEN Home Assistant-függés csak itt), model/ (a ház adatai), animációk, ikonok, dizájn
    model/entities.js   ← a te eszközneveid (egy helyen, név szerint: E.gasBoiler …)
    model/house.js      ← a te házad: szintek, szobák, jelölők helye, kamerák, lámpakörök, redőnyök
  engine/       3D-motor (three.js): betöltés, fénytérképek, lámpakörök, redőnyök, nézetek, kamera
    data/view-cameras.json  ← a szintnézetek kamerái (a Blenderből)
  camera/       saját kameraelem (go2rtc / MSE / WebRTC)
  cards/        a saját kártyák
  house-view/   a 3D-s ház kártyája (egy szint): jelölők, felugró ablakok, kamerák, porszívó …
    rooms.json  ← a szobák körvonala szintenként (a modellből; most kitalált rácsminta)
  dashboard/    a keret: fejléc, dokk, oldalak, szintváltás, elrendezés
  room-panel/   a szobapanel
  sky/          az égbolt-háttér
examples/dashboard-main/  a főoldal Lovelace-beállítása (kitalált nevekkel) – kiindulásnak
tools/                    ellenőrzők: rétegszabály, típusellenőrzés, egységtesztek (npm run check)
```

Rétegek (egy irányba függnek): `common` semmitől; `engine`, `camera` csak a `common`-tól; `cards` a `common` + `camera`; `house-view` a
`common` + `engine` + `camera`; `dashboard` a `common` + a `house-view` nyilvános felülete; `room-panel`, `sky` csak a `common`-tól.
A házkép és a keret egy kis magból és önálló részekből áll: egy rész a maggal csak a neki átadott felületen (host) beszél.

## Fordítás és telepítés

```bash
npm install
npm run build            # → dist/  (vagy: node build.mjs <kimeneti mappa>)
```

1. A `dist/` tartalmát másold a HA `config/www/house/` mappájába (a böngészőben: `/local/house/`).
2. A 3D-modellcsomagot a `config/www/render/my_house/` mappába (lásd BLENDER.md), az Inter betűtípust a `config/www/fonts/inter/` mappába
   (`inter-latin.woff2`, `inter-latin-ext.woff2` – a pontos neveket a `src/common/fonts.js` mutatja).
3. Beállítások → Irányítópultok → Erőforrások:
   - `/local/house/house-cards.js?v=1` – JavaScript-modul
   - `/local/house/house-loader.js?v=1` – JavaScript (a főoldal; a `house-dashboard.js`-t magától tölti)
   - `/local/house/house-sky.js?v=1` – JavaScript-modul (ha kell az égbolt)
   - `/local/house/house-room-panel.js?v=1` – JavaScript (ha van szobapanel)
   Új fordítás után a `?v=` számot emeld, különben a böngésző a régit tartja meg. A kártyák és a betöltő egy mappában legyen: ha valamelyik csomag
   letöltése hálózati hiba miatt elakad, a betöltő magától újrapróbálja (a kártyacsomagot is).
4. Új irányítópult, „panel” nézet, egy kártya: `type: custom:house-dashboard` – a teljes beállítás mintája az
   `examples/dashboard-main/base.json` (a `card.model_path` a modellcsomagod útvonala).

> A `/local` (a `www` mappa) bejelentkezés nélkül is olvasható a hálózatodon: oda ne tegyél semmi személyeset (neveket, címet, kulcsot).

## A saját házadra igazítás – röviden

1. **Eszközök:** `src/common/model/entities.js` (a több helyen használt nevek) és `src/common/model/house.js` (szobánként: lámpák, redőny,
   klíma, érzékelők). A kitalált nevek helyére a te `entity_id`-jaid kerülnek. A kód néhány nevet összerak (pl. `cover.<szoba>_shutter`,
   a mozgásjelző `sensor.<redőny>_moving`, PTZ-gombok `button.<kamera>_ptz_up`) – ezeknél a minta számít.
2. **Szintek és szobák:** a szintek kulcsai (`foldszint`, `emelet`, `kulso` = kívülről, `szuterin`) és a szobák azonosítói a `house.js`-ben; ha más a házad
   (pl. egyszintes), a szintválasztó és a nézetek is igazítást kérnek (`engine/constants.js`, `dashboard/floors.js`).
3. **Modell és geometria:** a BLENDER.md szerinti csomag; a `rooms.json`, a `view-cameras.json`, a `HOUSE_BOUNDS` / `ORBIT_PIVOT`
   (`engine/constants.js`), a jelölők `x` / `y` helye a `house.js`-ben (a kép százalékában), és ha van pincelejáród, a gödör téglalapja
   (`engine/loader.js` `PIT` / `LIP`, `engine/framing.js`, `engine/shaders.js` – most a házon kívülre téve, vagyis kikapcsolva).
4. **Beállítás:** az `examples/dashboard-main/` a saját neveiddel.

Mindezt lépésről lépésre végigviszi egy AI-asszisztens az [`AI_PROMPT.md`](AI_PROMPT.md) alapján.

## Próbák

```bash
npm install
npm run check            # rétegszabály + típusellenőrzés + egységtesztek
```

- `tools/layers.mjs` – a rétegek iránya (lásd Felépítés), körkörös import nincs, a házkép és a keret önálló részei csak a nekik átadott felületet használják.
- `tools/typecheck.mjs` – TypeScript-ellenőrzés a JavaScript-forráson (nem fordít, csak hibát keres: elírt mezőnév, nem létező függvény).
- `tools/test/` – egységtesztek a Node beépített tesztfuttatójával (formázás, időjárás, redőny, kapu, kameranapló, testösszetétel …).

## Licenc

MIT – lásd [`LICENSE`](LICENSE). Az idegen összetevők (go2rtc lejátszó, Solar ikonok, three.js, Inter): [`THIRD_PARTY.md`](THIRD_PARTY.md).
