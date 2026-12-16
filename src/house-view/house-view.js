// house-3d-view – a main-dashboard 3D-s háza: egy szint (Földszint, Emelet) vagy a Kívül nézet; a keret (house-dashboard-impl, src/dashboard)
// szintenként egy példányt hoz létre, és ő adja a helyét, a hő- / páratérképet, az alvást és a többi szint felé a kapcsolatot; a nézetet csak a keret
// hozza létre (dashboard/floors.js: egy szint, bare, place, precip_behind).
// A ház képét a közös 3D-motor (src/engine) rajzolja; a jelölők, a kamerapöttyök, a porszívó, a klíma légárama, a TV-képernyő és a
// szobakamera a 3D-ből vetítve követik a házat; koppintás a szobára: a ház-JSON szobapoligonjai (rooms.json – a build készíti).
// A köd (.fog) maszk nélkül, a 3D-s vászon mögött van (a ház takarja); a csapadékot és a villámot a keret rajzolja.
// A kártya funkciónként külön fájlokban van – mindegyik egy „mixin” osztály, amelyet ez a fájl fűz a HouseView-ra (common/mixins.js:
// applyMixins). Itt csak az életciklus (setConfig, hass, csatolás / leválás), a váz
// (_renderShell) és az _update van. Színpad és 3D-motor: stage.js, markers.js, render-state.js, engine-sync.js;
// felugró ablakok: popups.js (önálló rész), room-popup.js; funkciók: lights.js, covers.js, climate.js, alarms.js, tv.js, vacuum.js,
// vacuum-popup.js; kamerák: cameras.js, camera-popup.js, camera-fullscreen.js, camera-log.js, camera-alerts.js, room-cameras.js;
// stílusok: styles.js; szobageometria: room-geometry.js.
import { calm } from "../common/animations.js";
import { FLOORS } from "../common/data.js";
import { moreInfo, callService, serviceFailText } from "../common/ha-compat.js";
import { removedLights, hassChanged, trackStates } from "../common/helpers.js";
import { applyMixins } from "../common/mixins.js";
import { WET_PROB } from "../common/weather-icons.js";
import { Alarms } from "./alarms.js";
import { CameraAlerts } from "./camera-alerts.js";
import { CameraFullscreen } from "./camera-fullscreen.js";
import { CameraLog } from "./camera-log.js";
import { CameraPopup } from "./camera-popup.js";
import { CameraKit } from "./cameras.js";
import { Climate } from "./climate.js";
import { ClimateViewMixin } from "../common/climate-view.js"; // a klímaállapot és a görbe (a termosztát-csempével közös)
import { Covers } from "./covers.js";
import { EngineSyncMixin } from "./engine-sync.js";
import { Lights } from "./lights.js";
import { MarkersMixin } from "./markers.js";
export { applyMarkerTranslate } from "./marker-position.js"; // a keret a jelölők szélre igazításához (dashboard/floors.js)
import { ViewPopups, SEG_LENS, BACK_BTN } from "./popups.js";
import { RenderStateMixin } from "./render-state.js";
import { RoomCameras } from "./room-cameras.js";
import { RoomPopup } from "./room-popup.js";
import { Scene } from "./scene.js"; // a 3D-s jelenet a rétegeknek: vetítés, takarás (önálló rész)
import { StageMixin } from "./stage.js";
import { shellCss, VIEW_3D_CSS } from "./styles.js";
import { adoptSharedStyles } from "../common/design.js";
import { Tv } from "./tv.js";
import { VacuumPopup } from "./vacuum-popup.js";
import { Vacuum } from "./vacuum.js";
import { Drafts } from "./drafts.js"; // huzat a nyitott ablakoknál / ajtóknál (önálló rész)
import { RadiatorHeat } from "./radiator-heat.js"; // hőfodor a fűtő radiátorok fölött (önálló rész)
import { DevicePopup } from "./device-popup.js"; // az eszközablak a szobaablak Eszközök csempéiről (önálló rész)
import { BoilerMarker } from "./boiler-marker.js";
import { Trash } from "./trash.js"; // a kuka a bejárati lépcső előtt (önálló rész)
import { E } from "../common/model/entities.js";
import { resolveWeatherEntity } from "../common/model/weather-entity.js";

export class HouseView extends HTMLElement {
  setConfig(config) {
    this._config = {
      path: "/local/render",
      floors: ["kulso", "emelet", "foldszint", "szuterin"], // felülről lefelé (kulso: a ház kívülről)
      default_floor: "foldszint", // induló szint (régi neve: floor)
      day_lights: true, // nappal is látszanak-e a lámparétegek
      day_light_level: 0.5, // a lámparétegek erőssége nappal (alkonyatkor fokozatosan 1-re nő)
      night_entity: E.sun,
      version: "35", // a logók (<path>/logos/) gyorsítótár-kulcsa (?v=)
      height: 600, // a kártya tartalmának magassága px-ben
      image_radius: 12, // a kép sarkainak lekerekítése (px szám vagy CSS érték)
      rooms: {}, // felülírás szobánként, pl. { nappali: { x: 58, y: 72 } }
      mode_entity: E.houseMode, // Fűtés / Hűtés / Kikapcsolva
      hvac_entity: E.hvacCentral, // központi agy
      motion: false, // mozgás/jelenlét pulzálás az ikonokon
      night_brightness: 1, // éjszakai fényerő (a 3D-motor éjszakai szorzója, pl. 0.75)
      dusk: true, // fokozatos áttűnés a nap magassága szerint (+6° … −6°)
      outdoor_temp: E.outdoorTemp, // a huzat hideg / meleg döntéséhez (drafts.js)
      // borús idő, eső, hó, villám; "auto": magától (common/model/weather-entity.js – a név a település miatt nem lehet a kódban)
      weather_entity: "auto",
      // a csapadék-animáció (hulló eső, havas eső, jég; a hó nem – render-state.js) csak akkor, ha a jelenlegi óra csapadék-valószínűsége
      // legalább ennyi (%); a vizes / havas felület továbbra is az időjárás állapotát követi. Ha a szenzor nem elérhető, marad a régi viselkedés (csak az időjárás állapota
      // számít); precip_prob_entity: null kikapcsolja, "auto": az időjárás-entitás nevéből (weather-entity.js)
      precip_prob_entity: "auto",
      precip_min_prob: WET_PROB, // a kártyákkal közös 40 % (common/weather-icons.js)
      effects: true, // animációk: klíma légáramlás, csapadék, köd, porszívó, TV
      // kameraértesítés: személy észlelésekor beúszik a kamera képe (minden szinten)
      go2rtc_url: null, // csak teszthez – közvetlen go2rtc (pl. ws://gep:1984); élesben null: a Frigate-integráció aláírt proxyja
      cam_alerts: [
        // frigate: a Frigate go2rtc streamje (WebRTC/MSE, kb. 0,5–1 mp alatt indul, valós idejű); ha nincs, pillanatkép
        // sensors: személy a Frigate zónában (beúszó értesítés); cars / motorcycles / bicycles / dogs / cats: mozgó autó, motor, bicikli, kutya, macska (Frigate template szenzorok) – értesítés nélkül, csak szövegesen a jelölőn
        // (és ha közben személy is van, az értesítés szövegében)
        // alarms: veszélyt jelző hang (Frigate) – beúszó értesítés és piros jelölő; waiting: megállt autó a kapu előtt; plate: a leolvasott rendszám –
        // ezek csak a jelölő (és az értesítés) szövegében
        { camera: E.cameraFront, frigate: "cam_1", name: "Első kamera", sensors: [E.personFrontYard],
          cars: ["binary_sensor.house_motion"], motorcycles: ["binary_sensor.house_motion_5"],
          bicycles: ["binary_sensor.house_motion_2"], dogs: ["binary_sensor.house_motion_3"], cats: ["binary_sensor.house_motion_4"],
          alarms: { smoke_detector: "binary_sensor.house_sound_3", fire_alarm: "binary_sensor.house_sound", shatter: "binary_sensor.house_sound_2" },
          plate: "sensor.house_sensor_5" },
        { camera: E.cameraBack, frigate: "cam_2", name: "Hátsó kamera", sensors: [E.personBackGarden],
          cars: ["binary_sensor.house_motion_6"], motorcycles: ["binary_sensor.house_motion_10"],
          bicycles: ["binary_sensor.house_motion_7"], dogs: ["binary_sensor.house_motion_8"], cats: ["binary_sensor.house_motion_9"],
          alarms: { smoke_detector: "binary_sensor.house_sound_6", fire_alarm: "binary_sensor.house_sound_4", shatter: "binary_sensor.house_sound_5" } },
        { camera: E.cameraDoorbell, frigate: "cam_3", name: "Kaputelefon", sensors: [E.personAtGate],
          cars: ["binary_sensor.house_motion_11"], motorcycles: ["binary_sensor.house_motion_15"],
          bicycles: ["binary_sensor.house_motion_12"], dogs: ["binary_sensor.house_motion_13"], cats: ["binary_sensor.house_motion_14"],
          alarms: { smoke_detector: "binary_sensor.house_sound_9", fire_alarm: "binary_sensor.house_sound_7", shatter: "binary_sensor.house_sound_8" },
          plate: "sensor.house_sensor_11", waiting: ["binary_sensor.house_occupancy"] },
      ],
      cam_alert_hold: 30, // ennyi mp-ig marad a kép az észlelés vége után
      cam_alert_mute: 180, // az ✕-szel bezárt kamera értesítése ennyi mp-ig nem jön fel újra, akkor sem, ha új észlelés van (0 = csak az adott észlelésig)
      cam_alert_rotate: 8, // több egyidejű észlelésnél ennyi mp-enként váltják egymást
      popup_timeout: 60, // a felugró ablak ennyi mp érintés nélkül bezárul (0 = soha)
      // kamerakép a szoba alapterületén (a szoba formájára vágva), amíg a szoba redőnye lent van; pillanatkép, refresh mp-enként
      // élőkép: a kamera cam_streams small streamje (saját house-camera); ha nincs, vagy 16 mp alatt sem jön kép, refresh mp-enkénti pillanatkép
      // show_when: ha meg van adva, a redőny helyett ez az entitás dönt (a kép akkor látszik, amikor „on”). A gyerekszoba kamerájának képe csak akkor
      // látszik, amikor a gyerek alszik (a HA alvás-sablonja) – nem a lehúzott redőnynél, mert az esti
      // (napnyugtakori) redőnyzárás után ébren is látszana. Alapból üres: a valódi bejegyzés a dashboard beállításában van (config/dashboard-main), mert a
      // csomag a /local alatt bejelentkezés nélkül olvasható, a gyerek neve (az entitásnevekben is) nem kerülhet bele
      room_cam_reshow: 180, // a ✕-szel elrejtett szobakamera-kép ennyi mp után magától visszajön (0 = csak a következő alváskor / lehúzáskor)
      room_cams: [],
      cam_streams: {}, // a modellben nem szereplő kamerák Frigate go2rtc-streamjei: { "camera.x": { small: "<stream>", big: "<stream>" } } (common/domain/cameras.js camStream)
      ...config,
    };
    this._floors = this._config.floors.filter((f) => FLOORS[f]);
    const start = config.default_floor ?? config.floor ?? this._config.default_floor;
    this._floor = this._floors.includes(start) ? start : this._floors[0];
    this._built = null;
    this._removedLights = removedLights(this._config); // a szobák beállításából kivett lámpák: a körük nem világít (_circuitLevel)
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this._renderShell();
    this._renderStage();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    this._devPop.pushHass(hass); // a nyitott eszközablak kártyái minden frissítést megkapnak (a saját entitásaikra maguk figyelnek)
    // csak akkor rajzol újra, ha a legutóbbi rajzolás alatt olvasott entitások valamelyike változott (vagy 20 mp telt el) – lásd trackStates
    if (old && this._built && !hassChanged(this._deps, old, hass) && Date.now() - (this._updatedAt || 0) < 20000) return;
    this._update();
  }

  // csökkentett mozgás: igaz, ha nincs animáció (a böngészőben nincs Web Animations, vagy a közös animációs modul szerint nem kell)
  _calm() { return !document.body.animate || calm(); }

  // késleltetett hívás, amit a kártya leválása töröl (a nézetről levett kártya ne dolgozzon tovább)
  _later(fn, ms) {
    const t = setTimeout(() => { this._timers?.delete(t); fn(); }, ms);
    (this._timers ||= new Set()).add(t);
    return t;
  }

  _renderShell() {
    const root = this.shadowRoot;
    root.innerHTML = `<style>${shellCss()}</style>`
      + `<ha-card><div class="wrap"><div class="stage"><div class="pic"></div><div class="popl"></div></div></div></ha-card>`
      + `<div class="shade${this._dimmed ? " on" : ""}"></div>`;
    const stg = root.querySelector(".stage");
    // a kép melletti üres részre koppintva is bezárul a nyitott ablak (a képen belül az .ov kezeli)
    stg.addEventListener("click", (ev) => {
      if (!this._openPopupId || ev.composedPath().some((n) => n === this._overlay || n.classList?.contains("pop"))) return;
      this._openPopupId = null;
      this._update();
    });
    // egérrel a böngésző képhúzása megszakította a húzást (forgatást) – a képen nincs böngészős húzás
    stg.querySelector(".pic").addEventListener("dragstart", (ev) => ev.preventDefault());
    // a 3D-s nézet saját stílusa (a fenti után: azonos erősségnél ez dönt)
    const st = document.createElement("style");
    st.textContent = VIEW_3D_CSS;
    root.appendChild(st);
  }

  // leváláskor minden időzítő, animáció és figyelő leáll; a 3D-s nézet leválik a motorról (a motor 60 mp múlva felszabadul, ha senki sem használja)
  disconnectedCallback() {
    this._coversPart?.dispose(); this._coverRingOff?.(); this._coverRingOff = null; // a redőny-mozgás feliratkozásai
    for (const t of this._timers || []) clearTimeout(t);
    this._timers?.clear();
    this._camAlertsPart?.suspend();
    this._vacPart?.hideDone();
    this._camFsPart?.close();
    this._resizeObserver?.disconnect();
    window.removeEventListener("house-camera-view", this._onCameraViewEvent);
    if (this._view3d) { this._engine?.detach(this._view3d); this._view3d = null; }
  }

  // visszacsatoláskor (nézetváltás után) a figyelők vissza, a 3D-s nézet újra a motorra kapcsolódik, és újrarajzolás
  // előbb csatol, csak utána frissít – különben az _update a leválás alatt (> 60 mp) felszabadított régi motorba írna, az új
  // motor a következő 20 mp-es frissítésig állapot nélkül (éjjel nappali fénnyel) rajzolna. Ha a régi motor felszabadult, a színpad újraépül
  // az új motorral (betöltésjelző; a célkeret újra jelez a keretnek – lásd _onEngineFrame)
  connectedCallback() {
    this._onCameraViewEvent ||= () => this._camAlerts.update();
    window.addEventListener("house-camera-view", this._onCameraViewEvent); // csengetés-ablak nyílt / zárult
    if (!this._built) { this._camAlertsPart?.resume(); return; }
    this._resizeObserver?.observe(this.shadowRoot.querySelector(".pic"));
    if (!this._view3d && this._engine?.disposed) { this._renderStage(); this._camAlertsPart?.resume(); return; }
    if (!this._view3d) {
      const cv = this.shadowRoot.querySelector("canvas.v3d");
      if (cv) { this._placeKey = null; this._view3d = this._getEngine().attach(this, this._floor, cv, () => this._onEngineFrame()); }
    }
    this._update();
    this._camAlertsPart?.resume();
  }

  // a motor hívja, ha a modell betöltődött: a betöltés előtt küldött állapot (lámpák, jelzők – a körök akkor még nem
  // voltak ismertek) újra a motorba, és egy korábbi, hibás betöltés felirata eltűnik
  _on3dLoaded() {
    this.shadowRoot?.querySelector(".pic .v3msg")?.remove();
    this._update();
  }

  // a motor eldobta magát (betöltési hiba utáni újrapróbálás, ill. a WebGL-környezet visszaállása): a színpad egy új
  // motorral újraépül – a modell újratöltődik, közben a betöltésjelző látszik (leválasztva: a visszacsatoláskor, connectedCallback)
  _on3dRestart() {
    this._view3d = null;
    if (this._built && this.isConnected) this._renderStage();
  }

  _moreInfo(entityId) {
    moreInfo(this, entityId);
  }

  _toggle(entityId, what) {
    this._callService("homeassistant", "toggle", { entity_id: entityId }, what);
  }

  // a nézet minden szolgáltatáshívása ezen át megy (common/ha-compat: callService). Ha a HA hibát ad vissza, nem maradhat kezeletlen
  // ígéret-elutasítás („Uncaught (in promise)” a konzolon) jelzés nélkül; helyette a keret buborékja: „<név>: a parancs nem
  // sikerült” (house-toast, mint a hosszú nyomás üzenete). what: a név, ha nem egyetlen entitásé (pl. „Nappali lámpái”)
  _callService(domain, service, data, what) {
    return callService(this._hass, domain, service, data, undefined, () => this.dispatchEvent(new CustomEvent("house-toast", { bubbles: true, composed: true,
      detail: { text: serviceFailText(this._hass, data, what) } })));
  }

  // ---- nyilvános felület a keretnek (dashboard/) ----------------------------------------------------------------------
  // A keret csak ezeket használja, a belső mezőket és az árnyék-DOM-ot nem. Események a szint elemén (a keret figyeli, nem buborékolnak):
  //   house-view-update  minden állapotrajz után
  //   house-camera-busy  változhatott, hogy kamerakép / csapadék látszik-e (a háttér-csapadék és a villám a keretben)
  //   house-popup-rect   a nyitott ablak helye változott (a többi szint jelölői rejtőzzenek alatta)
  //   house-target-box   megjött a forgatási csomag – más a ház doboza (újra elrendezés)
  //   house-markers-placed  méretváltozás után a jelölők az új helyükön (a keret újra szélre igazít)
  //   house-vacuum-done  a porszívó végzett (detail: { icon, title, sub } – a keret mutatja a buborékot)
  //   house-open-heating a kazánjelölőre koppintottak (boiler-marker.js) – a keret a Fűtés oldalt nyitja
  // a nézet felépült (van ablakrétege) – a keret mélylinkjei (camera-link.js, device-link.js) erre várnak, mielőtt ablakot nyitnának
  get ready() { return !!this._popupLayer; }
  get openPopupId() { return this._openPopupId || null; }
  set openPopupId(id) { if (this.openPopupId === (id || null)) return; this._openPopupId = id || null; this._update(); }
  closePopups() { this.openPopupId = null; }
  // a kamerakép bezárása (teljes képernyő, kamera- / naplóablak) – a keret 10 perces kamera-időkorlátja hívja (dashboard/idle.js)
  closeCameraViews() { this._camFs.close(); if (/^(cam|log):/.test(this._openPopupId || "")) this.closePopups(); }
  refresh() { this._update(); }
  get heatMapMode() { return this._heatMapMode || null; }
  set heatMapMode(m) { if (this.heatMapMode === (m || null)) return; this._heatMapMode = m || null; this._update(); }
  get precipState() { return this._precipState || null; }
  get cameraViewElsewhere() { return this._camAlerts.elsewhere(); }
  set cameraViewElsewhere(v) { this._camAlerts.setElsewhere(v); }
  set keepClearRects(fn) { this._keepClearRects = fn; }
  refreshCameraAlerts() { this._camAlerts.update(); }
  isCameraViewOpen() { return this._camAlerts.isViewOpen(); }
  isCameraBusy() { return this._camAlerts.isBusy(); }
  get fullscreen() { return this._camFs.isOpen(); }
  houseBox() { return this._houseBox(); }
  // a nézet képeinek száma (diagnosztika: a keret ?perf kijelzője)
  get imageCount() { return this.shadowRoot?.querySelectorAll("img").length || 0; }
  get picture() { return this.shadowRoot?.querySelector(".pic") || null; }
  markerElements() { return [...(this.shadowRoot?.querySelectorAll(".mk, .cdot") || [])]; }
  get roomSelected() { return !!this.shadowRoot?.querySelector(".dim.on"); }
  // a nézet elsötétítése (a dashboard így halványítja a nem kijelölt szintet): sötét réteg, csak az átlátszósága animál
  get dimmed() { return !!this._dimmed; }
  set dimmed(on) { this._dimmed = !!on; this.shadowRoot?.querySelector(".shade")?.classList.toggle("on", this._dimmed); }
  get cameraAlertShown() { return !!this.shadowRoot?.querySelector(".camt .ctst:not(.out)"); }
  get popupRect() { return this._viewPopups.ownRect || null; }
  setOtherPopupRects(rects) { this._otherPopupRects = rects; this._viewPopups.markUnder(); }
  onMarkerClamp() { this._onMarkerClamp(); }
  resetView(...a) { this._engine?.resetView(...a); }
  // a 3D-motor visszahívásai (engine/: a nézet elemén hívja – a motor csak ezeket használja, belső tagot nem): betöltés állása (0…1),
  // betöltés vége, sikertelen betöltés (retry: újrapróba), a motor újraindítása
  on3dProgress(p) { this._on3dProgress(p); }
  on3dLoaded() { this._on3dLoaded(); }
  on3dFail(e, retry) { this._on3dFail(e, retry); }
  on3dRestart() { this._on3dRestart(); }
  // ablaknyitás kívülről: mindig újrarajzol (az openPopupId csak változáskor) – a kamera-csempe, az eszköz-mélylink, a kameraértesítés használja
  openPopup(id) { this._openPopupId = id || null; this._update(); }
  // a kameranapló egy adott eseménnyel (pending: { id, range, at } – camera-log.js választja ki, ha megjött a lista)
  openCameraLog(camId, pending) { this._camLog.setPending(pending); this.openPopup(`log:${camId}`); }
  // a saját élőkép-elem (house-camera) – a Kívül nézet kamera-csempéi is ezt használják
  createCameraElement(cam, entity, opts) { return this._cams.createHouseCamera(cam, entity, opts); }
  // a keret csempéin látható kamerák: ezekre nem ugrik fel személyészlelés-értesítés (ugyanannak a kamerának második élőképe lenne)
  get tileCameras() { return this._camAlerts.tileCameras(); }
  set tileCameras(ids) { this._camAlerts.setTileCameras(ids); }
  get hasEngine() { return !!this._engine; }
  // azonnali 3D-rajz (szintcserénél, hogy az új helyén ne az előző kép látsszon); rejtett szintnél nem rajzol
  renderNow() { if (this._view3d && !this.hidden) this._engine?.renderNow(this._view3d); }
  // a ténylegesen használt időjárás-entitás (a beállításból vagy magától) – a keret a háttér-csapadék dőléséhez
  // használja
  get weatherEntity() { return resolveWeatherEntity(this._realHass || this._hass, this._config?.weather_entity); }
  _emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  // a csapadékot és a villámot a keret rajzolja (dashboard/weather-background.js); a szint jelzi, ha változhatott, hogy nála kamerakép / csapadék
  // látszik-e (a keret ilyenkor minden szinten megállítja a csapadékot) – a szint időjárás-állapota: this._precipState (render-state.js)
  _syncPrecip() { this._emit("house-camera-busy"); }

  // ---- önálló részek: a ház itt adja át nekik, amire szükségük van – és csak azt; a belsejükhöz más fájl nem nyúl ----
  // a közös alap: állapot, beállítás, szint, újrarajzolás, késleltetett hívás (a nézet leválása törli), hibakezelő szolgáltatáshívás
  get _baseKit() {
    return (this._baseKitObj ||= {
      hass: () => this._hass, config: () => this._config, floor: () => this._floor, update: () => this._update(),
      later: (fn, ms) => this._later(fn, ms), callService: (domain, service, data, what) => this._callService(domain, service, data, what),
    });
  }
  // a felugró ablakok közös kezelői (popups.js, camera-popup.js): ablakréteg, nyitás / zárás, elhelyezés, lapozás, kinövés, fejléc
  get _popupKit() {
    return (this._popupKitObj ||= {
      layer: () => this._popupLayer, openId: () => this._openPopupId, open: (id) => this.openPopup(id), setOpen: (id) => { this._openPopupId = id; },
      close: (p) => this._viewPopups.close(p), place: (p, anchor) => this._viewPopups.place(p, anchor), armIdleClose: (p) => this._viewPopups.armIdleClose(p),
      park: (p) => this._viewPopups.park(p), inherit: (p, par) => this._viewPopups.inherit(p, par), enter: (p) => this._viewPopups.enter(p),
      back: () => this._viewPopups.back(), morphOut: (p, key, dir) => this._viewPopups.morphOut(p, key, dir), morphIn: (p, m) => this._viewPopups.morphIn(p, m),
      headerHtml: (o) => this._viewPopups.headerHtml(o), freeWidth: () => this._viewPopups.freeWidth(), segLens: (el) => this._viewPopups.segLens(el),
      newlyOn: (root, sel) => this._viewPopups.newlyOn(root, sel), push: (id, from) => this._viewPopups.push(id, from),
      kept: (id) => this._viewPopups.kept(id), wake: (p) => this._viewPopups.wake(p),
      SEG_LENS, BACK_BTN,
    });
  }
  // a felugró ablakok közös kezelője (popups.js): melyik ablak nyíljon, elhelyezés, takart jelölők, tétlenségi bezárás, lapozás, megtartott szobaablak
  get _viewPopups() {
    return (this._viewPopupsPart ||= new ViewPopups({
      layer: () => this._popupLayer, openId: () => this._openPopupId, setOpen: (id) => { this._openPopupId = id; }, update: () => this._update(),
      rooms: () => this._rooms || [], marks: () => this._marks, cameraDots: () => this._cameraDots, otherRects: () => this._otherPopupRects,
      overlay: () => this._overlay, emit: (type, detail) => this._emit(type, detail), config: () => this._config, floor: () => this._floor,
      camFs: () => this._camFs, camPop: () => this._camPop, vacPop: () => this._vacPop, tv: () => this._tv, devPop: () => this._devPop,
      camLog: () => this._camLog, roomPop: () => this._roomPop, refreshRoomFx: () => this._engine?.setRoomFx(this._view3d, this._roomEffects()),
      keepClearRects: () => this._keepClearRects?.() || [], rootNode: () => this.getRootNode?.(),
    }));
  }
  // a 3D-s jelenet a rétegeknek és a jelölőknek (scene.js): a motor és a nézet egybekötve, szűk felületen – mindig a pillanatnyi
  // motort / nézetet / szintet kérdezi, így motorcsere után sem kell újra létrehozni
  get _scene() {
    return (this._scenePart ||= new Scene({ engine: () => this._engine, view: () => this._view3d, floor: () => this._floor }));
  }
  // Poros, a robotporszívó (vacuum.js): a robot a képen, az állapota, a takarított sáv, a „Poros végzett” buborék
  get _vac() {
    return (this._vacPart ||= new Vacuum({ ...this._baseKit, popups: this._popupKit, scene: () => this._scene,
      picture: () => this.picture, marks: () => Object.values(this._marks || {}), occlusion: () => this._updateOcclusion(true),
      placeNow: () => { this._placeKey = null; this._onEngineFrame(); }, emit: (type, detail) => this._emit(type, detail),
      toastRoot: () => this.shadowRoot.querySelector(".wrap") }));
  }
  // a Poros-ablak és a szobaablak takarítás-része (vacuum-popup.js)
  get _vacPop() {
    return (this._vacPopPart ||= new VacuumPopup({ ...this._baseKit, popups: this._popupKit, vacuum: () => this._vac,
      push: (id, sel) => this._viewPopups.push(id, sel) }));
  }
  // a kamerák közös segédei (cameras.js): név, kártya, élőkép-elem, vezérlők, reflektor / sziréna
  get _cams() {
    return (this._camsPart ||= new CameraKit({ hass: () => this._hass, realHass: () => this._realHass, config: () => this._config,
      callService: (domain, service, data, what) => this._callService(domain, service, data, what), toggle: (e, what) => this._toggle(e, what),
      frigateInstance: () => this._camLog.config()?.instance }));
  }
  // a teljes képernyős kamerakép (camera-fullscreen.js)
  get _camFs() {
    return (this._camFsPart ||= new CameraFullscreen({ hass: () => this._hass, realHass: () => this._realHass, config: () => this._config,
      floor: () => this._floor, cams: () => this._cams, alertsChanged: () => this._camAlerts.update(), segLens: SEG_LENS }));
  }
  // kameraértesítések: személyészleléskor beúszó élőkép, kamerapötty-pillanatkép, észlelés-feliratok (camera-alerts.js)
  get _camAlerts() {
    return (this._camAlertsPart ||= new CameraAlerts({ ...this._baseKit, popups: this._popupKit, realHass: () => this._realHass, rooms: () => this._rooms,
      camFs: () => this._camFs, cams: () => this._cams, overlay: () => this._overlay, wrap: () => this.shadowRoot.querySelector(".wrap"),
      cameraDots: () => this._cameraDots, marks: () => this._marks, compact: () => this.hasAttribute("compact"), mini: () => this.hasAttribute("mini"),
      hidden: () => this.hidden, placeKey: () => this._placeKey, syncPrecip: () => this._syncPrecip(), emit: (type, detail) => this._emit(type, detail),
      keepClearBoxes: (ref) => this._viewPopups.keepClearBoxes(ref) }));
  }
  // a kamera felugró ablaka (camera-popup.js)
  get _camPop() {
    return (this._camPopPart ||= new CameraPopup({ ...this._baseKit, popups: this._popupKit, realHass: () => this._realHass, cams: () => this._cams,
      camLog: () => this._camLog, camFs: () => this._camFs }));
  }
  // a szobára vetített kamerakép (room-cameras.js)
  get _roomCams() {
    return (this._roomCamsPart ||= new RoomCameras({ hass: () => this._hass, config: () => this._config, floor: () => this._floor,
      later: (fn, ms) => this._later(fn, ms), realHass: () => this._realHass, rooms: () => this._rooms, marks: () => this._marks,
      overlay: () => this._overlay, roomBox: () => this._roomLayers?.box || null, scene: () => this._scene,
      placeNow: () => { this._placeKey = null; this._onEngineFrame(); }, camFs: () => this._camFs, cams: () => this._cams }));
  }
  // a szoba ablaka (room-popup.js): létrehozás, koppintások, tartalom
  get _roomPop() {
    return (this._roomPopPart ||= new RoomPopup({ ...this._baseKit, popups: this._popupKit,
      lights: () => this._lights, covers: () => this._covers, climate: () => this._climate, alarms: () => this._alarms, tv: () => this._tv,
      vacPop: () => this._vacPop, vac: () => this._vac, calm: () => this._calm(), compact: () => this.hasAttribute("compact"),
      climateState: (r) => this._climateState(r), cameraName: (e) => this._cams.name(e), cameraFullscreen: (slot) => this._camFs.popupFullscreen(slot),
      realHass: () => this._realHass,
      toggle: (e, what) => this._toggle(e, what), moreInfo: (e) => this._moreInfo(e),
      navBack: (p, roomId) => this._viewPopups.navBack(p, roomId), navReturn: (p) => this._viewPopups.navReturn(p) }));
  }
  // fűtés / hűtés: a hő- és páratérkép színei, a szoba hőmérséklete, a légáram, a szobaablak fűtésblokkja (climate.js)
  get _climate() {
    return (this._climatePart ||= new Climate({ ...this._baseKit, popups: this._popupKit, scene: () => this._scene,
      overlay: () => this._overlay, renderPopup: () => this._viewPopups.render(), climateState: (r) => this._climateState(r),
      climateChartHtml: (r, c, set) => this._climateChartHtml(r, c, set) }));
  }
  // a közös klíma-nézet (common/climate-view.js) ezen jelzi, hogy megjött egy szoba előzménye
  _onClimateHistory(r) { this._climate.onHistory(r); }
  // az eszközablak (device-popup.js)
  get _devPop() {
    return (this._devPopPart ||= new DevicePopup({ ...this._baseKit, popups: this._popupKit, rooms: () => this._rooms, realHass: () => this._realHass }));
  }
  // riasztásjelzés: szobajelölő, szintgomb, 3D-s szobahatás, figyelmeztető sáv (alarms.js)
  get _alarms() { return (this._alarmsPart ||= new Alarms({ hass: () => this._hass, config: () => this._config })); }
  // lámpák: csempék, hangulatfény, hosszú nyomás a jelölőn (lights.js)
  get _lights() {
    return (this._lightsPart ||= new Lights({ hass: () => this._hass, callService: (domain, service, data, what) => this._callService(domain, service, data, what),
      toast: (detail) => this.dispatchEvent(new CustomEvent("house-toast", { bubbles: true, composed: true, detail })),
      tileHtml: (...a) => this._roomPop.tileHtml(...a) }));
  }
  // a szobaablak redőnyvezérlője (covers.js)
  get _covers() {
    return (this._coversPart ||= new Covers({ hass: () => this._hass, later: (fn, ms) => this._later(fn, ms), update: () => this._update(),
      layer: () => this._popupLayer }));
  }
  // huzat a nyitott ablakoknál / ajtóknál (drafts.js)
  get _draft() {
    return (this._draftPart ||= new Drafts({ ...this._baseKit, rooms: () => this._rooms, roomTemperature: (r) => this._climate.roomTemperature(r),
      precipState: () => this._precipState, scene: () => this._scene,
      occlusionStale: () => { this._occlusionStale = true; this._occlusionAt = 0; } }));
  }
  // hőfodor a fűtő radiátorok fölött (radiator-heat.js)
  get _heat() {
    return (this._heatPart ||= new RadiatorHeat({ ...this._baseKit, scene: () => this._scene,
      placeNow: () => { this._placeKey = null; this._onEngineFrame(); } }));
  }
  // TV-k (tv.js): a futó alkalmazás a modell képernyőjén, a TV-ablak
  get _tv() {
    return (this._tvPart ||= new Tv({ ...this._baseKit, popups: this._popupKit, overlay: () => this._overlay, scene: () => this._scene }));
  }
  get _boilerMarker() {
    return (this._boilerMarkerPart ||= new BoilerMarker({
      openHeating: () => this._emit("house-open-heating"),
      register: (el) => { if (el) this._marks.boiler = el; else delete this._marks.boiler; },
    }));
  }
  // kuka a bejárati lépcső előtt (trash.js) – amíg látszik, a jelölők közt van (_marks._bin)
  get _trash() {
    return (this._trashPart ||= new Trash({
      floor: () => this._floor, hass: () => this._hass, compact: () => this.hasAttribute("compact"),
      getMarker: (key) => this._marks?.[key], setMarker: (key, el) => { if (el) this._marks[key] = el; else if (this._marks) delete this._marks[key]; },
      obstacles: () => [...Object.values(this._marks || {}), ...Object.values(this._cameraDots || {})], picSize: () => [this._picW, this._picH],
      replace: (render) => { this._placeKey = null; if (render && this._view3d) this._engine?.requestRender(this._view3d); },
      popupsOpen: () => !!(this._viewPopups.ownRect || this._otherPopupRects?.length), markUnderPopups: () => this._viewPopups.markUnder(),
      callService: (domain, service, data, what) => this._callService(domain, service, data, what), later: (fn, ms) => this._later(fn, ms),
      update: () => this._update(),
    }));
  }
  // kameranapló (camera-log.js)
  get _camLog() {
    return (this._camLogPart ||= new CameraLog({ ...this._baseKit, popups: this._popupKit }));
  }

  _update() {
    try { this._updateInner(); } finally { this._emit("house-view-update"); }
  }

  _updateInner() {
    const real = this._hass;
    if (!real || !this._built) return;
    // a rajzolás alatt a hass.states olvasásai feljegyződnek (trackStates); set hass ezek alapján dönt a következő rajzolásról
    const deps = new Set();
    this._realHass = real; // a gyerekkártyák (kamera, picture-entity) ezt kapják, ne a Proxy-t
    this._hass = trackStates(real, deps);
    try { this._renderState(); } finally { this._hass = real; this._deps = deps; this._updatedAt = Date.now(); }
  }
}

applyMixins(HouseView,
  StageMixin, MarkersMixin, RenderStateMixin, EngineSyncMixin, ClimateViewMixin);
