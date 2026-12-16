// A jelölők és a vetített rétegek helye (house-3d-view): képkockánként a 3D-ből vetítve (_onEngineFrame), a takarás, a túl közeli jelölők
// széthúzása, az elrendezés méretváltozáskor és a koppintás helyéből a szoba (a ház-JSON szobapoligonjai).
import { FLOOR_NAME, pointInPolygon, TAP_ONLY_ROOMS, ROOM_ALIAS } from "./room-geometry.js";
import HOUSE_ROOMS from "./rooms.json";
import { markerXY, applyMarkerTranslate } from "./marker-position.js";
import * as THREE from "three";
export { markerXY, applyMarkerTranslate }; // az import-útvonal innen is működjön

// a redőny-ikon helye a Kívül nézetben: az ablaknyílás közepe alatt WINDOW_MARKER_GAP méterrel, a falsík előtt (a homlokzat normálja
// irányában) WALL_OFFSET méterrel – minden ablaknál ugyanannyival, hogy egy homlokzaton egy magasságba essenek; null, ha a modellben
// nincs ilyen redőny
const WINDOW_MARKER_GAP = 0.35, WALL_OFFSET = 0.1;
function windowMarkerPoint(scene, cover, n) {
  const o = scene.coverOpening(cover);
  if (!o) return null;
  const [x, y, z] = o.top, [nx, nz] = n || [0, 0];
  return new THREE.Vector3(x + nx * WALL_OFFSET, y - o.h - WINDOW_MARKER_GAP, z + nz * WALL_OFFSET);
}

export class MarkersMixin {
  // a motor minden új képkocka után hívja: jelölők és kamerapöttyök (és a látszó vetített rétegek) a 3D-ből vetítve
  _onEngineFrame() {
    const S = this._scene;
    // a szobakamera és a porszívó közvetlenül is hívja (a megjelenésükkor) – a modell betöltése előtt nincs mit vetíteni (a
    // nézet kamerája még nincs a helyén), és a betöltésjelző sem tűnhet el (a ház helye a betöltésig üres maradna)
    if (!S.camera || !S.loaded) return;
    if (this._loadingIndicator) this._loadingDone();
    // a modellből számolt keret: a keret újraméretez
    // motoronként egyszer – különben a régi (felszabadított) motorból igaz maradna, és az új modell után nem jönne
    // újra-elrendezés (a keret a tartalék fitBox-szal számolt: felnagyított ház, eltűnő naptár)
    // a keret erre azonnal átméretezi a képet – a jelölők az új méretből helyeződjenek (lent újramérve, motoronként egyszer), különben a régi,
    // nagyobb kép szerinti helyük kerülne ki, és a keret szélre igazítása ehhez mérne (mobilon a jelölők betöltés után oldalra csúsztak)
    if (this._targetBoxEngine !== S.instance && S.targetBox()) { this._targetBoxEngine = S.instance; this._emit("house-target-box"); this._picW = 0; }
    // a kulcsban a látszó rétegek is (porszívó, klíma, TV, gyerekszoba-kamera) – ha egy bekapcsol, a következő
    // képkocka elhelyezi; a kikapcsoltak nem számolódnak minden képkockában
    const key = `${S.orbitKey(this._orbitGroup)}|${S.width}x${S.height}|${this._overlaySignature()}`;
    if (key === this._placeKey) {
      if (!S.moving) { this._markerLayers(false); this._markersPlaced(); } // megállt – a jelölők vissza a közös rétegbe
      if (this._occlusionStale && !S.moving) { this._occlusionStale = false; this._updateOcclusion(); } // megállt: a takarás a végső nézetből
      return;
    }
    this._placeKey = key;
    const pic = this.shadowRoot.querySelector(".pic");
    pic?.classList.toggle("rot", true);
    // a kép mérete a _layout()-ból (ResizeObserver) – a képkockában nincs elrendezés-olvasás
    if (!this._picW && pic) { this._picW = pic.clientWidth; this._picH = pic.clientHeight; }
    const W = this._picW, H = this._picH;
    const els = [...Object.values(this._marks || {}), ...Object.values(this._cameraDots || {})];
    this._markerLayers(!!S.moving);
    const cp = S.camera.position;
    // a szobakamera képén maradó jelölő (alvó gyerek) a kép bal felső sarkába kerül (room-cameras.js markerCorner)
    const corners = new Map();
    for (const [id, m] of Object.entries(this._marks || {})) { const c = this._roomCams.markerCorner(id, W, H); if (c) corners.set(m, c); }
    for (const e of els) {
      if (e._belowWindow && !e._anchor3d) e._anchor3d = windowMarkerPoint(S, e._belowWindow, e._facing);
      let a = e._anchor3d, n3 = e._facing;
      if (e._anchors3d?.length) { // a kamera felé leginkább néző rögzítési pont
        const fc = (c) => (c.n ? ((cp.x - c.p.x) * c.n[0] + (cp.z - c.p.z) * c.n[1]) / (Math.hypot(cp.x - c.p.x, cp.z - c.p.z) || 1) : 0);
        const best = e._anchors3d.reduce((b, c) => (fc(c) > fc(b) ? c : b), e._anchors3d[0]);
        a = best.p; n3 = best.n;
      }
      if (a) {
        const p = S.project(a);
        let vis = !!p && p[0] > -1 && p[0] < 101 && p[1] > -1 && p[1] < 101;
        if (vis && n3) { const dx = cp.x - a.x, dz = cp.z - a.z, L = Math.hypot(dx, dz) || 1; vis = (dx * n3[0] + dz * n3[1]) / L >= e._minFacing; }
        if (p) e._pos = p;
        const vv = vis ? "" : "hidden";
        if (e._vis !== vv) { e._vis = vv; e.style.visibility = vv; } // csak változáskor
      }
      const corner = corners.get(e);
      if (corner) e._pos = corner;
      // az alaphely képpontban; a translate-et a _spreadMarkers írja (a széthúzással és a szélre igazítással együtt)
      e._bx = (e._pos[0] / 100) * (W || 0); e._by = (e._pos[1] / 100) * (H || 0);
    }
    this._spreadMarkers(W, H); // a szoba közepén lévő jelölők a kis szobákban egymásra csúszhatnak: mindig széthúzva
    if (!W || !H) return;
    try {
      this._vac.place3d(W);
      this._climate.placeAirflows(W, H);
      this._draft.place3d(W, H); // huzat
      this._heat.place3d(W, H); // hőfodor a radiátorok fölött
      this._tv.place3d(W, H);
      this._roomCams.place3d();
      const now = performance.now();
      if (!S.moving || now - (this._occlusionAt || 0) > 150) { this._occlusionAt = now; this._updateOcclusion(); this._occlusionStale = S.moving; }
      else this._occlusionStale = true;
    } catch (e) { console.warn("haz-3d: rétegek", e); }
    if (!S.moving) this._markersPlaced();
  }

  // méretváltozás után, amikor a jelölők már az új helyükön vannak, a keret újra szélre igazít (house-markers-placed) – a keret a saját
  // elrendezése után mér, ami a szint újraelhelyezése elé eshet: a régi helyhez mért eltolás (_edgeOffsetX) a következő állapotfrissítésig rajtuk maradna.
  // Méretváltozásonként egyszer (forgatás közben nem: ott a megálláskor)
  _markersPlaced() {
    if (!this._clampAfterPlace || !this._picW) return;
    this._clampAfterPlace = false;
    this._emit("house-markers-placed");
  }

  // melyik szobára koppintottak (→ a szobajelölő id-je): a koppintás helye a szint padlójára vetítve, a ház-JSON szobapoligonjai döntenek
  _roomAtPointer(ev) {
    const fl = HOUSE_ROOMS[FLOOR_NAME[this._floor]];
    if (!fl || !this._scene.attached) return null;
    const box = this._overlay.getBoundingClientRect();
    const p = this._scene.rayFloor(((ev.clientX - box.left) / box.width) * 100, ((ev.clientY - box.top) / box.height) * 100, fl.elev + 0.02);
    const hit = p && fl.rooms.find((r) => pointInPolygon(p.x, p.z, r.pts));
    if (!hit) return null;
    const nm = TAP_ONLY_ROOMS[hit.name] || ROOM_ALIAS[hit.name] || hit.name;
    return (this._rooms || []).find((r) => r.name === nm)?.id || null;
  }

  // a látszó vetített rétegek jele (az _onEngineFrame kulcsához)
  _overlaySignature() {
    let s = this._vac.state()?.mode ? "v" : "-";
    for (const a of this._climate.airflows()) s += a.el?.classList.contains("on") ? "a" : "-";
    for (const d of this._draft.list()) s += d.el.dataset.on ? (d.kind || "d")[0] : "-"; // huzat (a fajtája a fonalak ívét is változtatja)
    for (const d of this._heat.list()) s += d.el.dataset.on ? "h" : "-"; // hőfodor
    for (const d of this._tv.screens()) s += d.s?.classList.contains("on") ? "t" : "-";
    for (const el of this._roomCams.layers()) s += el.classList.contains("on") ? "r" : "-";
    return s;
  }

  // takarás (fal, bútor) a 3D-ből: a porszívó (röntgenrajz), a klíma légárama és a TV-képernyő (rejtve)
  _updateOcclusion(vacOnly) {
    const S = this._scene, V = this._vac.state();
    if (!S.width || !S.loaded) return;
    if (V?.g3 && V.u != null) V.box.classList.toggle("occ", S.occluded(this._vac.worldPoint(V.u, V.v, 0.1)));
    if (vacOnly) return;
    this._climate.updateOcclusion(); // klíma légárama (climate.js)
    this._draft.updateOcclusion(); // huzat: a nyílás előtt, a szoba felőli oldalon (drafts.js)
    this._heat.updateOcclusion(); // hőfodor: a radiátor fölött (radiator-heat.js)
    this._tv.updateOcclusion(); // TV-képernyők nyugalomban (tv.js)
    // a szintnézet kültéri jelölője (Kint, stage.js: _outdoor) rejtve (.occ), ha a ház mögé kerül, és a fal takarja – különben forgatva
    // (kb. 55–65°) a konyha fölött lebegne a címkéjével, mintha a konyha hőfoka lenne. A szobák jelölőire nem (a szoba közepét a saját fala ferdén
    // nézve takarhatja, pl. a WC-ét már alapnézetben is). Ha változott, a széthúzás és a címkék újra (a rejtett jelölő nem tol el másikat)
    let occChanged = false;
    for (const m of Object.values(this._marks || {})) {
      if (!m._outdoor || !m._anchor3d) continue;
      const o = S.occluded(m._anchor3d);
      if (o !== m.classList.contains("occ")) { m.classList.toggle("occ", o); occChanged = true; }
    }
    if (occChanged) { const pic = this.shadowRoot.querySelector(".pic"); this._spreadMarkers(pic?.clientWidth, pic?.clientHeight); }
  }

  // a kép mérete változott: a kameraértesítés és a porszívó síkjai igazodnak; a 3D-s rétegeket (jelölők, légáram, TV,
  // szobakamera) a következő képkocka helyezi el újra (_onEngineFrame)
  _layout() {
    this._markerWidth = 0; // a jelölőméret újramérése (_spreadMarkers)
    this._clampAfterPlace = true; // az új helyek után a keret újra szélre igazít (_markersPlaced)
    this._labelBounds = null; // a címkék helyének határa újramérve (_placeMarkerLabels)
    const pic = this.shadowRoot.querySelector(".pic");
    if (pic) {
      this._camAlerts.anchor();
      const W = pic.clientWidth, H = pic.clientHeight;
      // a képkocka-útvonal ebből dolgozik; a jelölők a meglévő vetítéssel azonnal az új mérethez igazodnak, a pontos helyet a következő 3D-képkocka adja
      this._picW = W; this._picH = H;
      for (const e of [...Object.values(this._marks || {}), ...Object.values(this._cameraDots || {})]) {
        if (!e._pos) continue;
        e._bx = (e._pos[0] / 100) * W; e._by = (e._pos[1] / 100) * H;
        applyMarkerTranslate(e);
      }
      this._vac.layout(W);
      if (this._floor === "kulso") this._spreadMarkers(W, H);
    }
    this._placeKey = null;
    if (this._scene.attached) this._scene.requestRender();
  }

  // külső nézetben a kis házon (telefonon, ill. forgatva) a jelölők egymásra csúszhatnak – a túl közel lévőket
  // képpontban széttolja (páronként, a középpontjuk vonalán), a képen belül; az eltolás a CSS translate (a transform a nyomásé)
  _spreadMarkers(W, H) {
    // a fal mögé került (rejtett) kültéri jelölő nem tolja el a többit
    const all = [...Object.values(this._marks || {}), ...Object.values(this._cameraDots || {})];
    // a kuka (trash.js, _nospread) nagyobb a jelölőknél – nem tolja szét őket, és őt sem tolják; a helyét (translate) megkapja
    const els = all.filter((e) => e._pos && !e.classList.contains("occ") && !e._nospread);
    // a helyet (translate) minden jelölő megkapja, akkor is, ha nincs mit széthúzni
    if (!W || !H || !els.length) { for (const e of all) applyMarkerTranslate(e); return; }
    // a jelölő mérete gyorsítótárból (az offsetWidth minden képkockában kényszerített elrendezés lenne); _layout törli
    const D = (this._markerWidth ||= els[0].offsetWidth) * (this.hasAttribute("compact") ? 0.84 : 1) + 8, m = D / 2; // 8 px hézag
    const p = els.map((e) => [(e._pos[0] / 100) * W, (e._pos[1] / 100) * H]), p0 = p.map((q) => [...q]);
    for (let it = 0; it < 24; it++) {
      let moved = false;
      for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
        let dx = p[j][0] - p[i][0], dy = p[j][1] - p[i][1];
        const d = Math.hypot(dx, dy);
        if (d >= D - 0.5) continue;
        if (d < 0.01) { dx = 1; dy = 0; } else { dx /= d; dy /= d; }
        const k = (D - d) / 2 + 0.25;
        p[i][0] -= dx * k; p[i][1] -= dy * k; p[j][0] += dx * k; p[j][1] += dy * k;
        moved = true;
      }
      for (const q of p) { q[0] = Math.min(W - m, Math.max(m, q[0])); q[1] = Math.min(H - m, Math.max(m, q[1])); }
      if (!moved) break;
    }
    // a széthúzás eltolása külön tárolva (e._spreadOffset), a keret szélre igazítása (e._edgeOffsetX) hozzáadódik – különben a kettő
    // ugyanazt a translate-et írná, és a keret frissítése törölné a széthúzást
    els.forEach((e, i) => {
      const dx = p[i][0] - p0[i][0], dy = p[i][1] - p0[i][1];
      e._spreadOffset = Math.abs(dx) + Math.abs(dy) > 0.5 ? [dx, dy] : null;
    });
    for (const e of all) applyMarkerTranslate(e); // alaphely + széthúzás + szélre igazítás, egyetlen translate
    this._placeMarkerLabels(W, H); // a hőfokcímkék a szabad oldalra
    this._camAlerts.placeLabels(W, H); // a kamerapöttyök észlelés-felirata a szabad oldalra (camera-alerts.js)
    this._trash.placeLabel(W, H); // a kuka felirata a korong alá vagy – ha a kép aljába lógna – fölé (trash.js)
  }

  // a keret megváltoztatta egy jelölő szélre igazítását (e._edgeOffsetX; dashboard/floors.js _clampMarks) – a címkék (hőfok, kamerafelirat,
  // kuka) helye újra, a meglévő vetítésből (a széthúzás nem függ a szélre igazítástól, 3D-s rajz nem kell)
  _onMarkerClamp() {
    const W = this._picW, H = this._picH;
    if (!W || !H || !this._placeKey) return; // még nem volt elhelyezés: az első képkocka úgyis elhelyez
    this._placeMarkerLabels(W, H);
    this._camAlerts.placeLabels(W, H);
    this._trash.placeLabel(W, H);
  }

  // forgatás közben minden jelölő és kamerapötty saját kompozitor-rétegen (will-change), így a translate-csúszás nem fest és nem
  // raszterez újra (a tableten mérve: 11,6 → 34 kép/mp); nyugalomban vissza a közös rétegbe – a kép pontosan a mai, és a kicsi ↔ nagy szint cseréje
  // után sem marad régi raszterlépték. A _renderStage új jelölőknél törli az állapotot (_mkLayers)
  _markerLayers(on) {
    if (!!this._mkLayers === on) return;
    this._mkLayers = on;
    for (const e of [...Object.values(this._marks || {}), ...Object.values(this._cameraDots || {})]) e.style.willChange = on ? "transform" : "";
  }

  // a szobajelölők hőfokcímkéje (.tmp) oda kerül, ahol nem lóg másik (látható) jelölőre, kamerapöttyre vagy címkére, és nem lóg ki a
  // nézetből. Eddig mindig a jelölő alatt volt (a Kint jelölőé a jobb széléhez igazítva, tmpEnd), a széthúzás csak a köröket nézte: telefonon a Kint
  // címkéje a Konyha jelölőjét takarta, Kívül nézetben az Udvar címkéje a Nappali ablak jelölőjére csúszott, forgatva több címke olvashatatlan volt.
  // A jelölők nem mozdulnak. A megszokott hely az első, ha szabad (a tableten így minden a régi); ha nem, de a mostani az, az marad (forgatás közben ne
  // ugráljon); különben a sorrendben az első szabad (fölé, a másik igazítással, mellé), ha nincs ilyen, a legkevésbé takaró. A címke mérete csak a szövege
  // változásakor mérődik (képkockánként nincs kényszerített elrendezés); a választott doboz (t._box) a kamerafeliratok akadálya is (camera-alerts.js)
  _placeMarkerLabels(W, H) {
    const k = this.hasAttribute("compact") ? 0.84 : 1, R0 = 18, G = 8, S = 6; // a jelölő belső fél-mérete; a címke távolsága alatta / fölötte, mellette
    const at = (e) => [(e._pos[0] / 100) * W + (e._spreadOffset?.[0] || 0) + (e._edgeOffsetX || 0), (e._pos[1] / 100) * H + (e._spreadOffset?.[1] || 0)];
    const shown = (e) => e._pos && e.style.visibility !== "hidden" && !["under", "rcon", "occ"].some((c) => e.classList.contains(c));
    // a határ: a felugró ablakok rétege (a látható rész) a kép (.pic) koordinátáiban – az elrendezésből (offset*, a szintváltás csúszó animációja
    // nem torzítja), méretváltozáskor újramérve (_layout)
    const B = (this._labelBounds ||= (() => {
      const P = this.shadowRoot.querySelector(".pic"), L = this._popupLayer;
      if (!P || !L?.clientWidth || L.offsetParent !== P.offsetParent) return [0, 0, W, H];
      const x0 = L.offsetLeft - P.offsetLeft, y0 = L.offsetTop - P.offsetTop;
      return [x0, y0, x0 + L.clientWidth, y0 + L.clientHeight];
    })());
    const circles = [];
    for (const e of [...Object.values(this._marks || {}), ...Object.values(this._cameraDots || {})]) if (shown(e)) circles.push([...at(e), 20 * k, e]);
    const placed = [];
    for (const m of Object.values(this._marks || {})) {
      const t = m.querySelector(".tmp");
      if (!t) continue;
      t._def ??= t.classList.contains("end") ? "end" : "";
      if (!shown(m) || t.hidden || !t.textContent) { t._box = null; continue; }
      // a méret a szöveggel és a tömör (telefonos) móddal változik (a Mosókonyha címkéje telefonon név nélküli)
      const szKey = `${k}|${t.textContent}`;
      if (t._szText !== szKey) { t._sz = [t.offsetWidth, t.offsetHeight]; t._szText = szKey; }
      const [w, h] = t._sz, [x, y] = at(m);
      // a jelölt hely doboza a képen: "" alatta középen, "st" / "end" alatta a jelölő bal / jobb széléhez igazítva, "up …" ugyanez fölötte, "sdr" / "sdl" mellette
      const box = (c) => {
        let x0, y0;
        if (c === "sdr" || c === "sdl") { x0 = c === "sdr" ? R0 + S : -R0 - S - w; y0 = -h / 2; }
        else { x0 = c.endsWith("st") ? -R0 : c.endsWith("end") ? R0 - w : -w / 2; y0 = c.startsWith("up") ? -R0 - G - h : R0 + G; }
        return [x + x0 * k, y + y0 * k, x + (x0 + w) * k, y + (y0 + h) * k];
      };
      const cost = ([x0, y0, x1, y1]) => {
        let c = Math.max(0, B[0] - x0) + Math.max(0, x1 - B[2]) + Math.max(0, B[1] - y0) + Math.max(0, y1 - B[3]);
        if (c > 0) c += 10;
        for (const [cx, cy, cr, el] of circles) {
          if (el === m) continue;
          const d = Math.hypot(Math.max(x0 - cx, 0, cx - x1), Math.max(y0 - cy, 0, cy - y1));
          if (d < cr) c += 10 + cr - d;
        }
        for (const [a0, b0, a1, b1] of placed) {
          const ow = Math.min(x1, a1) - Math.max(x0, a0), oh = Math.min(y1, b1) - Math.max(y0, b0);
          if (ow > 0 && oh > 0) c += 10 + Math.min(ow, oh);
        }
        return c;
      };
      // data-side (a Mosókonyha címkéje): alatta nem férve előbb mellé, csak utána fölé – telefonon a ház teteje fölött az infó-oszlop van
      const order = t._def === "end" ? ["end", "up end", "", "up", "sdl", "st", "up st", "sdr"]
        : t.hasAttribute("data-side") ? ["", "sdr", "sdl", "st", "end", "up", "up st", "up end"] : ["", "up", "st", "end", "up st", "up end", "sdr", "sdl"];
      const costs = order.map((c) => cost(/** @type {any} */ (box(c)))), cur = order.indexOf(t._cur ?? t._def);
      const i = costs[0] === 0 ? 0 : cur >= 0 && costs[cur] === 0 ? cur : costs.indexOf(Math.min(...costs));
      const cls = order[i] ? `tmp ${order[i]}` : "tmp";
      if (t.className !== cls) t.className = cls;
      t._cur = order[i];
      placed.push((t._box = box(order[i])));
    }
  }
}
