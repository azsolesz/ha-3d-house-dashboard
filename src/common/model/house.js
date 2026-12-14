// common/model/house.js – a ház modellje: szintek, szobák (ROOMS), kamerák helye (CAMS), rétegek, kuka.

import { E } from "./entities.js";

export const on = (e) => (h) => h.states[e]?.state === "on";
export const any = (...fs) => (h) => fs.some((f) => f(h));
// redőny lehúzottsága 0 (fent) … 1 (lent), 10 %-os lépésekben (ennyi állás van renderelve); pozíció nélkül a zárt állapot = 1
export const coverFrac = (e) => (h) => {
  const s = h.states[e];
  if (!s) return 0;
  const p = s.attributes.current_position;
  if (typeof p !== "number") return s.state === "closed" ? 1 : 0;
  const f = Math.round((100 - p) / 10) / 10;
  return f >= 1 ? 1 : f <= 0 ? 0 : f;
};
export const PRINTING = ["printing", "nyomtat", "processing", "busy"];
export const printing = (e) => (h) => PRINTING.includes(String(h.states[e]?.state).toLowerCase());
export const boilerActive = any(on(E.gasBoiler), on(E.heatingMixedActive));

export const lightLayer = (e) => ({ file: e, kind: "light", show: on(e) });

// a fali kapcsoló esti fénye (a Sonoff kapcsoló saját LED-je, light.*_esti_feny): a kapcsolóval azonos eszköz light.* entitása (az
// _effect_* fények nélkül). A 2–3 csatornás kapcsolónál a névből levezetés nem működött, ezért az eszközből olvassuk. null = nincs esti
// fénye (pl. Zigbee relé, konnektor).
const MOOD = new WeakMap();
export const moodOf = (h, e) => {
  if (!h || !e?.startsWith("switch.")) return null;
  let m = MOOD.get(h.entities);
  if (!m) MOOD.set(h.entities || {}, (m = new Map()));
  if (!m.has(e)) {
    const dev = h.entities?.[e]?.device_id;
    m.set(e, (dev && Object.values(h.entities).find((x) => x.device_id === dev && x.entity_id.startsWith("light.") && !/_effect_/.test(x.entity_id))?.entity_id) || null);
  }
  return m.get(e);
};
export const displayLayer = (e) => ({ file: e, kind: "display", show: on(e) });
// room: a szoba maszkja (maszkok.json azonosító) – ha meg van adva, a radiátor fénye csak a szobán belül látszik (pl.
// az ablak alatti radiátor ne világítson rá a redőnyre)
export const radiatorLayer = (e, room) => ({ file: e, kind: "display", show: on(e), room });
// facade: a réteg csak homlokzati páncél (nincs benne szobasötétítés)
export const coverLayer = (e, facade) => ({ file: e, kind: "cover", facade: !!facade, frac: coverFrac(e), show: (h) => coverFrac(e)(h) > 0 });
// a lámpa / radiátor / TV fénye a lehúzott, belülről látott redőny páncélján (<entitás>.redony.webp, a teljesen lent renderelt
// páncélon): a kártya az aktuális állás páncéljára vágja (_panelMask); a lámpa saját rétege mellett adódik hozzá. A gombon nem számít.
export const glowOnCover = (c) => (l) => ({ ...l, sfx: ".redony", cover: c, nocount: true, show: (h) => l.show(h) && coverFrac(c)(h) > 0 });
export const CENTRAL = E.hvacCentral;
// az Agy állapotai, amikor klíma fűt (HEAT_HYBRID: a klíma mellé a gáz is besegít)
export const CLIMATE_HEATING_STATES = ["HEAT_AIR", "HEAT_HYBRID"];
export const diningRadiatorLayer = {
  file: "binary_sensor.etkezo_radiator_on",
  kind: "display",
  show: any(on(E.diningRadiatorHeating), boilerActive),
};

// nem lámpa, a forgatott Kívül nézet sem kezelheti fényrétegként (a fájllistában benne van)
export const NOT_A_LAMP = new Set(["switch.nappali_switch"]);

// a váltókapcsoló-párok (automations.yaml, „Váltókapcsoló – …”, sablon: blueprints/automation/sajat/valtokapcsolo.yaml). A pár két
// tagja ugyanaz a lámpa: a „Lámpák ki” számlálója (haz-nappali _lightsOn) egynek veszi. Új pár esetén ide is fel kell venni.
export const MULTIWAY_SWITCH_PAIRS = [
  ["switch.efolyoso_mennyezet_light", "switch.emelet_switch"],
  ["switch.nappali_falilampa_light", "switch.foldszint_switch_5"],
  ["switch.nappali_mennyezet_light", "switch.foldszint_switch_6"],
  ["switch.eloszoba_bejarat_light", "switch.kint_elso_bejarat_light"],
  ["switch.foldszint_switch_3", "switch.kint_hatso_bejarat_light"],
  ["switch.konyha_mennyezet_light", "switch.foldszint_switch_4"],
  ["switch.etkezo_mennyezet_light", "switch.foldszint_switch"],
  ["switch.folyoso_lepcso_light", "switch.emelet_switch_2"],
  ["switch.folyoso_mennyezet_light", "switch.foldszint_switch_2"],
];
// a pár közös kulcsa (az első tag); ami nem pártag, az saját maga
const MULTIWAY_SWITCH_KEYS = new Map(MULTIWAY_SWITCH_PAIRS.flatMap(([a, b]) => [[a, a], [b, a]]));
export const multiwaySwitchKey = (e) => MULTIWAY_SWITCH_KEYS.get(e) || e;

export const FLOORS = {
  foldszint: {
    name: "Földszint",
    layers: [
      // inside: a redőnyt belülről látjuk (a lámpa a páncél belső oldalát világítja, ott nincs fényvágás)
      ...["nappali", "gyerekszoba", "haloszoba"].map((r) => ({ ...coverLayer(`cover.${r}_shutter`), inside: r !== "nappali" })),
      radiatorLayer("binary_sensor.nappali_radiator_on"),
      radiatorLayer("binary_sensor.gyerekszoba_radiator_on"),
      radiatorLayer("binary_sensor.haloszoba_radiator_on"),
      diningRadiatorLayer,
      // a klímák működését a légáramlás-effekt mutatja (AIR); a klíma alatti LED-réteg nincs használatban a nappali TV fénye a
      // renderben élesen a szoba határáig ér: lágy szélű maszkkal (a szobamaszkból szűkítve, elmosva) elhalványul
      displayLayer(E.tvLivingOn),
      displayLayer(E.tvHallOn),
      displayLayer("binary_sensor.nappali_state"),
      { ...displayLayer("switch.house_switch_20"), file: "switch.haloszoba_switch" },
      { ...displayLayer("switch.gyerekszoba_switch_3"), file: "switch.gyerekszoba_switch" },
      ...[
        "switch.nappali_mennyezet_light",
        "switch.nappali_falilampa_light",
        "switch.konyha_mennyezet_light",
        "switch.konyha_munkapult_light",
        "switch.etkezo_mennyezet_light",
        "switch.etkezo_led_light",
        "switch.folyoso_lepcso_light",
        "switch.folyoso_mennyezet_light",
        "switch.eloszoba_mennyezet_light",
        "switch.kint_elso_bejarat_light",
        "switch.kint_hatso_bejarat_light",
        "switch.kint_udvar_light",
        "switch.gyerekszoba_mennyezet_light",
        "switch.gyerekszoba_kislampa_light",
        "switch.haloszoba_mennyezet_light",
        "switch.wc_mennyezet_light",
        "switch.furdo_mennyezet_light",
        "switch.mosokonyha_mennyezet_light",
      ].map(lightLayer),
      ...[lightLayer("switch.gyerekszoba_mennyezet_light"), lightLayer("switch.gyerekszoba_kislampa_light"), radiatorLayer("binary_sensor.gyerekszoba_radiator_on")]
        .map(glowOnCover("cover.gyerekszoba_shutter")),
      ...[lightLayer("switch.haloszoba_mennyezet_light"), displayLayer(E.tvHallOn), radiatorLayer("binary_sensor.haloszoba_radiator_on")]
        .map(glowOnCover("cover.haloszoba_shutter")),
    ],
    weather: true, // idojaras.<ho|eso>.<day|night>
  },
  emelet: {
    name: "Emelet",
    layers: [
      ...["vendegszoba_1", "vendegszoba_2", "dolgozoszoba"].map((r) => ({ ...coverLayer(`cover.${r}_shutter`), inside: r === "vendegszoba_2" })),
      coverLayer("cover.nappali_shutter", true), // nappali: a földszinti homlokzat redőnye
      radiatorLayer("binary_sensor.vendegszoba_1_radiator_on"),
      radiatorLayer("binary_sensor.vendegszoba_2_radiator_on"),
      radiatorLayer("binary_sensor.dolgozoszoba_radiator_on"),
      diningRadiatorLayer,
      { ...displayLayer("switch.dolgozoszoba_switch_2"), file: "switch.dolgozoszoba_switch" },
      { ...displayLayer("switch.vendegszoba_1_switch_2"), file: "switch.vendegszoba_1_switch" },
      { ...displayLayer("switch.vendegszoba_2_switch_2"), file: "switch.vendegszoba_2_switch" },
      displayLayer("light.dolgozoszoba_laptop"),
      displayLayer("light.dolgozoszoba_munka"),
      { file: "sensor.printer.nyomtat", kind: "display", show: printing(E.printer) },
      ...[
        "switch.efolyoso_mennyezet_light",
        "switch.folyoso_lepcso_light",
        "switch.vendegszoba_1_mennyezet_light",
        "switch.vendegszoba_2_mennyezet_light",
        "switch.dolgozoszoba_mennyezet_light",
        "switch.tarolo_mennyezet_light",
        "switch.efurdo_mennyezet_light",
        "switch.dolgozoszoba_erkely_light",
      ].map(lightLayer),
      // az emeleti képen is látszó földszinti kültéri lámpák: a fényük látszik, de az emelet gombján nem számoljuk őket
      ...["switch.kint_udvar_light", "switch.kint_elso_bejarat_light", "switch.kint_hatso_bejarat_light"].map((e) => ({ ...lightLayer(e), nocount: true })),
      ...[lightLayer("switch.vendegszoba_2_mennyezet_light"), radiatorLayer("binary_sensor.vendegszoba_2_radiator_on")].map(glowOnCover("cover.vendegszoba_2_shutter")),
    ],
    weather: true,
  },
  // külső nézet: a ház kívülről (északkelet); ablakfények, kültéri lámpák és redőnyök; ikonok: ablakonként a redőny, a két kültéri lámpa és a kamerák (ROOMS.kulso, CAMS.kulso).
  // A fényei a szintek lámpái is, ezért a gombján nem számoljuk őket (nocount)
  kulso: {
    name: "Kívülről",
    layers: [
      ...["nappali", "gyerekszoba", "haloszoba", "vendegszoba_1", "dolgozoszoba"].map((r) => coverLayer(`cover.${r}_shutter`, true)),
      ...[
        "switch.nappali_mennyezet_light",
        "switch.nappali_falilampa_light",
        "switch.gyerekszoba_mennyezet_light",
        "switch.haloszoba_mennyezet_light",
        "switch.konyha_munkapult_light",
        "switch.konyha_mennyezet_light",
        "switch.vendegszoba_1_mennyezet_light",
        "switch.dolgozoszoba_mennyezet_light",
        "switch.kint_udvar_light",
        "switch.kint_elso_bejarat_light",
      ].map((e) => ({ ...lightLayer(e), nocount: true })),
    ],
    weather: true,
  },
  szuterin: {
    name: "Szuterin",
    layers: [
      { file: "switch.gas_boiler", kind: "display", show: on(E.gasBoiler) },
      // elhaló tűz (a kazánvíz 60 perce 40–50 °C között, a fa-üzem véget ért): halvány parázs-fény
      { file: "binary_sensor.heating_mixed_active", kind: "display", show: any(on(E.heatingMixedActive), on(E.heatingWoodBurnout)),
        dim: (h) => on(E.heatingWoodBurnout)(h) && !on(E.heatingMixedActive)(h) },
    ],
  },
};

// hő- és páratérkép színpontjai (a térkép és a sáv fölötti színskála is ezeket használja)
/** @type {[number, number[]][]} */
export const HEAT_STOPS = [[18, [79, 195, 247]], [21, [129, 199, 132]], [23, [255, 213, 79]], [25, [255, 112, 67]], [27, [251, 94, 62]], [30, [244, 67, 54]]]; // 27: a 25–30 közti átmenet pontja (csak a skála jelöléséhez)
/** @type {[number, number[]][]} */
export const HUM_STOPS = [[30, [255, 167, 38]], [40, [174, 213, 129]], [50, [102, 187, 106]], [60, [79, 195, 247]], [70, [57, 73, 171]]];
export const legendHtml = (k) => {
  const st = k === "temp" ? HEAT_STOPS : HUM_STOPS, u = k === "temp" ? "°" : "%", lo = st[0][0], hi = st[st.length - 1][0];
  const pos = (v) => ((v - lo) / (hi - lo)) * 100;
  return `${lo}${u}<div class="sc" style="background:linear-gradient(90deg, ${st.map(([v, c]) => `rgb(${c}) ${pos(v)}%`).join(", ")})">` +
    st.slice(1, -1).map(([v]) => `<span class="tk" style="left:${pos(v)}%">${v}${u}</span>`).join("") + `</div>${hi}${u}`;
};

// klíma beltéri egységek a képen (a kamerából vetítve): a = egység, b = fújás iránya (csak az irány számít). climate: a klíma
// entitása – a légáramlás csak akkor látszik, ha van igény ÉS a klíma ténylegesen abban az üzemmódban megy (kézi kikapcsolásnál
// eltűnik). A légáramlás fúvási tája a képszélesség AIR_L-szerese (l: egyedi felülírás; a két földszinti klímánál ~40 %-kal
// hosszabb).
export const AIRFLOW_LENGTH = 0.09;
export const AIRFLOW_UNITS = {
  foldszint: [
    { grp: "unit_4", climate: E.acGree, a: [50, 50], b: [50, 50], l: 0.125 },
    { grp: "foldszint", climate: E.acGround, a: [50, 50], b: [50, 50], l: 0.125 },
  ],
  emelet: [{ grp: "emelet", climate: E.acUpstairs, a: [50, 50], b: [50, 50] }], // emeleti kamera (kamerak.json)
};

// szobák a képen: hely (% a kép bal felső sarkától) = a szoba alaprajzi súlypontja belmagasságon (falak teteje),
// a kamerak.json kamerájával vetítve; eszközök.
// sorrend a felugró kártyán: redőny, villany, fűtés/hűtés, egyéb.
// temp / hum: hőmérő és páratartalom-érzékelő a címkéhez. rad / grp: fűtés-hűtés a központi agyból (lásd HVAC_GRP és roomHvac: a
// termosztátos szobáknál a sensor.szoba_igeny_<id> dönt). fixed: fix (mindig menő) fűtés – nincs fűtés-állítás. motion: mozgás/jelenlét -> az ikon pulzál.
export const lightEntry = (e, name) => ({ e, name });
export const ROOMS = {
  foldszint: [
    { id: "nappali", name: "Nappali", icon: "mdi:sofa", alarms: [{ e: "binary_sensor.nappali_window_contact", k: "window" }], rad: "binary_sensor.nappali_radiator_on", grp: "unit_4", x: 15, y: 20,
      cover: "cover.nappali_shutter", climate: E.thermostatLiving, cams: ["camera.nappali_camera"], // a tablet kamerája (Fully Kiosk)
      lights: [lightEntry("switch.nappali_mennyezet_light", "Mennyezet"), lightEntry("switch.nappali_falilampa_light", "Falilámpa")],
      temp: "sensor.nappali_temperature", hum: "sensor.nappali_humidity",
      motion: ["binary_sensor.nappali_motion"],
      extras: [{ e: E.tvLiving, more: true }] },
    { id: "haloszoba", name: "Hálószoba", icon: "mdi:bed-king", alarms: [{ e: E.contactHall, k: "window" }], rad: "binary_sensor.haloszoba_radiator_on", grp: "foldszint", x: 29, y: 20,
      cover: "cover.haloszoba_shutter", climate: E.thermostatHall, temp: "sensor.haloszoba_temperature", hum: "sensor.haloszoba_humidity", motion: ["binary_sensor.haloszoba_motion"],
      lights: [lightEntry("switch.haloszoba_mennyezet_light", "Mennyezet")],
      extras: [{ e: E.tvHall, more: true }] },
    { id: "gyerekszoba", name: "Gyerekszoba", icon: "mdi:teddy-bear", alarms: [{ e: E.contactChildLeft, k: "window" }, { e: E.contactChildRight, k: "window" }], rad: "binary_sensor.gyerekszoba_radiator_on", grp: "unit_4", x: 43, y: 20,
      cover: "cover.gyerekszoba_shutter", climate: E.thermostatChild, temp: "sensor.gyerekszoba_temperature", hum: "sensor.gyerekszoba_humidity", motion: ["binary_sensor.gyerekszoba_motion"],
      lights: [lightEntry("switch.gyerekszoba_mennyezet_light", "Mennyezet"), lightEntry("switch.gyerekszoba_kislampa_light", "Kislámpa")] },
    { id: "etkezo", name: "Étkező", icon: "mdi:silverware-fork-knife", alarms: [{ e: "binary_sensor.etkezo_door_contact", k: "door" }, { e: "binary_sensor.etkezo_window_contact", k: "window" }], rad: E.diningRadiatorHeating, x: 57, y: 20, fixed: true,
      lights: [lightEntry("switch.etkezo_mennyezet_light", "Mennyezet"), lightEntry("switch.etkezo_led_light", "LED")] },
    { id: "konyha", name: "Konyha", icon: "mdi:countertop", alarms: [{ e: "binary_sensor.konyha_window_contact", k: "window" }, { e: "binary_sensor.konyha_window_2_contact", k: "window" }], x: 71, y: 20,
      lights: [lightEntry("switch.konyha_mennyezet_light", "Mennyezet"), lightEntry("switch.konyha_munkapult_light", "Munkapult")] },
    { id: "eloszoba", name: "Előszoba", icon: "mdi:door", alarms: [{ e: "binary_sensor.eloszoba_door_contact", k: "door" }], rad: E.diningRadiatorHeating, x: 85, y: 20, fixed: true,
      lights: [lightEntry("switch.eloszoba_mennyezet_light", "Mennyezet"), lightEntry("switch.eloszoba_bejarat_light", "Bejárat")] },
    { id: "folyoso", name: "Folyosó", icon: "mdi:walk", grp: "foldszint", x: 15, y: 35,
      lights: [lightEntry("switch.folyoso_mennyezet_light", "Mennyezet"), lightEntry("switch.folyoso_lepcso_light", "Lépcső")] },
    { id: "furdo", name: "Fürdő", icon: "mdi:shower", alarms: [{ e: "binary_sensor.water_leak_bath", k: "leak" }], rad: E.diningRadiatorHeating, x: 29, y: 35, fixed: true,
      lights: [lightEntry("switch.furdo_mennyezet_light", "Mennyezet")] },
    { id: "wc", name: "WC", icon: "mdi:toilet", x: 43, y: 35, lights: [lightEntry("switch.wc_mennyezet_light", "Mennyezet")] },
    { id: "mosokonyha", name: "Mosókonyha", icon: "mdi:washing-machine", alarms: [{ e: "binary_sensor.water_leak_laundry", k: "leak" }], x: 57, y: 35,
      lights: [lightEntry("switch.mosokonyha_mennyezet_light", "Mennyezet")],
      // a gépek a „megy” szenzorral (templates/mosas_szaritas.yaml), nem a konnektorral: a koppintás a részleteket nyitja, program közben nem áramtalanít
      extras: [{ e: "binary_sensor.mosokonyha_switch_running", name: "Mosógép", icon: "mdi:washing-machine", more: true }, { e: "binary_sensor.mosokonyha_switch_2_running", name: "Szárítógép", icon: "mdi:tumble-dryer", more: true }] },
    // az udvari Zigbee-hőmérő a Belül nézet „Kint” jelölőjén is, mint a k_udvar; nomap: kültér, nem hőtérkép
    { id: "kint", name: "Kint", icon: "mdi:tree", x: 71, y: 35, // kamerák: a saját pontjaikon (első, hátsó, kaputelefon)
      // tmpEnd: a kép jobb széle mellett van, a címke a jelölő jobb széléhez igazodik, különben telefonon levágódik notmp – a jelölőn nincs hőfok /
      // pára címke (a pára az időjárás-kártyán és az előrejelzés-ablakban látszik); a temp / hum marad: a hő- és páratérkép, ill. a klímaablak ezt
      // használja
      temp: E.yardTemp, hum: "sensor.kint_humidity", nomap: true, tmpEnd: true, notmp: true,
      motion: [E.personFrontYard, E.personBackGarden, E.personAtGate],
      lights: [lightEntry("switch.kint_udvar_light", "Udvar"), lightEntry("switch.kint_elso_bejarat_light", "Első bejárat"), lightEntry("switch.kint_hatso_bejarat_light", "Hátsó bejárat"),
        lightEntry("switch.kint_karacsonyi_light", "Karácsonyi")] }, // a keleti eresz alatti jégcsap-fényfüzér (a modellben 3d_21-től világít)
  ],
  emelet: [
    { id: "vendegszoba_2", name: "Vendégszoba 2", icon: "mdi:bed", alarms: [{ e: E.contactGuest2, k: "window" }], rad: "binary_sensor.vendegszoba_2_radiator_on", grp: "emelet", x: 85, y: 35,
      cover: "cover.vendegszoba_2_shutter", climate: E.thermostatGuest2, temp: "sensor.vendegszoba_2_temperature", hum: "sensor.vendegszoba_2_humidity", motion: ["binary_sensor.vendegszoba_2_motion"],
      lights: [lightEntry("switch.vendegszoba_2_mennyezet_light", "Mennyezet")] },
    { id: "vendegszoba_1", name: "Vendégszoba 1", icon: "mdi:bed", alarms: [{ e: E.contactGuest1, k: "window" }], rad: "binary_sensor.vendegszoba_1_radiator_on", grp: "emelet", x: 15, y: 50,
      cover: "cover.vendegszoba_1_shutter", climate: E.thermostatGuest1, temp: "sensor.vendegszoba_1_temperature", hum: "sensor.vendegszoba_1_humidity", motion: ["binary_sensor.vendegszoba_1_motion"],
      lights: [lightEntry("switch.vendegszoba_1_mennyezet_light", "Mennyezet")] },
    { id: "dolgozoszoba", name: "Dolgozószoba", icon: "mdi:desk", alarms: [{ e: E.contactStudy, k: "window" }, { e: E.contactBalcony, k: "door" }], rad: "binary_sensor.dolgozoszoba_radiator_on", grp: "emelet", x: 29, y: 50,
      cover: "cover.dolgozoszoba_shutter", climate: E.thermostatStudy, temp: "sensor.dolgozoszoba_temperature", hum: "sensor.dolgozoszoba_humidity", motion: ["binary_sensor.dolgozoszoba_motion"],
      lights: [lightEntry("switch.dolgozoszoba_mennyezet_light", "Mennyezet"), lightEntry("switch.dolgozoszoba_erkely_light", "Erkély")],
      extras: [{ e: "light.dolgozoszoba_laptop", name: "Laptop", icon: "mdi:laptop", ro: true }, { e: "light.dolgozoszoba_munka", name: "Munka", icon: "mdi:laptop", ro: true },
        { e: E.printer, name: "Nyomtató", icon: "mdi:printer", more: true }] },
    { id: "efolyoso", name: "Folyosó", icon: "mdi:walk", grp: "emelet", x: 43, y: 50,
      lights: [lightEntry("switch.efolyoso_mennyezet_light", "Mennyezet"), lightEntry("switch.folyoso_lepcso_light", "Lépcső")] },
    { id: "efurdo", name: "Fürdő és WC", icon: "mdi:shower", rad: E.diningRadiatorHeating, x: 57, y: 50, fixed: true,
      lights: [lightEntry("switch.efurdo_mennyezet_light", "Mennyezet")] },
    { id: "tarolo", name: "Tároló", icon: "mdi:package-variant", x: 71, y: 50,
      lights: [lightEntry("switch.tarolo_mennyezet_light", "Mennyezet")] },
  ],
  // külső nézet: ablakonként a redőny (az ikon az ablak alatt, hogy a redőny mozgása látsszon), a bejárati és az udvari lámpa a saját helyén.
  // Az id-k "k_" előtaggal, hogy ne ütközzenek a szintek szobáival belowWindow: a redőny ikonja a modell ablaknyílásából számolva
  // (house-view/markers.js windowMarkerPoint): minden ablaknál pontosan a közepe alatt, ugyanakkora távolságra – így az egy homlokzaton lévő
  // ikonok egy magasságban vannak (forgatás): at = a jelölő helye a ház-JSON-ban (x, magasság, z; az ablak alatt 0,3–0,55 m-rel, a külső falsík
  // előtt), n = a homlokzat kifelé mutató normálja (x, z); az ats több lehetséges hely (az udvari lámpák), a kártya a kamera felé leginkább
  // nézőt választja. Szögenként ezekből vetít (haz-orbit.js); x, y a régi, egyetlen külső kép helye (amíg nincs forgatási csomag). hero: csak a
  // forgatási csomaggal látszik (a régi képen nem volt rajta); fmin: a látszás küszöbe (alap 0,2) – a bejárat és a vendégszoba 1 erkélyajtaja
  // beugróban van (északra és keletre nyitott): normáljuk ÉK-i, és csak kb. ±65°-on belül látszanak; a sarokkamera tágabban (−0,3)
  kulso: [
    ...[["nappali", "Nappali", 71.3, 72.5, [0, -1]], ["gyerekszoba", "Gyerekszoba", 28.3, 76.5, [1, 0]],
      ["haloszoba", "Hálószoba", 20.3, 71.5, [1, 0]], ["vendegszoba_1", "Vendégszoba 1", 54.2, 46, [0.71, -0.71], 0.4],
      ["dolgozoszoba", "Dolgozószoba", 71.1, 46.5, [0, -1]], ["vendegszoba_2", "Vendégszoba 2", null, null, [0, 1]]]
      .map(([r, n, x, y, nn, fmin]) => ({ id: `k_${r}`, name: `${n} ablak`, icon: "mdi:window-shutter", cover: `cover.${r}_shutter`, x, y, belowWindow: true, n: nn,
        ...(fmin != null ? { fmin } : {}), ...(x == null ? { hero: true } : {}) })),
    { id: "k_bejarat", name: "Bejárat", icon: "mdi:outdoor-lamp", x: 85, y: 50, at: [0, 1, 0], n: [0.71, -0.71], fmin: 0.4, lights: [lightEntry("switch.kint_elso_bejarat_light", "Bejárat")] },
    // az udvari Zigbee-hőmérő (SONOFF SNZB-02WD) hőfoka és páratartalma a címkén; nomap: kültér, nem hőtérkép
    { id: "k_udvar", name: "Udvar", icon: "mdi:light-flood-down", x: 15, y: 65, lights: [lightEntry("switch.kint_udvar_light", "Udvar"), lightEntry("switch.kint_karacsonyi_light", "Karácsonyi")],
      temp: E.yardTemp, hum: "sensor.kint_humidity", nomap: true, notmp: true, // notmp (lásd kint)
      ats: [[[0, 1, 0], [0, -1]], [[0, 1, 0], [0, -1]], [[0, 1, 0], [-1, 0]], [[0, 1, 0], [-1, 0]]] },
    { id: "k_hatso", name: "Hátsó bejárat", icon: "mdi:outdoor-lamp", x: null, y: null, hero: true, at: [0, 1, 0], n: [-1, 0],
      lights: [lightEntry("switch.kint_hatso_bejarat_light", "Hátsó bejárat")] },
  ],
  szuterin: [
    // nomap: a hőmérője a kazánvízé, nem a helyiségé – a hőtérkép nem színezi
    { id: "kazan", name: "Kazánház", icon: "mdi:water-boiler", alarms: [{ k: "dump" }, { k: "hiba" }], grp: "kazan", temp: E.mixedStoveTemp, x: 29, y: 65, nomap: true,
      extras: [{ e: E.gasBoiler, name: "Gázkazán", icon: "mdi:fire", ro: true }, { e: E.heatingMixedActive, name: "Vegyes", icon: "mdi:fireplace", ro: true },
        { e: E.heatingWoodBurnout, name: "Elhaló tűz", icon: "mdi:fire-off", ro: true }] },
  ],
};

// kamerák a renderen (zöld pötty, ha elérhető): élőkép a lencse_0-ról, PTZ gombok (Reolink), alaphelyzet = előbeállítás siren: a kamera szirénája – a
// reflektorral együtt egy külön, előbb kinyitandó gomb mögött van (haz-render-card _camXHtml), hogy véletlenül ne szólaljon meg; light: a kamera reflektora (a
// kameraablak gombja); ptz: button.<ptz>_ptz_up|down|left|right|stop; hq: a tiszta (4K) lencse a minőségváltóhoz frigate: a Frigate go2rtc streamje az
// élőképhez (HD: <frigate>, 4K: <frigate>_4k), lásd frigateLive
export const CAMS = {
  foldszint: [
    { id: "elso", name: "Első kamera", camera: E.cameraFront, hq: "camera.house_camera", ptz: "cam_1", light: "light.house_light_2", siren: "siren.house_siren", frigate: "cam_1",
      preset: "select.cam_1_ptz_preset", home: "1", x: 43, y: 65 },
    { id: "hatso", name: "Hátsó kamera", camera: E.cameraBack, hq: "camera.house_camera_2", ptz: "cam_2", light: "light.house_light_3", siren: "siren.house_siren_2", frigate: "cam_2",
      preset: "select.unit_11_ptz_preset", home: "0", x: 57, y: 65 },
    // kaputelefon: nincs PTZ, csak HD | 4K
    { id: "cam_3", name: "Kaputelefon", camera: E.cameraDoorbell, hq: "camera.house_camera_3", siren: "siren.house_siren_3", frigate: "cam_3", x: 71, y: 65 },
  ],
};
// külső nézet: ugyanazok a kamerák; az első a homlokzaton látszó helyén, a hátsó a jobb oldali sarok tetején, a kaputelefon a bal
// elülső ház-sarok közepén at / n mint a ROOMS.kulso-ban – a képpontokból visszavetítve a homlokzatra (közelítés: első = az északi
// homlokzat a bejárat fölött, hátsó = az északnyugati sarok, kaputelefon = a keleti homlokzat északi vége)
CAMS.kulso = CAMS.foldszint.map((c) => ({ ...c, ...{ elso: { x: 85, y: 65, at: [0, 1, 0], n: [0, -1] },
  hatso: { x: 15, y: 80, at: [0, 1, 0], n: [-0.71, -0.71], fmin: -0.3 }, cam_3: { x: 29, y: 80, at: [0, 1, 0], n: [1, 0] } }[c.id] }));
// ---- Szemétszállítás: a kuka a 3D-s házon, a bejárati lépcső előtt (house-view/trash.js) ----
// sensor: „Holnap” (a kivitel előtti nap napnyugtájától) / „Ma” (aznap 8 óráig) / off – templates/kuka.yaml; ack: nyugtázva (koppintásra be, éjfélkor
// a „Kuka – Nyugtázások visszaállítása” automatizmus kapcsolja ki); kind / rgb / lid: a kuka rajza (a szemét fajtája, a korong fénye, a fedél színe –
// a kommunális barna fényű, szürke fedelű, a szelektív sárga)
export const TRASH_BINS = [
  { sensor: "sensor.trash_selective", ack: "input_boolean.trash_selective_ack", name: "Szelektív", kind: "recyclables", rgb: "255,210,63", lid: "#ffd23f" },
  { sensor: "sensor.trash_communal", ack: "input_boolean.trash_communal_ack", name: "Kommunális", kind: "ordures", rgb: "205,142,88", lid: "#93a0b3" },
];
// a kuka helye a 3D-s házban [x, y, z]: a bejárati lépcső alja előtt. A pont a korong közepe: a talaj fölött
export const TRASH_AT = [0, 0, 0];
