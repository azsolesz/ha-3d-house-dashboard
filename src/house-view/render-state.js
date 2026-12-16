// Állapot → kép (house-3d-view): minden hass-frissítéskor frissül a köd, a légáram, a porszívó, a TV, a kameraértesítések, a
// szobakamera, a jelölők, a kamerapöttyök, a felugró ablak és a szintgombok; a végén a 3D-motor (engine-sync.js).
import { sleepMarker } from "./sleep-marker.js";
import { laundryLabelHtml } from "./laundry-label.js";
import { CAMS, camUp, camSees, seesText } from "../common/data.js";
import { coverMotion } from "../common/cover-motion.js";
import { roomHvac, roomNight, HVAC_GRP, roomStatusRing } from "../common/helpers.js";
import { roomPolygon, FLOOR_NAME } from "./room-geometry.js";
import { flightRecorderMark } from "../common/flight-recorder.js";
import { reportError, setErrorReportHass } from "../common/error-report.js";
import HOUSE_ROOMS from "./rooms.json";
import { E } from "../common/model/entities.js";
import { resolvePrecipProbEntity } from "../common/model/weather-entity.js";

export class RenderStateMixin {
  // a nyitott ablak szobája: szobaablak (a szoba id-je) vagy a szoba eszközablaka (dev:<szoba>|…); egyébként null. a szintek
  // elhalványítása és a 3D-s kiemelés is ebből
  // a szobaablakból nyitott alablaknál (Poros, TV – popups.js push) is a szoba: a jelölő kijelölt marad, a kiemelés nem alszik ki
  _popupRoomId() { const p = this._openPopupId, n = this._viewPopups.nav; if (p && n?.top === p) return n.room; return !p || /^(log|cam|tv):/.test(p) ? null : p.startsWith("dev:") ? p.slice(4).split("|")[0] : p; }

  // menet közben a szobajelölők redőny-szelete a modell szerint nő / fogy (a közös rAF-hurokból; a többi szelet a legutóbbi rajzé)
  _coverRingLive() {
    if (this._coverRingOff) return;
    const cm = coverMotion();
    this._coverRingOff = cm.onFrame(() => {
      for (const r of this._rooms || []) {
        const m = this._marks?.[r.id];
        if (!m || !r.cover || !m._ring || !cm.moving(r.cover)) continue;
        const q = cm.pos(r.cover);
        if (typeof q !== "number") continue;
        const shut = Math.round(100 - q), key = [...m._ring, shut].map((x) => JSON.stringify(x)).join("|");
        if (m.dataset.k !== key) { m.dataset.k = key; m.querySelector(".r4").innerHTML = roomStatusRing(...m._ring, shut); }
      }
    });
  }
  // Állapot → kép: csapadék, köd, légáram, porszívó, TV, kameraértesítés, szobakamera, jelölők, kamerapöttyök, felugró ablak; a végén a 3D
  // (lámpák, redőnyök, jelzők, szobahatások – _syncEngine). Csak az _update hívja (a hass és a színpad megvan, az olvasások feljegyződnek).
  // Egy rész hibája ne állítsa meg a többit: hibánként (rész + üzenet) egyszer a konzolra és a fekete dobozba kerül; a többi rész ugyanúgy
  // frissül.
  _safe(name, fn) {
    try { return fn(); } catch (e) {
      const k = `${name}|${e?.message || e}`;
      if ((this._safeSeen ||= new Set()).has(k)) return;
      this._safeSeen.add(k);
      console.error(`haz-3d: ${name}`, e);
      flightRecorderMark("hiba", `${name}: ${e?.message || e}`.slice(0, 160));
      setErrorReportHass(this._realHass || this._hass); // a HA-ba is (common/error-report.js)
      reportError("house-view", name, e);
    }
  }

  _renderState() {
    const h = this._hass;
    if (!h || !this._built) return;
    // Napszak: éjjel (t ≥ 0,5) a köd sötétebb.
    const night = this._nightLevel() >= 0.5;
    // Időjárás: csapadék, villám, köd (a borús idő halványabb házát a motor rajzolja – _syncEngine).
    const w = h.states[this.weatherEntity]?.state || "";
    const fx = this._config.effects;
    // a hulló csapadék csak akkor, ha a jelenlegi órára legalább precip_min_prob % csapadékot mond az előrejelzés
    // (az Időkép állapota „rainy” / „snowy” is lehet pár %-nál); a borús idő sötétebb háza (_syncEngine) és a villám marad
    // a „snowy” állapot mindig hulló havat ad, a valószínűségtől függetlenül (az Időkép most-állapota havat mondott
    // 0 %-os órás esély mellett, és nem esett a hó); a szűrő csak az esőre / havas esőre / jégre marad
    this._safe("csapadék", () => {
      const rp = parseFloat(h.states[resolvePrecipProbEntity(this._realHass, this._config.precip_prob_entity)]?.state);
      const fall = !(Number.isFinite(rp) && rp < this._config.precip_min_prob);
      const kind = !fx ? null : w === "snowy" ? "snow" : !fall ? null : ["pouring"].includes(w) ? "pour" : ["rainy", "lightning-rainy", "hail"].includes(w) ? "rain"
        : w === "snowy-rainy" ? "sleet" : null;
      this._precipState = [kind, /lightning/.test(w) && fx];
      this._syncPrecip();
    });
    this._safe("köd", () => {
      if (this._fog) {
        // a keretben (bare) a Kívül nézetben nincs kártya-köd, csak az égbolté.
        // maszk nélkül, a 3D-s vászon mögött; a 3D-s nézetben (.pic.rot) továbbra is rejtve
        this._fog.classList.toggle("on", w === "fog" && !!fx && this._floor !== "kulso");
        this._fog.classList.toggle("n", night);
      }
    });
    // Klíma légáramlás: van igény (Agy + klímacsoport) ÉS a klíma valóban abban az üzemmódban megy (fűtés → heat, hűtés
    // → cool / dry) – így a kézzel kikapcsolt klíma nem „fúj” a képen.
    this._safe("légáram", () => this._climate.updateAirflows(fx)); // climate.js
    this.shadowRoot.querySelector(".pic").classList.toggle("fx", !!fx);
    this._safe("porszívó", () => this._vac.update());
    this._safe("tv", () => this._tv.update());
    this._safe("huzat", () => this._draft.update()); // drafts.js
    this._safe("hőfodor", () => this._heat.update()); // radiator-heat.js
    this._safe("kameraértesítés", () => this._camAlerts.update());
    this._safe("szobakamera", () => this._roomCams.update());
    // A kijelölt szoba (nyitott szobaablak, ha a szobának van poligonja ezen a szinten): a keret a .dim.on-ból tudja, hogy a többi szintet
    // elhalványítsa; a kiemelést, a riasztást és a hő- / páratérképet a 3D-ben a motor rajzolja a szobapoligonokra (_roomEffects).
    this._safe("kijelölés", () => {
      if (this._roomLayers) {
        const rid = this._popupRoomId(), open = rid && (this._rooms || []).find((r) => r.id === rid);
        this._roomLayers.dim.classList.toggle("on", !!open && !!roomPolygon(HOUSE_ROOMS[FLOOR_NAME[this._floor]], open.name));
      }
    });

    // Szobaikonok: négyszeletes állapotgyűrű (villany, klíma, eszközök, redőny); figyelmeztetésnél a jele kerül az ikon helyére.
    let labelsChanged = false;
    for (const r of this._rooms || []) {
      this._safe(`jelölő:${r.id}`, () => {
        const m = this._marks[r.id];
        m.classList.toggle("sel", this._popupRoomId() === r.id); // a szoba eszközablakánál is
        m.classList.toggle("mv", !!this._config.motion && (r.motion || []).some((e) => h.states[e]?.state === "on"));
        const isOn = (e) => h.states[e]?.state === "on";
        // Villany: lámpánként egy rovás + a kapcsoló hangulatfénye.
        const L = r.lights || [];
        const lOn = L.map((l) => isOn(l.e)), mood = L.map((l) => { const md = this._lights.moodLight(l.e); return !!md && isOn(md); });
        // eszközök: az „Egyéb eszközök” közül a kapcsolhatók / állapotot mutatók (a szenzorok közül csak a nyomtató)
        // a dashboard beállításából a szobához adott eszközök is annyi rovás, ahány eszköz a szobaablakban látszik;
        // a nem létező entitás az ablakban sem kap csempét (room-popup.js)
        const D = (r.extras || []).filter((x) => h.states[x.e] && !(x.e.startsWith("sensor.") && x.e !== E.printer));
        const dOn = D.map((x) => this._roomPop.deviceOn(x));
        // Klíma: éppen megy (központi agy) / üzemmód be, de most áll / ki.
        const act = roomHvac(r, h, this._config.hvac_entity);
        const mode = h.states[this._config.mode_entity]?.state;
        const canHeat = !!(r.rad || r.climate || r.grp), canCool = !!HVAC_GRP[r.grp]?.cool;
        // éjszakai módban a nem fűtő szoba szelete kékes szürke (nightidle); ha éjjel mégis fűt, a szokásos világító narancs
        const clim = !canHeat && !canCool ? null : act || (mode === "Fűtés" && canHeat ? (roomNight(r, h) ? "nightidle" : "heatidle") : mode === "Hűtés" && canCool ? "coolidle" : "off");
        // Redőny: mennyire van lent (0 = nyitva, 100 = zárva).
        let shut = null;
        if (r.cover && h.states[r.cover]) {
          const cs = h.states[r.cover], pos = cs.attributes.current_position;
          // a közös mozgásmodell állása (a parancskor nem ugrik a célra; menet közben a _coverRingFrame lépteti egész százalékonként)
          const cm = coverMotion(); cm.ingest(h, [r.cover]);
          const mp = typeof pos === "number" ? cm.pos(r.cover) : null;
          shut = typeof mp === "number" ? Math.round(100 - mp) : typeof pos === "number" ? 100 - pos : cs.state === "closed" ? 100 : 0;
          if (cm.moving(r.cover)) this._coverRingLive();
        }
        m._ring = [lOn, mood, dOn, clim];
        const al = this._alarms.info(r);
        m.classList.toggle("lit", lOn.some(Boolean) && !al);
        m.classList.toggle("warn", al?.lvl === "warn");
        m.classList.toggle("crit", al?.lvl === "crit");
        // A figyelmeztetés elsőbbséget élvez az alvásjelzéssel szemben.
        const sleep = sleepMarker(r, this._config.sleep, h.states);
        m.classList.toggle("asleep", !al && !!sleep?.asleep);
        if (sleep) {
          const label = al ? r.name : sleep.label;
          if (m.title !== label) m.title = label;
        }
        const icon = al?.icon ?? sleep?.icon ?? r.icon;
        const ic = m.querySelector("ha-icon");
        if (ic.getAttribute("icon") !== icon) ic.setAttribute("icon", icon);
        const key = [lOn, mood, dOn, clim, shut].map((x) => JSON.stringify(x)).join("|");
        if (m.dataset.k !== key) {
          m.dataset.k = key;
          m.querySelector(".r4").innerHTML = roomStatusRing(lOn, mood, dOn, clim, shut);
        }
        const tmp = m.querySelector(".tmp");
        if (tmp && r.laundry) {
          const html = laundryLabelHtml(h.states); // a futó mosás / szárítás (laundry-label.js); csak változáskor íródik
          if (tmp._html !== html) { tmp._html = html; tmp.innerHTML = html; tmp.hidden = !html; labelsChanged = true; }
        } else if (tmp) {
          // temp: külön hőmérő (pl. légtisztító), különben a termosztát mért értéke.
          const tv = r.temp ? parseFloat(h.states[r.temp]?.state) : NaN;
          const t = !isNaN(tv) ? tv : r.climate ? h.states[r.climate]?.attributes.current_temperature : null;
          const hu = r.hum ? parseFloat(h.states[r.hum]?.state) : NaN;
          // tizedesvesszővel, mint a szobaablak (climate.js) és a kártyák: „23,1° · 45%”; a % szóköz nélkül
          const parts = [t != null && isFinite(t) ? `${Number(t).toFixed(1).replace(".", ",")}°` : "", isNaN(hu) ? "" : `${Math.round(hu)}%`].filter(Boolean);
          if (tmp.textContent !== parts.join(" · ")) labelsChanged = true;
          tmp.textContent = parts.join(" · ");
          tmp.hidden = !parts.length;
        }
      });
    }
    this._safe("kazánjelölő", () => { if (this._boilerMarker.render(h.states)) labelsChanged = true; });
    // ha egy hőfokcímke szövege (így a szélessége) változott, megjelent vagy eltűnt, a címkék helye újra (markers.js: _placeMarkerLabels); 3D-s rajz
    // nélkül, a meglévő képkockából
    if (labelsChanged && this._placeKey) { this._placeKey = null; this._onEngineFrame(); }
    this._safe("kuka", () => this._trash.render()); // trash.js
    for (const c of CAMS[this._floor] || []) {
      this._safe(`kamerapont:${c.id}`, () => {
        const d = this._cameraDots?.[c.id];
        if (!d) return;
        const up = camUp(h, c);
        const a = (this._config.cam_alerts || []).find((x) => x.camera === c.camera);
        const w = up ? camSees(h, a) : {};
        const alarm = !!w.alarms?.length, person = !alarm && !!w.person, obj = !alarm && !person && (w.vehicle || w.animal);
        d.classList.toggle("on", up);
        d.classList.toggle("alarm", alarm); // füstjelző, tűzjelző, üvegtörés hangja
        d.classList.toggle("person", person);
        d.classList.toggle("obj", !!obj); // jármű / állat: felirat + fehér lüktetés, beúszó értesítés nélkül
        const lb = `<ha-icon icon="${alarm ? "mdi:alarm-light-outline" : person ? "mdi:account" : w.vehicle ? (w.moto && !w.car ? "mdi:motorbike" : w.bike && !w.car ? "mdi:bicycle" : "mdi:car") : w.dog && !w.cat ? "mdi:dog" : w.cat && !w.dog ? "mdi:cat" : "mdi:paw"}"></ha-icon>${seesText(w)}`;
        const le = d.querySelector(".lbl");
        if ((alarm || person || obj) && le._html !== lb) { le.innerHTML = lb; le._html = lb; }
        d.classList.toggle("tst", this._camAlerts.shown(c.camera)); // ha az értesítés látszik a kamera fölött, a felirat felesleges
        const ic = d.firstElementChild, icon = up ? "mdi:cctv" : "mdi:cctv-off";
        if (ic.getAttribute("icon") !== icon) ic.setAttribute("icon", icon);
        const lc = this._camLog.unseenCount(c), nb = d.querySelector(".nb"), nt = lc.n ? String(lc.n) : "";
        if (nb.textContent !== nt) nb.textContent = nt;
        nb.hidden = !lc.n;
        nb.classList.toggle("p", lc.person && !lc.alarm);
        nb.classList.toggle("al", lc.alarm);
      });
    }
    // a jelvényekhez 5 percenként frissül az éjszakai napló
    // csak az a szint kéri le, amelyiken van kamerapont (a jelvény ott látszik); különben az emelet naponta 864-szer kérdezne feleslegesen
    this._safe("napló", () => { if ((CAMS[this._floor] || []).length) this._camLog.refreshBadges(); });
    if (this._overlay) this._safe("ablak", () => this._viewPopups.render());
    try { this._syncEngine(); } catch (e) { console.warn("haz-3d: állapot", e); }
  }
}
