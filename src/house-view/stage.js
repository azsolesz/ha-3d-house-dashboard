// A színpad (house-3d-view): a kép felépítése szintváltáskor (3D-s vászon, rétegek, jelölők, kamerapöttyök, felugró ablakok rétege),
// a 3D-motor csatolása, a forgatás (egy ujj / egér, két ujj / görgő) és a modell betöltésének jelzése.
import * as THREE from "three";
import { flightRecorderMark } from "../common/flight-recorder.js";
import { ROOMS, CAMS } from "../common/data.js";
import { mergeRoom } from "../common/helpers.js";
import { fitBox, orbitGroup, getEngine, FLOOR_HEIGHT, CUT_HEIGHT } from "../engine/engine.js";
import { FLOOR_NAME, roomPolygon, roomCenter } from "./room-geometry.js";
import HOUSE_ROOMS from "./rooms.json";

export class StageMixin {
  // a ház doboza a 1920 × 1200-as képtérben (x0, x1, y0, y1): ehhez igazítja a keret a kép helyét és méretét (--pic-left / --pic-top / --pic-width / --pic-height).
  // a main-dashboardon a 3D-s kártya csak egy-egy szintet mutat (Kívül, Földszint, Emelet); a jelölők mindig a 3D-ből
  // vetítve, koppintás a szobapoligonokra. A doboz a betöltött modellből számolt cél-doboz (a ház alapnézetben a lehető legnagyobb;
  // forgatáskor a motor illeszt), addig a szint rögzített doboza (fitBox)
  _houseBox() { return this._engine?.targetBox(this._floor) || fitBox(this._floor); }

  // A forgatási csoport: a szintek együtt fordulnak (in), a Kívül nézet külön (out).
  get _orbitGroup() { return orbitGroup(this._floor); }

  _getEngine() {
    const c = this._config;
    // a 3D-s nézet (szintek és Kívül) 1 perc érintés nélkül visszaáll az alapnézetbe (return_3d mp, 0 = soha)
    return (this._engine = getEngine(c.model_path || `${c.path}/3d_21`, { version: c.model_version || "1", terrain: !!c.terrain, returnS: c.return_3d ?? 60 }));
  }

  // A kép (színpad) felépítése: a 3D-s vászon, a rétegek (csapadék, köd, légáram, porszívó, TV, szobakamera), a jelölők és a
  // kamerapöttyök (3D-s horgonnyal), a felugró ablakok és a kameraértesítés rétege.
  _renderStage() {
    if (this._view3d) { this._engine?.detach(this._view3d); this._view3d = null; }
    const eng = this._getEngine();
    const stage = this.shadowRoot.querySelector(".pic");
    stage.innerHTML = "";
    stage.classList.add("rot"); // a 3D-ben nem látszó rétegek rejtve (lásd CSS: .pic.rot)
    const cv = document.createElement("canvas");
    cv.className = "v3d";
    stage.appendChild(cv);
    this._loadingIndicator = null;
    this._buildLoadingIndicator(stage, cv, eng);
    this._built = true; // a színpad kész (set hass, _update és connectedCallback ezt nézi)
    this._buildStageLayers(stage);
    const ov = document.createElement("div");
    ov.className = "ov" + (this._floor === "kulso" ? " sm" : "");
    stage.appendChild(ov);
    this._openPopupId = null;
    const { pin, center } = this._markerPinner(eng);
    this._rooms = (ROOMS[this._floor] || []).map((r) => mergeRoom(r, this._config.rooms[r.id]))
      .filter((r) => !r.hero || r.at || r.ats || r.belowWindow); // a Kívül nézet „hős” jelölői (csak a hátsó oldalon látszanak): forgatva is
    this._draft.build(stage); // huzat a nyitott ablakoknál / ajtóknál (drafts.js)
    this._heat.build(stage); // hőfodor a fűtő radiátorok fölött (radiator-heat.js)
    this._buildRoomMarkers(ov, pin, center);
    this._boilerMarker.build(ov, pin, this._floor, CUT_HEIGHT[this._floor]);
    this._trash.build(ov, pin); // a kuka a bejárati lépcső előtt (trash.js; a jelölők közé csak akkor kerül, amikor látszik)
    this._buildCameraDots(ov, pin);
    this._bindOverlayTap(ov);
    this._bindOrbit(ov);
    // a robot felirata és érintési felülete a jelölők ELÉ kerül a rétegben: így a 44 px-es felület a jelölők alatt
    // van (ahol átfednek, a jelölőé a koppintás és a hosszú nyomás), a felirat és a robot közepe (.hc) a z-indexével felül marad (styles.js)
    if (this._vac.state()) ov.prepend(this._vac.state().lb);
    this._overlay = ov;
    this._popupLayer = this.shadowRoot.querySelector(".popl");
    this._viewPopups.bindTapEffects(this._popupLayer);
    this._popupLayer.replaceChildren();
    this._camAlerts.build(); // a kameraértesítések tárolója (camera-alerts.js)
    this._placeKey = null;
    if (this.isConnected) this._view3d = eng.attach(this, this._floor, cv, () => this._onEngineFrame());
    this._update();
  }

  // Betöltésjelző a ház helyén (a keret dobozának közepén), a 3D első képkockájáig; a vászon addig halvány.
  _buildLoadingIndicator(stage, cv, eng) {
    if (!eng.loaded && !eng.failed) { // betöltésjelző a ház helyén (a keret dobozának közepén), a 3D első képkockájáig
      const B = this._houseBox(), ld = (this._loadingIndicator = document.createElement("div"));
      ld.className = "v3load";
      ld.style.left = `${((B[0] + B[1]) / 2 / 19.2).toFixed(2)}%`;
      ld.style.top = `${((B[2] + B[3]) / 2 / 12).toFixed(2)}%`;
      ld.innerHTML = `<span class="rg"><svg viewBox="0 0 44 44"><circle class="tr" cx="22" cy="22" r="19"></circle><circle class="pr" cx="22" cy="22" r="19" pathLength="100"></circle></svg>` +
        `<span class="pc">0%</span></span><span class="cap">Betöltés…</span>`; // csak „Betöltés…”
      stage.appendChild(ld);
      cv.classList.add("fade");
      this._on3dProgress(eng.progress || 0);
    }
  }

  // A 3D-s vászon körüli rétegek: köd, légáram, szobakamera-doboz, porszívó, TV, kijelölés-sötétítés; a méretfigyelő a színpadon.
  _buildStageLayers(stage) {
    // Köd (.fog): a 3D-s vászon mögött (CSS z-index), maszk nélkül (a csapadékot és a villámot a keret rajzolja).
    const fg = document.createElement("div");
    fg.className = "fog";
    stage.appendChild(fg);
    this._fog = fg;
    this._climate.buildAirflows(stage); // klímák légárama (climate.js)
    const rms = document.createElement("div");
    rms.className = "rms";
    stage.appendChild(rms);
    this._vac.build(stage);
    this._tv.build(stage);
    const vacState = this._vac.state();
    if (vacState) { vacState.box.classList.add("n3"); vacState.lb.classList.add("n3"); }
    for (const d of this._tv.screens()) d.s.parentNode.classList.add("n3");
    const dim = document.createElement("div");
    dim.className = "dim";
    stage.appendChild(dim);
    this._roomLayers = { box: rms, dim }; // box: a szobakamera képe utána kerül; dim: a kijelölés jele a keretnek
    this._roomCams.reset(); // a szobakamerák rétegei (room-cameras.js) az új színpadon újra épülnek
    if (this._resizeTarget !== stage) {
      this._resizeObserver?.disconnect();
      this._resizeObserver = new ResizeObserver(() => this._layout());
      this._resizeObserver.observe(stage);
      this._resizeTarget = stage;
    } else requestAnimationFrame(() => { if (this._resizeTarget === stage && this.isConnected) { this._resizeObserver.unobserve(stage); this._resizeObserver.observe(stage); } });
  }

  // A jelölők 3D-s horgonya: pin(el, o) a jelölőre írja a horgonyt és a kezdő (rejtett) helyét; center(o): a szoba közepe a falak tetején.
  _markerPinner(eng) {
    const planeY = FLOOR_HEIGHT[this._floor] ?? 0;
    // ats: a jelölő több lehetséges helye [[x, y, z], [nx, nz]] párokban (pl. az udvari lámpa a homlokzatokon) – a kamera felé leginkább
    // néző látszik (lásd _onEngineFrame).
    const ancs = (o) => (o.ats || []).map((x) => (Array.isArray(x[0]) ? { p: new THREE.Vector3(...x[0]), n: x[1] || o.n || null } : { p: new THREE.Vector3(...x), n: o.n || null }));
    const anchor = (o) => o.at ? new THREE.Vector3(...o.at) : o.ats?.length ? ancs(o)[0].p : o.x != null ? eng.backProject(this._floor, o.x, o.y, planeY) : null;
    // a szobajelölők pontosan a szoba közepén (forgatva is), a ház-JSON alaprajzából
    const plan = HOUSE_ROOMS[FLOOR_NAME[this._floor]];
    // a jelölő a szoba közepe fölött, a falak tetejének magasságában (a szint vágása; „legyen teljesen a falak
    // tetejéig felvíve”). Eddig a padló síkján volt: ferde nézetben a szoba kamera felőli falához csúszott, nem a felülről látszó szoba (a falak
    // tetejének körvonala) közepén állt. A szuterinnek nincs vágása: ott a belmagasság (1,95 m). A koppintás (_roomAtPointer) továbbra is a padlón dől el
    const markerY = plan ? CUT_HEIGHT[this._floor] ?? plan.elev + 1.95 : 0;
    const center = (o) => {
      if (!plan || o.camera || o.at || o.ats || o.belowWindow) return null;
      const q = roomPolygon(plan, o.name);
      return q ? roomCenter(q.pts, markerY) : null;
    };
    const pin = (el, o) => {
      const c = center(o);
      // a redőny-ikon horgonya a modell ablaknyílásából jön, az első képkockában (markers.js windowMarkerPoint): addig nincs, a jelölő rejtve
      el._belowWindow = o.belowWindow ? o.cover : null;
      el._anchor3d = c || (o.belowWindow ? null : anchor(o));
      el._anchors3d = o.ats?.length ? ancs(o) : null;
      el._facing = o.n || null; el._minFacing = o.fmin ?? 0.2;
      el._pos = [50, 50]; // mindig a 3D-ből vetítve (_onEngineFrame); az első képkockáig rejtve
      // a hely a translate (markers.js applyMarkerTranslate), a left / top a .ov bal felső sarka
      el.style.left = "0"; el.style.top = "0"; el._bx = el._by = 0;
      el.style.visibility = "hidden"; el._vis = "hidden";
    };
    return { pin, center };
  }

  // A szobajelölők: ikon, hőfok-címke, lámpagyűrű (hosszan nyomva le), koppintásra a szobaablak.
  _buildRoomMarkers(ov, pin, center) {
    this._marks = {};
    this._mkLayers = false; // az új jelölők még a közös rétegben vannak (markers.js _markerLayers)
    for (const r of this._rooms) {
      const m = document.createElement("div");
      m.className = "mk";
      m.innerHTML = `<svg class="r4" viewBox="0 0 54 54"></svg><ha-icon icon="${r.icon}"></ha-icon>` +
        // notmp – a jelölő nem kap hőfok / pára címkét (az udvaré: a kinti pára az időjárás-kártyán és az előrejelzés-ablakban van);
        // a Mosókonyháé a futó gépek (laundry-label.js), rejtve, amíg egyik sem megy
        ((r.climate || r.temp || r.hum) && !r.notmp ? `<span class="tmp${r.tmpEnd ? " end" : ""}"></span>` : r.laundry ? `<span class="tmp" data-side hidden></span>` : "");
      if (r.laundry) m.classList.add("laundry");
      if (r.lights?.length) {
        m.insertAdjacentHTML("beforeend", `<svg class="hr" viewBox="0 0 44 44"><circle cx="22" cy="22" r="20.5"></circle></svg>`);
        m.addEventListener("pointerdown", (ev) => this._lights.longPress(ev, m, r));
        m.addEventListener("contextmenu", (ev) => ev.preventDefault());
      }
      m.addEventListener("click", (ev) => {
        ev.stopPropagation();
        // a hosszú nyomás (lámpák le) felengedésekor jövő kattintás nem nyit ablakot – időkorlát nélkül (különben 1,8 mp-nél
        // tovább nyomva az ablak is kinyílna); a jelzőt a következő lenyomás törli (lights.js)
        if (m._swallowClick) { m._swallowClick = false; return; }
        this._openPopupId = this._openPopupId === r.id ? null : r.id;
        this._update();
      });
      pin(m, r);
      // a szintnézet kültéri jelölője (Kint: nincs szobapoligonja, a padló síkján a ház mellett van) – forgatva a ház mögé kerülhet,
      // ilyenkor a fal takarja (markers.js: _updateOcclusion)
      m._outdoor = this._floor !== "kulso" && !center(r);
      ov.appendChild(m);
      this._marks[r.id] = m;
    }
  }

  // A kamerapöttyök: koppintásra a kamera ablaka (a jelvényre a napló), hosszan nyomva pillanatkép.
  _buildCameraDots(ov, pin) {
    this._cameraDots = {};
    for (const c of CAMS[this._floor] || []) {
      const d = document.createElement("div");
      d.className = `cdot${c.x > 80 ? " lft" : ""}`;
      d.title = c.name;
      d.innerHTML = `<ha-icon icon="mdi:cctv"></ha-icon><span class="lbl"><ha-icon icon="mdi:account"></ha-icon>Személy · most</span>` +
        `<span class="nb" hidden title="Éjszakai napló"></span>`;
      // a hosszú nyomás (pillanatkép) felengedésekor jövő kattintás sem a naplót, sem a kamera ablakát nem nyitja – időkorlát
      // nélkül (különben 1,15 mp-nél tovább nyomva az ablak is kinyílna); a jelzőt a következő lenyomás törli (camera-alerts.js: bindPeek)
      const swallow = () => { if (!d._swallowClick) return false; d._swallowClick = false; return true; };
      this._camAlerts.bindPeek(d, c);
      d.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (swallow()) return;
        // a napló-jelvény (.nb) kattintása is itt, a jelvénynek nincs saját kezelője. Érintésnél a
        // Chrome a koppintást a saját kattintás-kezelővel bíró leszármazottra igazítja: a pötty közepére koppintva is a jelvényre ment, és a napló nyílt
        // meg (egérrel nem). Kezelő nélkül a jelvény nem ilyen célpont; ami rá esik (a kör jobb felső része, ill. a jelvény maga), az továbbra is a napló
        if (ev.target.closest?.(".nb")) { this._openPopupId = `log:${c.id}`; this._update(); return; }
        const k = `cam:${c.id}`;
        this._openPopupId = this._openPopupId === k ? null : k;
        this._update();
      });
      // a földszinti nézetben az első és a hátsó kamera pöttye nem a kamerán volt (a 2D-s képpontból
      // a padló síkjára vetítve forgatáskor elcsúszott): a kamera helye a homlokzaton (a Kívül nézet at-ja), irányszűrés nélkül
      const k3 = this._floor === "foldszint" && !c.at ? (CAMS.kulso || []).find((k) => k.id === c.id) : null;
      pin(d, k3?.at ? { ...c, at: k3.at } : c);
      ov.appendChild(d);
      this._cameraDots[c.id] = d;
    }
  }

  // Koppintás a jelölők közti üres részre: TV, szobakamera képe, szoba (padló-raycast), különben az ablak bezárása.
  _bindOverlayTap(ov) {
    ov.addEventListener("click", (ev) => {
      if (ev.target !== ov) return;
      const tv = this._tv.atPointer(ev);
      if (tv) { const k = `tv:${tv.tv}`; this._openPopupId = this._openPopupId === k ? null : k; this._update(); return; }
      // a szobakamera képe a falak tetejének magasságában látszik, a padló-raycast (_roomAtPointer) ferde nézetben ~90 px-re
      // mellé esett (a kép felső része a Hálószoba ablakát nyitotta, a bal széle semmit): előbb a megjelenített kép körvonala dönt (room-cameras.js)
      const rcHit = this._roomCams.atPointer(ev);
      if (rcHit) { this._roomCams.fullscreen(rcHit); return; }
      const rid = this._roomAtPointer(ev);
      const rce = rid && this._roomCams.layer(rid);
      if (rce?._shown && rce.classList.contains("on")) { this._roomCams.fullscreen(rce); return; }
      if (rid && rid !== this._openPopupId) this._openPopupId = rid;
      else if (this._openPopupId) this._openPopupId = null;
      else return;
      this._update();
    });
  }

  // ---- forgatás: egy ujj / egér = forgatás és döntés, két ujj / görgő = közelítés; a szintek együtt fordulnak ----
  _bindOrbit(ov) {
    const pts = new Map();
    let start = null, last = null, dragged = false, pinch = 0;
    const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const release = () => { pts.clear(); if (dragged) { dragged = false; this._engine.dragEnd(this._orbitGroup); } };
    const begin = () => {
      dragged = true;
      for (const m of Object.values(this._marks || {})) { clearTimeout(m._holdTimer); m.classList.remove("hold"); } // a jelölőn kezdett húzás ne kapcsoljon le lámpát
      this._engine.dragStart(this._orbitGroup);
      if (this._openPopupId) { this._openPopupId = null; this._update(); } // a nyitott ablak a jelölőhöz tartozik: forgatáskor bezárul
    };
    ov.addEventListener("pointerdown", (e) => {
      if (e.button > 0) return;
      if (e.isPrimary && pts.size) release(); // az első ujj érkezik: ami még nyilvántartásban van, annak az elengedése elmaradt (a rétegen kívül történt)
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) { start = [e.clientX, e.clientY]; last = [e.clientX, e.clientY, performance.now()]; dragged = false; }
      else if (pts.size === 2) { pinch = dist(); if (!dragged) begin(); }
    });
    ov.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return;
      if (e.pointerType === "mouse" && !e.buttons) { release(); return; } // a gombot a rétegen kívül engedték fel: a ház ne kövesse tovább az egeret
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1 && start) {
        if (!dragged && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 8) { begin(); try { ov.setPointerCapture(e.pointerId); } catch (x) { /* nem baj */ } }
        if (dragged) {
          const now = performance.now(), k = (1.6 * Math.PI) / Math.max(320, ov.clientWidth);
          this._engine.orbitBy(this._orbitGroup, -(e.clientX - last[0]) * k, -(e.clientY - last[1]) * k * 0.7, Math.max(1, now - last[2]));
          last = [e.clientX, e.clientY, now];
        }
      } else if (pts.size === 2) { const d = dist(); if (pinch) this._engine.zoomBy(this._orbitGroup, d / pinch); pinch = d; }
    });
    const up = (e) => {
      if (!pts.delete(e.pointerId)) return;
      if (pts.size === 1) { const [p] = [...pts.values()]; start = [...p]; last = [p[0], p[1], performance.now()]; pinch = 0; }
      if (!pts.size && dragged) { this._dragAt = Date.now(); this._engine.dragEnd(this._orbitGroup); }
    };
    ov.addEventListener("pointerup", up);
    ov.addEventListener("pointercancel", up);
    ov.addEventListener("click", (e) => { if (Date.now() - (this._dragAt || 0) < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
    ov.addEventListener("wheel", (e) => { e.preventDefault(); this._engine.zoomBy(this._orbitGroup, Math.exp(-e.deltaY * 0.0012)); }, { passive: false });
  }

  // ---- a motor hívja: a modell betöltésének haladása (0 … 1) a betöltésjelző gyűrűjén, az első képkocka, a hiba ----
  _on3dProgress(p) {
    const ld = this._loadingIndicator;
    if (!ld) return;
    const q = Math.max(0.03, Math.min(1, p));
    ld.querySelector(".pr").style.strokeDashoffset = `${(100 - q * 100).toFixed(1)}`;
    ld.querySelector(".pc").textContent = `${Math.round(q * 100)}%`;
  }

  // Az első 3D-s képkocka kész: a betöltésjelző elhalványul, a ház beúszik.
  _loadingDone() {
    const ld = this._loadingIndicator;
    if (!ld) return;
    if (!this.hidden) flightRecorderMark("3D kész", `${this._floor}, ${Math.round(performance.now() / 1000)} mp`); // fekete doboz (az első kép)
    this._loadingIndicator = null;
    this._on3dProgress(1);
    this.shadowRoot.querySelector("canvas.v3d.fade")?.classList.add("on");
    setTimeout(() => { ld.classList.add("out"); setTimeout(() => ld.remove(), 700); }, 250);
  }

  // a modell nem töltődött be: felirat a ház helyén
  // retry – a motor később újrapróbálja (a felirat ezt jelzi)
  _on3dFail(e, retry) {
    this._loadingIndicator?.remove(); this._loadingIndicator = null;
    this.shadowRoot?.querySelector("canvas.v3d.fade")?.classList.add("on");
    const pic = this.shadowRoot?.querySelector(".pic");
    if (!pic || pic.querySelector(".v3msg")) return;
    const m = document.createElement("div");
    m.className = "v3msg";
    m.textContent = retry ? "A 3D-s modell nem töltődött be – újrapróbálás…" : "A 3D-s modell nem töltődött be.";
    pic.appendChild(m);
  }
}
