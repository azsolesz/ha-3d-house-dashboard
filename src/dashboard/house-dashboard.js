// =====================================================================================================================
// house-dashboard-impl – a main-dashboard teljes képernyős kerete a valós idejű 3D-s házzal. A betöltő (entries/loader.js, <house-dashboard>)
// hozza létre gyermekként, amikor egy dashboardon először kell; a csomag (entries/dashboard.js) ezt a fájlt tölti be. Saját kód csak ott van,
// ahol nincs kész kártya: a 3D-s ház (nézetenként egy house-3d-view, src/house-view: Kívül, Földszint, Emelet) és a keret (fejléc, óra,
// személy-jelzők, chipek, infó-oszlop, dokk, Több panel, oldalak, PIN-kérő, riasztó). Minden más szabványos HA / saját kártya a dashboard
// beállításából jön: az infó-oszlop (info: [...]) és a Több lap oldalai (pages: [...]). A kártyák a keret közös változóit kapják (--house-*,
// --ha-card-*, --d-*); ahol egy kártya ezt nem veszi át, card_mod-dal igazítható. A keret egy osztály, funkciónként külön fájlokban –
// mindegyik egy mixin (a metódusai), az osztály a fájl alján fűzi össze őket (common/mixins.js applyMixins). Itt csak az életciklus, a
// beállítás (setConfig), a hass, a keret váza (_build) és a HA-kártyák beillesztése van. A többi fájl:
//   styles.js              a stíluslap (CSS-szöveg)
//   floors.js              a szintek (house-3d-view példányok) és a keret ↔ nézet egyeztetés
//   level-switch.js        a szintválasztó, a Földszint ↔ Emelet helycsere
//   heat-map.js            a hő- / páratérkép kapcsolója
//   layout.js              az elrendezés (a ház helye, a bal felső szabad hely, telefonon az infó-sáv)
//   camera-tiles.js        a kültéri kamerák csempéi a Kívül nézetben
//   camera-link.js         a kameranapló megnyitása a browser_mod ablakokból (house_camera_log esemény)
//   device-link.js         az eszközablak közvetlen címe (?eszkoz=<entitás>)
//   weather-background.js  az égbolt, a háttér-csapadék és a villám
//   header.js              az óra-blokk, az üveg napszak szerinti sötétsége, a bal szél, a zene-chip, a futószöveg
//   state-render.js        az állapotrajz (fejléc, chipek, dokk; önálló rész – a frissítés irányítása: _renderState itt)
//   interaction.js         a koppintások (önálló rész; a parancsküldés és a HA-műveletek: _call / _action itt)
//   dock-actions.js        az összes redőny és a „Lámpák ki”
//   alarm.js               a riasztó (Alarmo)
//   popups.js              a felugró ablakok, a PIN-kérő, az értesítő buborék (önálló rész)
//   dialogs.js             a keret saját felugró ablaka (frame-dialog.js) a browser_mod ablakai helyett
//   popup-grow.js          a (maradék) browser_mod ablakok nyitása: a megérintett elemből nő ki
//   pages.js               a Több panel és az oldalak
//   idle.js                a visszaváltás az alapnézetre (1 perc érintés nélkül)
//   perf-overlay.js        a mérőcsík (?perf)
// Minden animáció a közös modulon megy át (common/animations.js: sebesség, kikapcsoló).
// =====================================================================================================================
import { flightRecorderReport, flightRecorderInit, flightRecorderMark } from "../common/flight-recorder.js";
import { healthFeed } from "../common/health-feed.js";
import { setErrorReportHass, installGlobalErrorReport } from "../common/error-report.js";
import { loadFonts } from "../common/fonts.js";
import { defineElement, withPopupStyle, setHass, cardHelpers, createCard, handleAction, callService, serviceFailText, warnOnce, onDomAction, fireDomAction } from "../common/ha-compat.js";
import { hassChanged, trackStates } from "../common/helpers.js";
import { gatePos, noteHassClock } from "../common/gate.js";
import { applyMixins } from "../common/mixins.js";
import { HouseView } from "../house-view/house-view.js";
import { AlarmControl } from "./alarm.js";
import { CameraLink } from "./camera-link.js";
import { DeviceLink } from "./device-link.js"; // ?eszkoz=<entitás> – az eszközablak közvetlen címe
import { CameraTiles } from "./camera-tiles.js";
import { DockActions } from "./dock-actions.js";
import { VIEW_FLOOR, FloorsMixin } from "./floors.js";
import { Header } from "./header.js";
import { HeatMap } from "./heat-map.js";
import { Idle } from "./idle.js";
import { Interaction } from "./interaction.js";
import { LayoutMixin } from "./layout.js";
import { LevelSwitchMixin } from "./level-switch.js";
import { Pages } from "./pages.js";
import { PerfOverlay } from "./perf-overlay.js";
import { FramePopups } from "./popups.js";
import { installPopupGrow } from "./popup-grow.js"; // a browser_mod ablakok is a megérintett elemből nőnek ki
import { FrameDialogs } from "./dialogs.js"; // a keret saját felugró ablaka
import { Reminders } from "./reminders.js";
import { StateRender } from "./state-render.js";
import { ChipSheet } from "./chip-sheet.js";
import { DASHBOARD_CSS } from "./styles.js";
import { adoptSharedStyles, setGlass } from "../common/design.js";
import { calm } from "../common/animations.js"; // a Több oldalán a kártyák beúszásának üvege (_pageCardMotion)
// a fejléc személy-jelzője (house-person-card) és az óra-blokk (house-clock-card) a kártyacsomagból jön (house-cards.js): a betöltő
// (entries/loader.js) a keretet csak a kártyacsomag után hozza létre, ezért itt nincs külön importjuk
import { WeatherBackground } from "./weather-background.js";
import { E } from "../common/model/entities.js";

export class HouseDashboard extends HTMLElement {
  constructor() {
    super();
    // a browser_mod ablakok közös stílusa (popup_style / popup_style_wide) – minden, a kereten belülről induló
    // fire-dom-event popup megkapja, ha nincs saját style-ja (ha-compat: withPopupStyle). A browser_mod a document.body-n figyel,
    // ezért itt (a host-on, elfogó fázisban) cseréljük le az eseményt a kiegészítettre.
    // a kártya-tartalmú ablakkérést elsőként a keret saját ablaka viszi (dialogs.js – a HA modális ablaka helyett)
    onDomAction(this, (e) => {
      if (e.detail?.__nu) return;
      if (this._dialogs.take(e.detail)) { e.stopImmediatePropagation(); return; }
      const d = withPopupStyle(e.detail, this._config?.popup_style, this._config?.popup_style_wide);
      if (!d) return;
      e.stopImmediatePropagation();
      this._toBrowserMod(d);
    }, { capture: true });
    this._popupGrow = installPopupGrow(this); // a browser_mod ablakok nyitása: a megérintett elemből nő ki, mint a szobaablak (popup-grow.js)
  }

  // a kérés a browser_mod-nak (a közös stílussal); a __nu jelzi, hogy a keret figyelője már látta
  _toBrowserMod(detail) {
    fireDomAction(this, { ...detail, __nu: true });
  }

  // ---- önálló részek: a keret itt adja át nekik, amire szükségük van – és csak azt; a belsejükhöz más fájl nem nyúl ----
  // a keret saját felugró ablaka; ha nem nyílik meg, a kérés a régi úton (browser_mod, a közös stílussal) megy tovább (dialogs.js)
  get _dialogs() {
    return (this._dialogsPart ||= new FrameDialogs({ hass: () => this._hass, config: () => this._config, takeTap: () => this._popupGrow?.takeTap() || null,
      fallback: (detail) => this._toBrowserMod(withPopupStyle(detail, this._config?.popup_style, this._config?.popup_style_wide) || detail) }));
  }
  // a Több panel és az oldalak, közvetlen cím (?oldal=), automatikus bezárás (pages.js)
  get _pages() {
    return (this._pagesPart ||= new Pages({ hass: () => this._hass, config: () => this._config, frame: () => this._frame, icon: (name) => this._icon(name),
      countLightsOn: () => this._dock.countLightsOn(), isNarrow: () => this._isNarrow(), askPin: (page, opts, pageOpts) => this._popups.askPin(page, opts, pageOpts),
      syncFloorPrecip: () => this._bg.syncFloorPrecip(), closeFloors: () => this._closeFloors(), mountCards: (grid, cards, key) => this._mountCards(grid, cards, key),
      applyLogLink: () => this._camLink.apply(), applyDeviceLink: () => this._deviceLink.apply(), clearPageCards: () => { this._cards.page = []; },
      showToast: (text) => this._popups.showToast(text) }));
  }
  // a kameranapló megnyitása kívülről: browser_mod ablak (fire-dom-event) és ?naplo= cím (camera-link.js)
  get _camLink() {
    return (this._camLinkPart ||= new CameraLink({ hass: () => this._hass, frame: () => this._frame, floors: () => this._floors, view: () => this._view,
      setView: (v) => this._setView(v), armIdleReturn: () => this._idle.armReturn(), call: (domain, service, data) => this._call(domain, service, data) }));
  }
  // az eszközablak közvetlen címe: ?eszkoz=<entitás> (device-link.js)
  get _deviceLink() {
    return (this._deviceLinkPart ||= new DeviceLink({ hass: () => this._hass, frame: () => this._frame, config: () => this._config, floors: () => this._floors,
      view: () => this._view, setView: (v) => this._setView(v), armIdleReturn: () => this._idle.armReturn() }));
  }
  // tétlenség: visszaváltás az alapnézetre, a kamerakép időkorlátja (idle.js)
  get _idle() {
    return (this._idlePart ||= new Idle({ config: () => this._config, view: () => this._view, floors: () => this._floors, setView: (v) => this._setView(v),
      isConnected: () => this.isConnected }));
  }
  // diagnosztika: ?perf – képkocka / hass-frissítés / képek (perf-overlay.js)
  get _perf() { return (this._perfPart ||= new PerfOverlay({ frame: () => this._frame, floors: () => this._floors, hassUpdateCount: () => this._hassUpdateCount })); }
  // a Kívül nézet kamera-csempéi (camera-tiles.js)
  get _camTiles() {
    return (this._camTilesPart ||= new CameraTiles({ hass: () => this._hass, frame: () => this._frame, floors: () => this._floors, pageOpen: () => !!this._pages.current() }));
  }
  // a dokk gyorsgombjai: Összes redőny, Lámpák ki (dock-actions.js)
  get _dock() {
    return (this._dockPart ||= new DockActions({ hass: () => this._hass, config: () => this._config, frame: () => this._frame, isConnected: () => this.isConnected,
      call: (domain, service, data, what) => this._call(domain, service, data, what), showToast: (text, undo, label) => this._popups.showToast(text, undo, label) }));
  }
  // a hő- és páratérkép: a dokk kapcsolója, a lencse, a színskála (heat-map.js)
  get _map() {
    return (this._mapPart ||= new HeatMap({ frame: () => this._frame, view: () => this._view, floors: () => this._floors, shownFloors: () => this._shownFloors(),
      layout: () => this._layout(), placeVacuumDone: () => this._popups.placeVacuumDone(), showToast: (text) => this._popups.showToast(text) }));
  }
  // a fejléc: óra, az üveg napszak szerinti sötétsége, a szél helye, a zene-chip, a chipek futószövege (header.js)
  get _header() {
    return (this._headerPart ||= new Header({ frame: () => this._frame, hass: () => this._hass, layout: () => this._layout(), opensDay: () => !!this._config.actions?.day,
      setClockCard: (el) => { this._cards.clock = [el]; }, setStyle: (prop, value) => this.style.setProperty(prop, value) }));
  }
  // a háttér: dinamikus égbolt, álüveg, teljes képernyős csapadék és villám (weather-background.js)
  get _bg() {
    return (this._bgPart ||= new WeatherBackground({ frame: () => this._frame, hass: () => this._hass, config: () => this._config, floors: () => this._floors,
      pageOpen: () => !!this._pages.current() }));
  }
  // a keret koppintásai: gombok, dokk, chipek, kapu, a buborék visszavonása (interaction.js)
  get _interaction() {
    return (this._interactionPart ||= new Interaction({ frame: () => this._frame, view: () => this._view,
      openPopupsText: () => Object.entries(this._floors).filter(([, x]) => x.el.openPopupId).map(([k, x]) => `${k}:${x.el.openPopupId}`).join(","),
      floorsBox: () => this._floorsBox, closeFloors: () => this._closeFloors(), setView: (v) => this._setView(v),
      pages: () => this._pages, map: () => this._map, dock: () => this._dock, alarm: () => this._alarm, chipSheet: () => this._chipSheet, config: () => this._config, hass: () => this._hass,
      call: (domain, service, data, what) => this._call(domain, service, data, what), action: (a, entity) => this._action(a, entity),
      showToast: (text, undo, label) => this._popups.showToast(text, undo, label), icon: (name) => this._icon(name),
      invalidateChips: () => this._stateRender.invalidateChips(), takeUndo: () => this._popups.takeUndo() }));
  }
  // felugró ablakok: értesítő és „Poros végzett” buborék, kinövés / visszahúzódás, PIN-kérő (popups.js)
  get _popups() { return (this._popupsPart ||= new FramePopups({ frame: () => this._frame, icon: (name) => this._icon(name), pages: () => this._pages })); }
  // az állapotrajz: csengő, chipek, zene-chip, kapucsempe, jelvények, redőnygombok, oldalcímek, a kapu élő állása (state-render.js)
  get _stateRender() {
    return (this._stateRenderPart ||= new StateRender({ config: () => this._config, frame: () => this._frame, hass: () => this._hass, header: () => this._header,
      pages: () => this._pages, dock: () => this._dock, reminders: () => this._reminders, layout: () => this._layout(), infoFitSoon: () => this._infoFitSoon?.(), icon: (name) => this._icon(name),
      chipSheet: () => this._chipSheet, laundryOnHouse: () => this._view === "f3", isConnected: () => this.isConnected }));
  }
  // a „még N” chip ablaka: a fejlécből kimaradt chipek (chip-sheet.js)
  get _chipSheet() {
    return (this._chipSheetPart ||= new ChipSheet({ frame: () => this._frame, icon: (name) => this._icon(name), hidden: () => this._stateRender.hiddenChips(),
      bindHold: (box) => this._interaction.bindChipHold(box), marquee: (els) => this._header.marqueeChips(els) }));
  }
  // az emlékeztetők és az időzítők chipjeinek élő adata (reminders.js)
  get _reminders() { return (this._remindersPart ||= new Reminders({ hass: () => this._hass, config: () => this._config, changed: () => this._renderState() })); }
  // a riasztó: a dokk gombja, élesítés, kikapcsolás PIN-nel (alarm.js)
  get _alarm() {
    return (this._alarmPart ||= new AlarmControl({ hass: () => this._hass, config: () => this._config, frame: () => this._frame,
      reducedMotion: () => this._popups.reducedMotion(), showToast: (text, undo, label) => this._popups.showToast(text, undo, label), icon: (name) => this._icon(name),
      popOut: (el, from, done) => this._popups.popOut(el, from, done), popIn: (el, from) => this._popups.popIn(el, from), askPin: (page, opts) => this._popups.askPin(page, opts) }));
  }

  setConfig(config) {
    this._config = {
      path: "/local/render",
      reminders: E.reminders, // az emlékeztetők listája és az időzítők (reminders.js) – a fejléc chipjei; null = nincs
      timers: E.echoTimers,
      // model = a kapumodell-szenzor (élő állás, common/gate.js); position = tartalék, ha az nincs (a kamera-osztályozó)
      gate: { script: E.gateOpenScript, state: E.gateState, position: E.gatePositionCamera, model: E.gatePosition },
      shopping: "todo.house_todo_4",
      covers: "cover.unit_11_shutter",
      lights_off: ["switch.house_switch_19", "light.house_light_5"],
      guest: "input_boolean.house_flag_5",
      sleep: null, // a gyerekszoba alvásjelzője: { entity, name } – az entitás „on” állapotában látszik; null = nincs (a valódi a beállításban: a név nem kerülhet a nyilvános csomagba)
      guest_wifi: E.guestWifiDevices, // a vendég wifi eszközei (Deco X50, egy külön szkript) – a Vendég mód chip második sora; null = nincs
      alarm: "alarm_control_panel.alarm", // riasztó (Alarmo) – a dokk gombja; null = nincs (akkor a „Lámpák ki” gomb marad a dokkban)
      alarm_pin_len: 4, // a riasztó PIN-kódjának hossza (4–8) – csak tartalék: a hosszt a HA szkriptje adja (script.dashboard_alarm_pin_length, a secrets.yaml riasztókódjából; alarm.js)
      music: "media_player.house_speaker", // a zene-chip (a fejlécben a személyek után, telefonon a chipek között) – koppintásra az actions.music; null = nincs
      people: [], // a fejléc személy-jelzői (cards/person-card.js): [{ entity, device, tap_action?, hold_action? }]
      glass: "", // "pre" = előre elmosott háttér az élő elmosás helyett (common/design.js, weather-background.js _preblur)
      // a browser_mod ablakok közös stílusa (CSS a ha-dialog-ra): minden style nélküli popup megkapja; size: wide esetén a
      // popup_style_wide is hozzáfűződik. HA / browser_mod frissítés után csak ezt kell igazítani (ha-compat: withPopupStyle)
      popup_style: null, popup_style_wide: null,
      fit_height: true, // a nézet a böngészőablak aljáig ér; false = a szülő elem méretét veszi fel (próbaoldal: 1024 × 1638-as keret)
      background: null, // háttérkép (a próbaoldal használja: /local/ossz.jpg); null = sötét színátmenet
      background_dim: 0, // a háttérkép sötétítése 0…1 (a ház és a feliratok olvashatóságához)
      background_sky: null, // dinamikus háttér – sablon SVG {token}-ekkel; a /local/render/house-sky.js modul (<house-sky>) színezi a nap állása
      // szerint; a background a tartalék, amíg betölt (tesztelés: …/fooldal?sky=-8 → adott napmagasság; ?egbolt=demo → végigfut)
      actions: {}, // bell, day (az óra), reminders, bills, shopping, wifi, music – a dokk és a chipek felugró ablakai (browser_mod)
      card: {}, // a 3D kártya saját beállításai (pl. rooms), minden szint ezt kapja
      info: [], // HA-kártyák az infó-oszlopban (időjárás, naptár …)
      // a Több lap oldalai: { id, title, icon, columns?, cards: [...], state_title?: { entity, map: { állapot: [cím, ikon] }, default: [cím, ikon] } }
      // state_title: a cím és az ikon egy entitás állapotától függ (pl. Fűtés / Hűtés / Klíma: Ki a ház üzemmódja szerint)
      pages: [],
      ...config,
    };
    // a kapu alapértékei mélyen összefésülve: egy YAML-ban megadott gate: blokk (pl. a kapucsengő-kártyáé, model nélkül) ne kapcsolja ki az élő modellt
    this._config.gate = { script: E.gateOpenScript, state: E.gateState, position: E.gatePositionCamera, model: E.gatePosition, ...(config.gate || {}) };
    this._view ||= "f3"; // első beállításkor az alapnézet (Földszint); újraépítésnél a mostani nézet marad
    this._floors ||= {};
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    setGlass(this._config.glass);
    this._bg.preblurGeo(); // ha már nem álüveg: a --house-preblur lekerül (új képet a következő égbolt-kép ad)
    for (const k in this._floors) this._floors[k].el.remove();
    this._floors = {};
    this._cards = { info: [], page: [], clock: [], people: [] };
    // Újraépítésnél a régi keretre mutató gyorsítók törlődnek: az égbolt (<house-sky>) az új .sky-ba kerüljön, a lámpalista és az
    // előre-betöltés a friss beállítással fusson, az előző infó-oszlop megfigyelője pedig ne maradjon meg.
    this._bg.reset();
    this._dock.resetCache();
    this._chipSheetPart?.close(true); // a régi keretben nyílt
    clearTimeout(this._preloadTimer);
    this._preloadTimer = null;
    this._infoResizeObserver?.disconnect();
    this._infoMutationObserver?.disconnect();
    // a kirajzolás gyorsítói is törlődnek (chipek, bal szél, csoportok), különben az új keretben üresen maradnának a következő változásig; a nyitott oldal és a térkép
    // alapra áll
    this._stateRenderPart?.invalidate();
    this._header.resetEdge();
    this._pages.reset();
    this._map.reset();
    this._camTiles.drop(); // a Kívül nézet csempéi az új keretben újra létrejönnek (különben a régi kártyákra mutató lista miatt üresek maradnának)
    this._build();
    if (this._hass) { try { this._renderState(); } catch (e) { console.warn("[nappali] újraépítés utáni kirajzolás:", e); } }
    if (this.isConnected) this._fitHeight(); // az új keret is kapja meg a teljes képernyős módot (.fr.fs)
  }

  set hass(h) {
    const old = this._hass;
    this._hass = h;
    setErrorReportHass(h); // a dashboard hibái a HA-ba (common/error-report.js)
    // A megfigyelő hibája nem akadályozhatja a kártyák frissítését.
    try { healthFeed(h).sample(h, Date.now()); }
    catch (err) {
      if (!this._healthError) console.warn("A rendszerfelügyelet mintavétele sikertelen", err);
      this._healthError = true;
    }
    noteHassClock(h); // a tablet órájának eltérése a HA-tól (common/gate.js – a mozgó kapu állásához)
    if (!old) flightRecorderReport(h); // ha az előző betöltés nyom nélkül halt meg, a nyomai a HA naplójába kerülnek
    this._hassUpdateCount = (this._hassUpdateCount || 0) + 1;
    // hibahatárral (ha-compat: setHass): egy hibás beágyazott kártya nem állítja le a többit és a keret rajzát
    for (const f of this._shownFloors()) setHass(this._floorView(f), h);
    for (const slot of ["info", "page", "clock", "people"]) for (const c of this._cards[slot] || []) setHass(c, h);
    this._dialogsPart?.setHass(h); // a nyitott saját ablak kártyája
    this._reminders.setHass(h);
    this._bg.updateSky();
    this._header.glassByDaylight(); // az üveg sötétsége a nap magasságából (csak változáskor ír)
    // a keret állapotrajza csak akkor fut, ha a legutóbb olvasott entitások valamelyike változott (vagy 20 mp telt el)
    if (old && this._frame && !hassChanged(this._renderDeps, old, h) && Date.now() - (this._renderedAt || 0) < 20000) return;
    this._renderState();
  }

  getCardSize() { return 30; }

  connectedCallback() {
    loadFonts();
    flightRecorderInit(); // fekete doboz (common/flight-recorder.js): az iPhone-on a folyamat leállásának nyomai
    installGlobalErrorReport(); // a saját csomagjaink el nem kapott hibái a HA-ba
    // a kamerakép 10 perces időkorlátja (idle.js armCameraTimeout) – a document bármely érintése újraindítja
    this._camPoke ||= () => this._idle.armCameraTimeout();
    for (const t of ["pointerdown", "wheel", "keydown"]) document.addEventListener(t, this._camPoke, { capture: true, passive: true });
    this._idle.armCameraTimeout();
    flightRecorderMark("csatolva", this._view);
    if (this._hass) flightRecorderReport(this._hass);
    // óra; a kameraértesítés eltűnése után az infó-oszlop visszajön (az értesítés a saját időzítőjével zárul) a szél (measureEdge) és a jelölők beszorítása
    // (_clampMarks) elrendezés-változáskor fut (ResizeObserver, kártyafrissítés), itt csak percenként tartalékként rejtett lapon (kikapcsolt képernyő, másik
    // alkalmazás) nem fut – láthatóvá váláskor a következő 5 mp-es ütem pótolja
    this._tickCount = 0;
    this._tickTimer = setInterval(() => {
      if (document.hidden) return;
      this._header.glassByDaylight();
      // a szintek állapotát (nyitott ablak, kameraértesítés, sötétítés) a szintek eseményei jelzik (house-view-update), ezért itt nem kell lekérdezni
      if (++this._tickCount % 12 === 0) { this._header.measureEdge(); this._clampMarks(); }
    }, 5000);
    this._resizeObserver = new ResizeObserver(() => this._layout());
    this._resizeObserver.observe(this);
    this._onWindowResize = () => this._fitHeight();
    addEventListener("resize", this._onWindowResize);
    this._onLocationChange = () => this._pages.applyDeepLink();
    addEventListener("location-changed", this._onLocationChange);
    addEventListener("popstate", this._onLocationChange);
    queueMicrotask(this._onLocationChange);
    this._pages.armTimeout();
    this._fitHeight();
    setTimeout(this._onWindowResize, 1000); // a HA nézet elrendezése után még egyszer (görgetősáv-ellenőrzés)
    this._watchPopups(); // a browser_mod ablak bezárása után a keret magassága újra számolódik (layout.js – nyitott ablak alatt nem mér)
    if (/[?&]perf\b/.test(location.search)) this._perf.start();
    // a keret a képernyővédőt nem figyeli (képernyővédő alatt is minden fut tovább, az 1 perces visszaváltás is)
    this._idle.armReturn();
    // A nézetváltás (HA-nézetek között) leválasztja a keretet; visszacsatoláskor a fejléc figyelője újra figyel (a személy-kapszula
    // nyílásakor a zene-chip így újra igazodik; a figyelő különben csak az újraépítéskor jönne létre).
    const hdrc = this.shadowRoot?.querySelector(".hdrc");
    if (this._headerResizeObserver && hdrc) this._headerResizeObserver.observe(hdrc);
    // álüveg: a leválasztás leállította a helyfigyelőket, ezért visszacsatoláskor újraindulnak (az elmosott kép megvan, nem kell új
    // égbolt-kép)
    this._bg.reattach();
    this._camLink.init(); // a kameranapló megnyitása a browser_mod ablakokból (camera-link.js)
    this._dialogs.init(); // a saját ablak bezárási kérésének figyelője (dialogs.js)
    this._reminders.init(); // feliratkozás az emlékeztetők listájára (reminders.js)
    // Nézetváltás után mozgó kapunál az élő állás újra fusson (a leválasztás leállította; a set hass mozgás közben nem rajzol,
    // mert a kapu entitásai ilyenkor nem változnak).
    if (this._hass && this._frame && this._config?.gate) { const p = gatePos(this._hass, this._config.gate); this._stateRender.gateLive(p.moving || !!p.settle); }
  }

  disconnectedCallback() {
    this._camLinkPart?.drop();
    this._remindersPart?.drop(); // leiratkozás az emlékeztetők listájáról
    this._dialogsPart?.drop(); // a nyitott saját ablak azonnal zárul (a tartalma ehhez a dashboardhoz tartozik)
    for (const t of ["pointerdown", "wheel", "keydown"]) document.removeEventListener(t, this._camPoke, { capture: true });
    this._idlePart?.dispose(); // a visszaváltás és a kamerakép időkorlátja (idle.js)
    this._bgPart?.preblurStop(); // álüveg: a helyfigyelők leállnak
    this._deviceLinkPart?.dispose(); // a device-link.js újrapróbálása
    clearInterval(this._tickTimer);
    this._dockPart?.dispose(); // a „Lámpák ki” utólagos ellenőrzése
    this._alarmPart?.dispose(); // riasztó-visszaszámlálás
    cancelAnimationFrame(this._clampRaf);
    this._clampRaf = 0;
    // A háttér-csapadék állapota megmarad; visszacsatoláskor a szintek _update-je egyezteti. A „kind” törlése miatt az elállt
    // eső rétege bekapcsolva ragadna, mert a következő hívás már azonosnak látná az állapotot.
    this._bgPart?.stopLightning();
    this._resizeObserver?.disconnect();
    removeEventListener("resize", this._onWindowResize);
    this._unwatchPopups();
    removeEventListener("location-changed", this._onLocationChange);
    removeEventListener("popstate", this._onLocationChange);
    this._perfPart?.stop();
    // a leválasztott keret többi időzítője se fusson tovább (oldal-visszazárás, szintek előre-betöltése, buborék, térkép-lencse)
    this._pagesPart?.dispose(); // az oldal és a Több panel zárási ideje
    clearTimeout(this._preloadTimer);
    this._preloadTimer = null;
    this._stateRenderPart?.dispose(); // a mozgó kapu élő állása (state-render.js gateLive)
    this._chipSheetPart?.close(true); // a „még N” ablaka (és a billentyűfigyelője)
    this._popupsPart?.dispose(); // az értesítő és a „Poros végzett” buborék időzítője
    this._mapPart?.dispose();
    // a chipek megfigyelője (bal felső szabad hely), a kameracsempék frissítése
    this._chipsResizeObserver?.disconnect();
    this._chipsResizeObserver = null;
    this._headerResizeObserver?.disconnect(); // a fejléc figyelője (személy-kapszula); visszacsatoláskor újra figyel (connectedCallback)
    this._camTilesPart?.dispose();
    this._interactionPart?.dispose(); // a koppintás-nyom időzítője
  }

  _icon(i) { return `<ha-icon icon="${i}"></ha-icon>`; }

  // ---- állapotrajz: mikor kell rajzolni, a figyelő hass; a rajz maga: state-render.js ----
  _renderState() {
    if (this._swapping) { this._swapRenderPending = true; return; } // szintcsere-animáció alatt a végén rajzol (_animateSwap)
    const real = this._hass;
    if (!real || !this._frame) return;
    const deps = new Set(); // az olvasott entitások (trackStates): a set hass ezek alapján dönt
    this._hass = trackStates(real, deps);
    try {
      try { this._stateRender.render(); } catch (e) { warnOnce("render", "a keret állapotrajza hibát dobott:", e); }
      // a riasztó gombja (és belépéskor az automatikus PIN-ablak) külön fut – ne függjön a keret többi részének hibátlanságától
      if (this._config.alarm) try { this._alarm.render(); } catch (e) { warnOnce("alarm", "a riasztó gombja hibát dobott:", e); }
    } finally { this._hass = real; this._renderDeps = deps; this._renderedAt = Date.now(); }
  }

  // a dashboard gombjainak műveletei (tap_action formátum: browser_mod popup, navigálás, szolgáltatás, more-info) – a közös értelmező
  // (ha-compat: handleAction); a sikertelen szolgáltatáshívást a buborék jelzi
  _action(a, entity) { handleAction(this, this._hass, a, entity, (text) => this._popups.showToast(text)); }

  // A keret és az önálló részei (dokk, chipek, kapu, nyugtázás) ezen át küldenek parancsot (common/ha-compat: callService). Ha a HA hibát ad
  // vissza, ne maradjon kezeletlen ígéret-elutasítás, és ne jelezzen sikert például az „Összes redőny fel” buborék; a buborék: „<név>: a parancs
  // nem sikerült”. what: a név, ha nem egyetlen entitásé.
  _call(domain, service, data, what) {
    return callService(this._hass, domain, service, data, undefined, () => this._popups.showToast(serviceFailText(this._hass, data, what)));
  }

  _build() {
    const r = this.shadowRoot;
    // A dokk feliratai mind .lb-ben vannak (egysorosak, ha nem férnek ki: …). Az „Összes redőny” és a „Bevásárlás” mellett ott a rövid „Redőnyök”, illetve
    // „Lista” is (a keskeny csempén ez látszik, lásd styles.js .db.cv), különben a szövegcsomópontok a keskeny dokkban két sorba törnének, illetve kilógnának.
    r.innerHTML = `<style>${DASHBOARD_CSS}</style>
    <div class="fr"><i class="sap"></i>
      <div class="sky"></div>
      <canvas class="wxbg"></canvas>
      <div class="floors"></div>
      <div class="flashbg"></div>
      <div class="hdr"><div class="sp"></div><button class="chip np" data-act="music" hidden></button><div class="hdrc"></div>
        <button class="hb bell" data-act="bell" title="Értesítések">${this._icon("mdi:bell-outline")}<span class="bd"></span></button></div>
      <div class="clk"></div>
      <div class="chips"></div>
      <div class="info"></div>
      <div class="legend"></div>
      <div class="nseg"></div>
      <div class="dock">
        <div class="seg"><span class="views"></span><span class="ind"><i class="sh"></i></span>
          <span class="sep"></span><span class="mps"><button class="mp" data-m="temp" title="Hőtérkép">${this._icon("mdi:thermometer")}</button>
          <button class="mp" data-m="hum" title="Páratérkép">${this._icon("mdi:water-percent")}</button><span class="mind"><i class="sh"></i></span></span></div>
        <button class="db gate" title="Tartsd nyomva 1 mp-ig a nyitáshoz"><span class="gp"></span><span class="rg"></span>${this._icon("mdi:gate")}<span class="pc"></span><span class="lb">Kapu</span></button>
        ${this._config.alarm ? `<button class="db alarm" data-alarm title="Riasztó"><span class="ap"><i class="pg"></i><i class="sh"></i></span><i class="rr"></i><i class="rr"></i>${this._icon("mdi:shield-off-outline")}<span class="md"></span><span class="lb">Riasztó</span></button>` // a „Lámpák ki” helyén; az a Több panelbe került
          : `<button class="db" data-off>${this._icon("mdi:lightbulb-group-off-outline")}<span class="bd"></span><span class="lb">Lámpák ki</span></button>`}
        <div class="db cv"><div class="ud"><button data-cv="open" title="Összes redőny fel">${this._icon("mdi:arrow-up")}</button>
          <button data-cv="close" title="Összes redőny le">${this._icon("mdi:arrow-down")}</button></div><span class="lb"><span class="f">Összes redőny</span><span class="s">Redőnyök</span></span></div>
        <button class="db" data-act="shopping">${this._icon("mdi:cart-outline")}<span class="bd"></span><span class="lb"><span class="f">Bevásárlás</span><span class="s">Lista</span></span></button>
        <button class="db" data-more>${this._icon("mdi:dots-horizontal")}<span class="lb">Több</span></button>
      </div>
      <div class="more"></div>
      <div class="page"><div class="pg-h"><button class="pgx" data-pgx title="Vissza">${this._icon("mdi:arrow-left")}</button><h1></h1></div><div class="pg-b"></div></div>
      <div class="snack"><span></span><button hidden>Visszavonás</button></div>
    </div>`;
    this._frame = r.querySelector(".fr");
    this._floorsBox = r.querySelector(".floors");
    // háttérkép: a keret és az oldalak mögött ugyanaz (rögzítve, nem görög), opcionális sötétítéssel
    if (this._config.background) {
      const dim = Math.min(1, Math.max(0, +this._config.background_dim || 0));
      const bg = `linear-gradient(rgba(0,0,0,${dim}), rgba(0,0,0,${dim})), url("${String(this._config.background).replace(/"/g, "")}") center / cover no-repeat fixed`;
      // „fixed”: a kép a képernyőhöz igazodik, így pontosan fedi a nézet hátterét (views[0].background), amelyet a HA a
      // telefon rendszersávjai alá is kirajzol – a keret széleinél nincs illesztés
      this._frame.style.background = bg;
      r.querySelector(".page").style.background = bg;
    }
    this._interaction.bind();
    this._header.glassByDaylight();
    this._setView(this._view, true);
    this._mountCards(r.querySelector(".info"), this._config.info || [], "info");
    { // az infó-oszlop alsó halványítása (görgetéskor, a kártyák méretváltozásakor és az elrendezéskor újraszámolódik)
      const info = r.querySelector(".info");
      this._infoFade = () => info.classList.toggle("fe", info.scrollTop + info.clientHeight < info.scrollHeight - 4);
      info.addEventListener("scroll", this._infoFade, { passive: true });
      // a telefonos sáv újraillesztése, ha egy kártya újrarajzolta (house-strip) vagy a chipek változtak (egyszer képkockánként)
      this._infoFitSoon = () => { if (!this._frame?.classList.contains("narrow") || this._infoFitRaf) return; this._infoFitRaf = requestAnimationFrame(() => { this._infoFitRaf = 0; this._infoFit(); }); };
      info.addEventListener("house-strip", this._infoFitSoon);
      // ha az infó-oszlop magassága változik (pl. betöltődtek a naptár eseményei), tableten / PC-n újra lefut az elrendezés (a ház
      // helye)
      this._infoRelayoutSoon = () => { if (this._frame?.classList.contains("narrow") || this._infoRelayoutRaf || info.offsetHeight === this._infoLaidOutHeight) return; this._infoRelayoutRaf = requestAnimationFrame(() => { this._infoRelayoutRaf = 0; this._layout(); }); };
      this._infoResizeObserver = new ResizeObserver(() => { this._infoFade(); this._infoRelayoutSoon(); });
      this._infoResizeObserver.observe(info);
      this._infoMutationObserver = new MutationObserver(() => { for (const c of info.children) this._infoResizeObserver.observe(c); this._infoFade(); });
      this._infoMutationObserver.observe(info, { childList: true });
      for (const c of info.children) this._infoResizeObserver.observe(c);
    }
    this._header.mountClock(r.querySelector(".clk"));
    // a személyek saját komponense (cards/person-card.js) – a beállítás people listájából (people: [{ entity, device, tap_action?, hold_action? }])
    this._cards.people = [];
    if (this._config.people.length) {
      const el = document.createElement("house-person-card");
      el.setConfig({ persons: this._config.people });
      this._cards.people = [el];
      el.toggleAttribute("compact", this._frame.classList.contains("narrow")); // telefonon kisebb kör, a hely és az idő a kör alatt (person-card.js)
      r.querySelector(".hdrc").appendChild(el);
      setHass(el, this._hass);
      // a kapszula nyílásakor / csukódásakor a fejléc jobb oldala szélesebb / keskenyebb lesz: a zene-chip újra megmérődik, és a helyére csúszik
      // (header.js)
      this._headerResizeObserver?.disconnect();
      this._headerResizeObserver = new ResizeObserver(() => { this._header.markMoved(); this._header.measureEdge(); if (this._frame?.classList.contains("narrow")) this._layout(); }); // telefonon a felirat a sor magasságát változtatja: alatta a chipek
      this._headerResizeObserver.observe(r.querySelector(".hdrc"));
    }
    // Minden érintés, görgetés, billentyű újraindítja a visszaváltás idejét (idle.js armReturn); a nyitott Több panel zárási
    // idejét is újraindítja. A figyelő egyszer kerül fel, eltárolt függvénnyel, különben minden _build (setConfig) újabb
    // hármat tenne a host elemre (15 setConfig után 16-16-16, érintésenként 16 időzítő-újraindítás).
    if (!this._idlePoke) {
      this._idlePoke = () => { this._idle.armReturn(); this._pages.armMoreTimeout(); };
      for (const t of ["pointerdown", "wheel", "keydown"]) this.addEventListener(t, this._idlePoke, { capture: true, passive: true });
    }
    // a szintgombra koppintva (a kijelöltre is) a nézet lágyan vissza az alaphelyzetbe; a váltást az interaction.js végzi
    this._frame.addEventListener("click", (ev) => {
      const vb = ev.target.closest?.("button[data-v]");
      if (!vb) return;
      const v = this._floors[vb.dataset.v]?.el || Object.values(this._floors).find((x) => x.el?.hasEngine)?.el;
      v?.resetView(VIEW_FLOOR[vb.dataset.v] === "kulso" ? "out" : "in");
    }, true);
    this._setView(this._view, true); // a kártyák és az óra után még egyszer (elrendezés, lencse)
  }

  // ---- szabványos HA-kártyák (infó-oszlop, oldalak): a HA saját kártyakészítőjével; full: true = a rács teljes szélessége ----
  _mountCards(box, list, slot) {
    const mine = (this._cards[slot] = []); // a betöltés aszinkron – csak a saját (még élő) listába kerüljön kártya
    box.replaceChildren();
    if (!list.length) return;
    const make = async () => {
      const helpers = await cardHelpers();
      if (this._cards[slot] !== mine) return; // közben másik oldal nyílt vagy bezárult: az elárvult rács nem kap kártyát és hass-t
      // a később betöltődő (HACS-) kártya hibakártyája ll-rebuild-del cserélődik, a listában is (ha-compat: createCard)
      const swap = (n, o) => { const i = mine.indexOf(o); if (i >= 0) mine[i] = n; setHass(n, this._hass); if (slot === "page") this._pageCardMotion(n); };
      for (const cfg0 of list) {
        const { full, ...cfg } = cfg0;
        let el;
        if (helpers) {
          el = createCard(helpers, cfg, this._hass, swap);
          mine.push(el);
        } else {
          el = document.createElement("div");
          el.className = "ph";
          el.textContent = `HA-kártya: ${cfg.type}`; // próbaoldalon (nincs HA kártyakészítő)
        }
        if (full) el.classList.add("full");
        if (slot === "page") this._pageCardMotion(el);
        box.appendChild(el);
      }
      if (slot === "info") this._layout(); // a nézet az infó-oszlop alá igazodik
    };
    make().catch((e) => console.warn("haz-nappali: HA-kártya", e));
  }

  // A Több oldalán a kártya beúszása (styles.js: .page.on .hac > * – pgc, átlátszóság + eltolás) alatt az átlátszó kártyaelem a benne lévő
  // üveg elmosásának gyökere lesz: az üveg ~0,6 mp-ig teljesen átlátszó volna, a végén hirtelen üvegre váltana. Ezért a mozgó üveg itt is
  // elmosás nélküli sötét felület: a mozgás idejére .mv kerül rá (styles.js), a saját beúszása végén le.
  _pageCardMotion(el) {
    if (calm()) return;
    el.classList.add("mv");
    const done = () => { clearTimeout(t); el.classList.remove("mv"); el.removeEventListener("animationend", end); };
    const end = (e) => { if (e.target === el && e.animationName === "pgc") done(); };
    const t = setTimeout(done, 1600); // tartalék: ha az animationend elmaradna (pl. a kártya közben kicserélődött)
    el.addEventListener("animationend", end);
  }
}
applyMixins(HouseDashboard, FloorsMixin, LevelSwitchMixin, LayoutMixin);

// a két elem regisztrálása (a 3D-s ház előbb); ha a csomag kétszer töltődne be, a második már nem regisztrál
defineElement("house-3d-view", HouseView);
defineElement("house-dashboard-impl", HouseDashboard);
