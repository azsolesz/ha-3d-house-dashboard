# AI-prompt: a házdashboard a saját házamra

Ezt a szöveget add egy kódolni tudó AI-asszisztensnek (pl. Claude Code), amely eléri a mappát és – ha lehet – a Home Assistantodat.
A szögletes zárójeles részeket töltsd ki, vagy hagyd, hogy az AI kérdezze meg.

---

Egy Home Assistant-dashboardot kell a saját házamra igazítanod. A kód ebben a mappában van; olvasd el előbb a `README.md`-t, a
`BLENDER.md`-t és ezt a promptot végig. A kód egy másik házra készült: az eszköznevek benne kitaláltak (pl. `switch.nappali_mennyezet_light`,
`cover.nappali_shutter`), a szobák és a 3D-s helyek az ottani házé vagy semleges alapértékek.

**A házam:** [szintek: pl. földszint + emelet + pince / egyszintes] · [szobák listája] · [a HA címe a helyi hálón] · [falitablet típusa,
felbontása] · [van-e már 3D-modellem / alaprajzom, milyen formában].

**Szabályok, amelyeket végig tarts be:**
1. A házam élő rendszer. Próba, mérés semmit nem kapcsolhat (lámpát, redőnyt, szirénát, kaput) – szolgáltatást ne hívj, csak olvass
   (`/api/states`, a WebSocket `get_states`, `config/entity_registry/list`).
2. Minden módosítás előtt írd le röviden, mi változna miről mire, és várd meg az igenemet. A HA-ban (erőforrások, irányítópult,
   `www` mappa) csak külön, egyértelmű igennel módosíts; előtte mentsd el, ami ott volt.
3. Ne találj ki eszköznevet: minden `entity_id`-t a HA-ból ellenőrizz, mielőtt beírod.
4. A `config/www` (`/local`) bejelentkezés nélkül olvasható: oda csak a lefordított csomag és a modell kerülhet, semmi személyes.
5. Ami nem egyértelmű, kérdezd meg; ne találgass. Lépésenként jelents röviden, egyszerű nyelven.

**Lépések:**

1. **Felmérés (csak olvasás).** Kérd le az eszközeimet a HA-ból (állapotok, nevek, területek). Készíts egy táblázatot a kód
   `src/common/model/entities.js` és `src/common/model/house.js` minden kitalált neve mellé: melyik az én megfelelőm, vagy nincs ilyenem.
   Keresd meg a kódban összerakott neveket is (a forrásban: `` `cover.${…}_shutter` ``, `` `sensor.${…}_moving` ``,
   `` `button.${…}_ptz_up` ``, `` `binary_sensor.ac_heat_${…}_demand` ``, `` `sensor.${…}_battery_level` ``, `` `camera.${…}` ``, `endsWith("_contact")`):
   ezeknél vagy a HA-ban nevezem át az eszközt a mintára (sablonérzékelővel is lehet), vagy a kódot igazítod az én neveimhez – kérdezd meg,
   melyiket szeretném. A hiányzó funkciókat (pl. nincs robotporszívó, kamera, riasztó) kapcsold ki a beállításban vagy a ház-adatban,
   ne hagyj hivatkozást nem létező eszközre.
2. **Szintek és szobák.** A `house.js` `FLOORS`, `ROOMS`, `CAMS` szerkezetét írd át a házamra (szintkulcsok: `foldszint`, `emelet`,
   `kulso` = kívülről, `szuterin`). Ha nincs pince vagy emelet, nézd át, hol számít a kód a szintekre (`engine/constants.js`,
   `engine/camera.js`, `dashboard/floors.js`, `dashboard/level-switch.js`, `house-view/stage.js`), és javasolj minimális módosítást.
   A szobaneveket a `house-view/room-geometry.js` `ROOM_ALIAS` / `TAP_ONLY_ROOMS` is használja. A lámpaszűrő (`engine/constants.js`
   `isLamp`) azt dönti el, mely kapcsolók számítanak lámpának – igazítsd a neveimhez.
3. **3D-modell.** Ha még nincs modellcsomagom, a `BLENDER.md` 7. pontjának promptjával készíttesd el (Blenderben dolgozó AI-val vagy
   kézzel), az 1. lépés táblázata alapján (redőnyök, nyitásérzékelők, lámpakörök `entity_id`-jai). Ellenőrizd a kész csomagot:
   a `manifest.json` minden térképfájlja létezik, a `circuit` / `cover` / `nyilo` csomópontok `entity_id`-jai léteznek a HA-ban.
4. **Geometria a kódban.** A modellből: `src/house-view/rooms.json` (szobakörvonalak), `src/engine/data/view-cameras.json`
   (nézetkamerák), `engine/constants.js` (`HOUSE_BOUNDS`, `ORBIT_PIVOT_*`), a jelölők `x` / `y` helye és az `at` pontok a `house.js`-ben,
   a TV-képernyők a `common/domain/tv.js`-ben, a pincelejáró gödrének téglalapja (`engine/loader.js` `PIT` / `LIP`, `engine/framing.js`,
   `engine/shaders.js`; ha nincs pincelejáró, maradhat a mostani, házon kívüli érték). Ahol lehet, számold ki a modellből (szkripttel), ne becsüld.
5. **Fordítás.** `npm install`, `npm run build`. Hiba esetén javítsd, és mondd el, mi volt.
6. **Próba a HA nélkül, majd a HA-ban.** Előbb egy próbaoldalon (helyi kiszolgálóval, kitalált állapotokkal), utána – az igenemmel –
   a `config/www/house/` mappába (külön próbamappába, pl. `www/house/test/`), egy külön próba-irányítópulttal. Nézd meg képernyőképen
   tableten, gépen és telefonon; a böngésző konzolján ne legyen hiba.
7. **Beállítás.** Az `examples/dashboard-main/base.json` alapján írd meg a saját beállításomat (a neveimmel, a modellem útvonalával:
   `card.model_path`), a „Több” oldalakat csak azokkal a kártyákkal, amelyekhez van eszközöm és telepített bővítményem.
8. **Élesítés (külön igennel).** Erőforrások felvétele (`README.md`: Fordítás és telepítés), a `?v=` szám emelése minden új fordításnál,
   a falitablet frissítése. Írd le, hogyan tudok visszaállni az előző állapotra.
9. **Leírás.** A végén egy rövid `MY_HOUSE.md`: mit igazítottál, mely eszközök hiányoznak, mi maradt nyitva.

---

Tipp: a munka nagyobbik része a 3D-modell (napok), a kód igazítása egy-két nap. Kezdd egy szinttel és néhány lámpával; ha az
működik, jöhet a többi.
