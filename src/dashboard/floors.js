// A szintek: nézetenként egy house-3d-view (Kívül, Földszint, Emelet) a keret horgaival (_update, _onCameraBusyChange, _onPopupRectChange,
// _onTargetBoxReady); egyszerre egy nyitott ablak, a többi szint elsötétítése, a jelölők szélre igazítása, a kicsi szint, előtöltés.
import { flightRecorderMark } from "../common/flight-recorder.js";
import { applyMarkerTranslate } from "../house-view/house-view.js";

// a nézetek és feliratuk: views.js (a régi import-útvonal is működjön)
import { VIEW_FLOOR, VIEW_LABELS } from "./views.js";
export { VIEW_FLOOR, VIEW_LABELS };

export class FloorsMixin {
  // ---- szintek: nézetenként egy house-3d-view a valódi szinttel (Kívül, Földszint, Emelet); a keret helyezi el ----
  _floorView(f) {
    if (this._floors[f]) return this._floors[f].el;
    const real = VIEW_FLOOR[f], el = document.createElement("house-3d-view");
    const cfg = { ...this._config.card, path: this._config.path, floors: [real], default_floor: real, height: "fill", bare: true, place: true, image_radius: 0, precip_behind: true };
    if (real === "emelet") cfg.cam_alerts = []; // kameraértesítés csak egy példányban
    if (real === "foldszint") cfg.sleep = this._config.sleep;
    el.setConfig(cfg);
    el.style.zIndex = /** @type {any} */ (2);
    // nyitott 3D-ablak: egyszerre csak egy szinten; a szintek rétege ilyenkor a fejléc / dokk fölé kerül a szint
    // eseményei (house-view.js, „nyilvános felület”) – a keret a szint belsejébe nem nyúl
    el.addEventListener("house-view-update", () => { this._onFloorUpdate(f); this._dimFloors(); this._clampMarksSoon(); });
    el.addEventListener("house-open-heating", () => { this._pages.toggleMore(false); this._pages.show("futes"); });
    el.addEventListener("house-camera-busy", () => this._bg.syncFloorPrecip());
    el.addEventListener("house-popup-rect", () => this._syncUnderMarks()); // a nyitott ablak alatt a többi szint jelölői sem ütnek át
    el.addEventListener("house-target-box", () => this._layout()); // megjött a forgatási csomag – más a ház doboza
    el.addEventListener("house-markers-placed", () => this._clampMarksSoon()); // méretváltozás után a jelölők az új helyükön: a szélre igazítás ehhez mér
    el.addEventListener("house-vacuum-done", (ev) => this._popups.showVacuumDone(ev.detail)); // a „Poros végzett” buborék a keret rétegében, a dokk fölött (popups.js)
    // a kicsi szintre koppintva helycsere (az új nagy alaphelyzetből indul; csak a nagy forog)
    el.addEventListener("click", (ev) => { if (el.hasAttribute("mini")) { ev.stopPropagation(); el.resetView("in", true); this._setView(f); } });
    this._floorsBox.appendChild(el);
    this._floors[f] = { el, open: null };
    if (this._hass) el.hass = this._hass;
    return el;
  }

  // egy szint nyitott ablaka alatt a többi (látható) szint jelölői is elrejtőznek (house-3d-view markUnder)
  _syncUnderMarks() {
    const fl = Object.values(this._floors || {});
    for (const x of fl) {
      x.el.setOtherPopupRects(fl.filter((y) => y !== x && !y.el.hidden).map((y) => y.el.popupRect).filter(Boolean));
    }
  }

  // ha valamelyik szinten ki van jelölve szoba (a kártya .dim rétege be van kapcsolva), a többi szint elsötétül
  _dimFloors() {
    const on = Object.entries(this._floors).filter(([, x]) => !x.el.hidden && x.el.roomSelected).map(([k]) => k);
    for (const [k, x] of Object.entries(this._floors)) x.el.dimmed = on.length > 0 && !on.includes(k);
  }

  _onFloorUpdate(f) {
    const o = this._floors[f], open = o?.el.openPopupId || null;
    if (!o) return;
    // látszik-e a kamera személyészlelés-értesítése (beúszó kép a kamera jelölőjéből)
    const alert = o.el.cameraAlertShown;
    if (o.open === open && o.alert === alert) return;
    const opened = open && o.open !== open;
    if (o.open !== open) flightRecorderMark("ablak", `${f}:${open || "zárva"}`);
    o.open = open;
    o.alert = alert;
    if (opened) for (const [k, x] of Object.entries(this._floors)) if (k !== f && x.el.openPopupId) x.el.closePopups();
    const any = Object.values(this._floors).some((x) => x.el.openPopupId), busy = any || Object.values(this._floors).some((x) => x.alert && !x.el.hidden);
    // nyitott 3D-ablak vagy kameraértesítés: a szintek rétege felülre, az infó-oszlop és a chipek elhalványulnak (ne lógjanak bele)
    // kézzel megnyitott kamera (élőkép, napló) – mint a személyészlelésnél: az infó-oszlop (naptár, időjárás) és a chipek maradnak, a
    // kamera-ablak eléjük kerül (--popup-z), a ház mögöttük marad (a kamera mindig elöl legyen, a naptár ne tűnjön el feleslegesen)
    const camOnly = any && Object.values(this._floors).every((x) => !x.el.openPopupId || /^(cam|log):/.test(x.el.openPopupId));
    this._floorsBox.classList.toggle("top", busy);
    this._floorsBox.classList.toggle("alert", busy && (!any || camOnly)); // csak kameraértesítés: a ház nem kerül az infó-oszlop elé (lásd .floors.top.alert)
    // kamera-ablak (élőkép, napló) nyitva: a dokk (kapu) és a fejléc kattintható marad; üres helyre koppintva így is bezárul (a keret kattintása)
    this._floorsBox.classList.toggle("modal", Object.values(this._floors).some((x) => x.el.openPopupId && !/^(cam|log):/.test(x.el.openPopupId)));
    // az infó-oszlop (naptár, időjárás) és a chipek csak nyitott ablaknál (pl. kézzel megnyitott kamera) rejtőznek el, személyészlelés-élőképnél
    // láthatók maradnak – a kamerakép --camera-toast-z: 6 értékkel eléjük kerül, a ház mögöttük marad
    this._frame.classList.toggle("busy", any && !camOnly);
    for (const x of Object.values(this._floors)) x.el.style.zIndex = x.el.openPopupId || x.alert ? 3 : 1;
    if (opened) this._pages.toggleMore(false);
  }

  _closeFloors() {
    for (const x of Object.values(this._floors)) if (x.el.openPopupId) x.el.closePopups();
  }

  _views() { return ["k3", "f3", "e3"]; }

  // a 3D Földszint / Emelet nézetben a másik szint kicsiben a bal felső szabad helyen (álló tableten)
  _sideSlotEnabled() { return !!this._frame && !this._frame.classList.contains("narrow") && !this._frame.classList.contains("wide"); }

  _miniView() { return this._sideSlotEnabled() ? { f3: "e3", e3: "f3" }[this._view] || null : null; }

  _shownFloors() { const m = this._miniView(); return m ? [this._view, m] : [this._view]; }

  // telefonon minden nézet külön szint; az első megnyitáskor a kép még töltött, így az 1 mp-es beúszás üresen futott le.
  // Az első megjelenés után a többi szint rejtve előre elkészül (a képeik betöltődnek)
  _preloadFloors() {
    if (this._preloadTimer || !this._isNarrow()) return;
    this._preloadTimer = setTimeout(() => {
      for (const f of this._views()) {
        if (this._floors[f]) continue;
        const el = this._floorView(f);
        // az elrejtés után az értesítés újraszámol (a létrehozáskor még látható szint elindíthatta a személyészlelés élőképét)
        if (!this._shownFloors().includes(f)) { el.hidden = true; el.refreshCameraAlerts(); }
      }
    }, 2500);
  }

  // a kép széle túlnyúlhat a képernyőn: a szoba- és kamerajelölők ne lógjanak ki (vízszintesen 8 px-re a széltől maradnak)
  _clampMarksSoon() { this._clampRaf ||= requestAnimationFrame(() => { this._clampRaf = 0; this._clampMarks(); }); }

  _clampMarks() {
    const fr = this._frame;
    if (!fr) return;
    const M = 8, ds = [];
    for (const x of Object.values(this._floors)) if (!x.el.hidden) ds.push(...x.el.markerElements());
    // előbb minden írás (az eltolás törlése), aztán egy menetben az olvasások, végül az írások – egy elrendezés-számolás jelölőnként egy helyett csak a
    // szélre igazítás része (d._edgeOffsetX) törlődik, a jelölők széthúzása (d._spreadOffset, lásd house-3d-view _spreadMarkers) marad a translate a
    // jelölő teljes helye (a 3D-ből vetített alaphely + széthúzás + szélre igazítás) – a közös applyMarkerTranslate írja
    const old = ds.map((d) => d._edgeOffsetX || 0);
    for (const d of ds) if (d._edgeOffsetX) { d._edgeOffsetX = 0; applyMarkerTranslate(d); }
    const F = fr.getBoundingClientRect();
    const fix = ds.map((d) => { const r = d.getBoundingClientRect(); return !r.width ? 0 : r.left < F.left + M ? F.left + M - r.left : r.right > F.right - M ? F.right - M - r.right : 0; });
    // ha egy jelölő szélre igazítása változott, a szintje újra elhelyezi a címkéit (markers.js _onMarkerClamp) – különben a hőfokcímke a régi
    // helyhez igazodva maradna (pl. a kicsi Földszinten a Gyerekszoba címkéje a jelölő fölött, mert a szintcsere alatt a Konyha jelölője alá került)
    const moved = new Set();
    ds.forEach((d, i) => {
      const c = Math.round(fix[i]);
      if (c !== (d._edgeOffsetX || 0)) { d._edgeOffsetX = c; applyMarkerTranslate(d); }
      if (c !== old[i]) moved.add(d.getRootNode().host);
    });
    for (const el of moved) el?.onMarkerClamp?.();
  }
}
