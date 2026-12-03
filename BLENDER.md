# A 3D-modell: mi kell hozzá, és hogyan készül Blenderben

A dashboard nem valós időben számolja a fényt: a ház minden fénye **előre be van égetve** (Cycles) képekbe, a böngésző ezeket
keveri össze a pillanatnyi állapot szerint (napszak, redőnyök, égő lámpák). Ettől néz ki egy tableten is „renderelt képnek”, és ettől
gyors. A modellcsomagot neked kell elkészítened a saját házadról – a kód a lent leírt fájlokat, neveket és mezőket várja.

## 1. A munkafolyamat röviden

1. **A ház modellje Blenderben** (falak, födémek, tető, ablakok, ajtók, redőnyök, bútorok, lámpatestek, terep). Kiindulhatsz alaprajzból,
   Sweet Home 3D-ből, IFC-ből – a lényeg a méretarány (1 egység = 1 méter) és a tiszta szerkezet.
2. **Szétválogatás:** minden elem kap egy szintet és egy fénytérkép-atlaszt (lent: „Csomópontok”).
3. **Fénytérkép-UV:** minden atlasz elemei egy közös, átfedés nélküli második UV-csatornára (`uv1`) kerülnek.
4. **Sütés (Cycles):** az alapfények (nappal, éjszaka, redőnyönként a napfény, nézetenként a többlet) és **lámpakörönként külön** egy-egy
   kép; csak a szórt megvilágítás, szín nélkül (az alapszín külön textúra).
5. **Exportálás:** `haz.glb` (glTF, a csomópontok extráival) + `lm_*.webp` képek + `manifest.json`.
6. **A HA-ba:** a csomag mappája a `config/www/render/<név>/`, a dashboard beállításában `card.model_path: /local/render/<név>`.

Hardver: a sütés GPU-val (OptiX / CUDA) órák, CPU-val akár egy nap. Egy átlagos családi háznál 100–150 ezer háromszög, ~100 kép.

## 2. A csomag fájljai

```
my_house/
  manifest.json        a csomag leírása (lent) – a motor ebből tudja, mi hol van
  haz.glb              a modell (glTF bináris); opcionálisan mellé haz.glb.br / haz.glb.gz (a HA tömörítve adja, ha a böngésző kéri)
  lm_day_1.webp …      fénytérképek: lm_<név>_<atlasz>.webp
  sizes.json, sizes/   opcionális: előre kicsinyített fénytérképek (1024 / 2048) – nélküle a böngésző kicsinyít, csak lassabban tölt be
```

## 3. `haz.glb` – a csomópontok

A modell elemei (mesh-csomópontok) a glTF `extras` mezőjében (Blenderben: egyedi tulajdonságok, „Custom Properties”, exportáláskor
„Include → Custom Properties”) mondják meg, mik ők:

| Extra | Érték | Mit jelent |
|---|---|---|
| `floor` | `Kint`, `Szuterin`, `Földszint`, `Emelet`, `Tető` | melyik szinthez tartozik (a szintnézet ez alapján rejti / vágja) |
| `atlas` | `1`, `2`, `3` | melyik fénytérkép-atlaszt használja (1: kint + tető + pince, 2: földszint, 3: emelet) |
| `glass` | `true` | üveg (áttetsző, nincs fénytérképe) |
| `cover` | redőny `entity_id` | redőnypáncél – a motor a redőny állása szerint vágja (`manifest.redonyok`) |
| `lamella` | `true` | redőnylamella-panel (saját ismétlődő textúrával) |
| `circuit` | lámpa `entity_id` (`light.*` / `switch.*`) | lámpatest: égő lámpánál világít (az anyag `emissive_color` extrája a színe) |
| `jelzo`, `circuit` | `klima` / `radiator` / …, az állapotot adó `entity_id` | jelzőcsík (klíma fűt / hűt, radiátor megy); az anyag extrái: `szin`, `szin_futes`, `szin_hutes`, `alfa_alul_felul` |
| `nyilo` | `true` | nyíló ablakszárny / ajtólap; mellé: `nyilo_erzekelo` (a nyitásérzékelő `entity_id`-ja), `nyilo_tengely_nyitas` (a zsanér tengelye, [x,y,z]), `nyilo_javasolt_fok` (fok), `nyilo_tipus` (`ajto` / `ablak`) |

Továbbá:
- Az alapszín-textúra az `atlasz_<n>` nevű anyagon (atlaszonként egy közös alapszín-kép, a fő UV-n).
- A fénytérképek UV-ja a második UV-csatorna (`uv1` / Blenderben a második UV map).
- A földszint födémje `szint_foldszint` nevű csomópont (a motor a peremét külön kezeli a szintnézetben).
- Tengelyek: glTF +Y felfelé, méterben (a Blender exportáló alapból ezt adja: Blender Z → glTF Y).

## 4. A fénytérképek

**Kódolás:** WebP (q 90 körül), RGB. Visszafejtés: `megvilágítás = srgb_to_linear(képpont / 255) × skála` – a skála képenként más (a
`manifest.json`-ban). A végső szín = alapszín × (alapfény + az égő körök összege), lineárisan; a megjelenítő tónusleképez (AgX-szerűen).

**A szükséges képek** (`<név>` a `manifest.fenyterkepek` kulcsa, a fájl `lm_<név>_<atlasz>.webp`):

| Név | Mi van benne |
|---|---|
| `day_zart` | nappal, minden redőny leengedve |
| `nap_<redőny entity_id>` | ugyanez a többlet, ha csak az az egy redőny nyitva (a motor a nyitottság szerint keveri) |
| `day` | nappal, minden nyitva (Kívül nézethez) |
| `night` | éjszaka, minden lámpa nélkül (hold, égbolt) |
| `night_belso`, `night_teto` | éjszakai belső / tetőréteg |
| `day_nezet_<szint>`, `night_nezet_<szint>` | szintnézetben a rejtett felső szintek árnyéka nélküli többlet (`foldszint`, `emelet`) |
| `<lámpa entity_id>` | egy lámpakör fénye egyedül (több lámpa egy körben: az `entity_id`-k vesszővel) |

Ajánlott felbontás: alap 4096 px (a motor 2048-ra kicsinyít), lámpakör 2048 px. Sütéskor: max ~8 visszaverődés, zajszűrés (OIDN albedó +
normál segédlettel), a szigetek körül 8–12 px kitöltés (mipmap-biztos), a redőnypáncél a sugaraknak láthatatlan, de a saját fénye beégetve.

## 5. `manifest.json` – amit a motor olvas

```json
{
  "glb": { "fajl": "haz.glb", "bajt": 12000000 },
  "kalibracio": { "nyitottsagi_gorbe": { "cover.nappali_shutter": [[0, 0], [0.5, 0.35], [1, 1]] } },
  "redonyok": { "lista": [
    { "entitas": "cover.nappali_shutter", "origo_glb_xyz": [0, 2.4, -5], "pancel_magassag_m": 1.5, "nap_terkep": "nap_cover.nappali_shutter" }
  ] },
  "fenyterkepek": {
    "day_zart": { "atlaszok": { "1": { "fajl": "lm_day_zart_1.webp", "px": 4096, "skala": 4.6 }, "2": { "fajl": "lm_day_zart_2.webp", "px": 4096, "skala": 4.8 } } },
    "light.nappali_1": { "atlaszok": { "2": { "fajl": "lm_light.nappali_1_2.webp", "px": 2048, "skala": 2.1 } } }
  }
}
```

- `glb.bajt`: a `haz.glb` mérete (a betöltésjelzőhöz).
- `redonyok.lista`: redőnyönként az origó (a nyílás felső élének közepe, glTF-koordinátában), a páncél magassága és a napfény-térkép neve.
- `kalibracio.nyitottsagi_gorbe`: redőnyönként a nyitottság → napfény-súly pontjai (ha nincs, lineáris).
- `fenyterkepek`: minden kép atlaszonként: fájl, eredeti felbontás (`px`), skála.

## 6. A kódban a házhoz tartozó adatok (a modell elkészülte után)

| Fájl | Mit kell beírni |
|---|---|
| `src/house-view/rooms.json` | szintenként a szobák körvonala alulnézetben (`{ "Földszint": { "elev": 0, "rooms": [{ "name": "Nappali", "pts": [[x, z], …] }] } }`, glTF x / z méterben) – a szobanév egyezzen a `house.js` szobáinak nevével |
| `src/engine/data/view-cameras.json` | a szintnézetek alapkamerái (`foldszint`, `emelet`, `szuterin`, `kulso`): Blender-kamera helye (`loc`), forgatása (`rot`, radián), `lens`, `shift` |
| `src/engine/constants.js` | `HOUSE_BOUNDS` (a ház befoglaló doboza méterben), `ORBIT_PIVOT_XZ` / `ORBIT_PIVOT_Y` (a forgatás középpontja, a szintek magassága) |
| `src/common/model/house.js` | a jelölők helye (`x`, `y`: a szintnézet képének százalékában), 3D-s pontok (`at`: glTF [x, y, z]), a kuka helye (`TRASH_AT`) |
| `src/common/domain/tv.js` | a TV-képernyők négy sarka a nézet képén (%) |
| `src/engine/loader.js`, `framing.js`, `shaders.js` | a pincelejáró gödrének téglalapja (x / z, méterben) – a talajszint alatt csak ez látszik; ha nincs, maradhat a házon kívüli alapérték |

## 7. Prompt egy Blenderben dolgozó AI-nak

> Egy Home Assistant-dashboardhoz kell a házam 3D-modellcsomagja. A csomag elvárásait a mellékelt BLENDER.md írja le (fájlok, a
> csomópontok `extras` mezői, a fénytérképek nevei és kódolása, a `manifest.json`). A házam adatai: [alaprajz / meglévő modell],
> szintek: [..], szobák: [..], redőnyös ablakok: [.. + a redőny entity_id-ja], nyitásérzékelős ablakok / ajtók: [.. + entity_id], lámpakörök:
> [lámpatest → entity_id], klíma / radiátor jelzők: [..]. Lépések: (1) a modell rendbetétele méterben, a szintek és atlaszok kiosztása;
> (2) második UV-csatorna atlaszonként, átfedés nélkül; (3) Cycles-sütés a BLENDER.md 4. pontja szerint (alap- és lámpakör-térképek, OIDN,
> kitöltés); (4) glTF-export az extrákkal, WebP-képek, `manifest.json` a skálákkal; (5) önellenőrzés: minden `circuit` / `cover` / `nyilo`
> csomóponthoz van-e térkép / manifest-bejegyzés, a skálák és fájlnevek egyeznek-e, nincs-e fekete vagy kiégett kép. Minden lépés után
> mutass előnézetet, és kérdezz, ha egy elem besorolása nem egyértelmű.
