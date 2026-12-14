// Hőfodor: a fűtő radiátor fölött felszálló meleg levegő a radiátor elé tett telt narancs lap helyett („nagyon csúnya”; a próbák közül a
// felszálló hőfodrot választotta, „nem kell túl feltűnőnek se lenni”). A rajz a nyitott ablak meleg huzatának szélvonalai
// (wind-lines.js,.drf.warm): a radiátor felső élétől felfelé szállnak és remegnek. A réteg CSS-animáció, mint a klíma légárama: a 3D-s jelenet
// nem rajzolódik újra miatta; a helyét a motor képkockái (_onEngineFrame) adják, forgatáskor követi a házat, a fal takarja. Tartós állapot,
// ezért HEAT_LIVE_MS után halkabb és lassabb (calm), amíg a radiátor fűt. Önálló rész: a saját állapotát (a radiátorok rétegei) csak ő írja; a
// házzal a host felületen beszél (house-view.js _heat). Nyilvános: list, build, update, place3d, updateOcclusion.
import * as THREE from "three";
import { pointInPolygon, FLOOR_NAME } from "./room-geometry.js";
import { CUT_HEIGHT } from "../engine/engine.js";
import { windLinesHtml } from "./wind-lines.js";
import HOUSE_ROOMS from "./rooms.json";
import { diningRadiatorLayer } from "../common/data.js";
import { E } from "../common/model/entities.js";

// HEAT_LIVE_MS: a fűtés indulása után ennyi ideig teljes erejű, utána halk (a tartós jelzés „egy idő után halkabban”); a fodrok útja a falak
// tetejénél (a nézet vágásánál) ér véget a ház fala fölé ne menjenek; HEAD_K: a képen a pálya ennyiszerese, mert a fonal feje túlér a pálya
// végén; IN_FRONT_M: a fodrok síkja a radiátor lapja előtt, a szoba felé (m)
const HEAT_LIVE_MS = 180000, HEAD_K = 0.75, IN_FRONT_M = 0.08;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * @typedef {import("./kits.js").BaseKit & { engine: () => any, view: () => any, placeNow: () => void }} RadiatorHeatHost
 */
export class RadiatorHeat {
  /** @param {RadiatorHeatHost} host */
  constructor(host) {
    this._host = host;
    this._list = []; // radiátoronként: { c, el, a3, n3, along, w, geo, occ }
    this._stage = null;
    this._eng = null; // a motor, amelyből a lista épült (új motornál újraépül)
    this._timerAt = 0; // a következő halkítás ideje (ms), ha be van időzítve
  }

  // a radiátorok rétegei (a jelölők elhelyezési kulcsa olvassa – markers.js)
  list() { return this._list; }

  // a színpad építésekor: a rétegek a modell betöltése után készülnek (a radiátorok helye a modellből jön – _ensure)
  build(stage) {
    this._stage = stage;
    this._list = [];
    this._eng = null;
  }

  // a modell radiátorlapjaiból (engine.heatPanels) a nézet szintjének rétegei; a szoba felőli irány a szobapoligonokból. Igaz, ha most épült
  _ensure() {
    const eng = this._host.engine(), floor = this._host.floor();
    if (!eng?.loaded || this._eng === eng || !this._stage) return false;
    this._eng = eng;
    for (const d of this._list) d.el.remove();
    this._list = [];
    const name = FLOOR_NAME[floor], plan = HOUSE_ROOMS[name];
    if (!name || !plan) return false;
    for (const P of eng.heatPanels()) {
      if (P.floor !== name) continue;
      const n = new THREE.Vector3(-P.along[1], 0, P.along[0]), t = P.top.clone().addScaledVector(n, 0.35);
      if (!plan.rooms.some((r) => pointInPolygon(t.x, t.z, r.pts))) n.negate();
      const el = document.createElement("div");
      el.className = "drf warm rht n3";
      el.innerHTML = windLinesHtml("drf");
      this._stage.appendChild(el);
      this._list.push({ c: P.c, el, a3: P.top.clone().addScaledVector(n, IN_FRONT_M), n3: n, along: new THREE.Vector3(P.along[0], 0, P.along[1]), w: P.w });
    }
    this._apply();
    return true;
  }

  // fűt-e a radiátor: az étkezőé a kazán futásakor is (mint a 2D-s rétege: diningRadiatorLayer)
  _heating(c, h) { return c === E.diningRadiatorHeating ? !!diningRadiatorLayer.show(h) : h.states[c]?.state === "on"; }

  // állapot → hőfodor (a _renderState hívja; az olvasások feljegyződnek, így a változásukra újra fut). A radiátor be- / kikapcsolása a 3D-s
  // képet nem változtatja (nincs új képkocka, amely elhelyezné), ezért a réteg maga kér elhelyezést (3D-s rajz nélkül)
  update() {
    const built = this._ensure();
    if (this._apply() || built) this._host.placeNow();
  }

  // a rétegek be / ki és halk állapota; igaz, ha valamelyik be- vagy kikapcsolt
  _apply() {
    const H = this._host, h = H.hass(), list = this._list;
    if (!h || !list.length) return false;
    let changed = false;
    const fx = H.config().effects, now = Date.now();
    let next = Infinity;
    for (const d of list) {
      const on = !!fx && this._heating(d.c, h);
      if (!!d.el.dataset.on !== on) changed = true;
      d.el.classList.toggle("on", on);
      d.el.dataset.on = on ? "1" : "";
      // a fűtés indulása: az érzékelő utolsó váltása (a kazán miatti étkezőnél is ez – a halkítás így legfeljebb korábban jön)
      const since = Date.parse(h.states[d.c]?.last_changed || "") || now, left = HEAT_LIVE_MS - (now - since);
      d.el.classList.toggle("calm", on && left <= 0);
      if (on && left > 0) next = Math.min(next, left);
    }
    // a halkítás időzítése (a nézet leválása törli); a korábbi, későbbre szóló időzítő maradhat – akkor csak egy fölösleges frissítés jön
    if (next < Infinity && !(this._timerAt && this._timerAt <= now + next)) { this._timerAt = now + next; H.later(() => { this._timerAt = 0; this.update(); }, next + 50); }
    return changed;
  }

  // a motor képkockái után (_onEngineFrame): a látszó rétegek helye és iránya – a fonalak a képen a „fel” irányba szállnak
  place3d(W, H) {
    this._ensure();
    const eng = this._host.engine(), v = this._host.view(), cut = CUT_HEIGHT[this._host.floor()];
    for (const d of this._list) {
      if (!d.el.dataset.on) continue;
      const rise = Math.max(0.3, (cut ?? d.a3.y + 2) - d.a3.y); // a radiátor tetejétől a fal tetejéig (m)
      const p0 = eng.project(v, d.a3), p1 = eng.project(v, d.a3.clone().addScaledVector(UP, rise)), ps = eng.project(v, d.a3.clone().addScaledVector(d.along, d.w / 2));
      if (!p0 || !p1) { d.el.classList.add("occ3"); d.geo = false; continue; }
      d.geo = true;
      const ax = (p0[0] / 100) * W, ay = (p0[1] / 100) * H, dx = ((p1[0] - p0[0]) / 100) * W, dy = ((p1[1] - p0[1]) / 100) * H;
      const half = ps ? Math.hypot(((ps[0] - p0[0]) / 100) * W, ((ps[1] - p0[1]) / 100) * H) : 20; // a radiátor fél szélessége a képen
      // a fodor a képen sem nyúlhat a fal teteje fölé: a pálya a vetített út HEAD_K-szorosa (a fej túlér rajta); a sáv a radiátor szélessége
      const L = Math.max(16, HEAD_K * Math.hypot(dx, dy)), ang = Math.atan2(dy, dx), AH = Math.round(Math.min(90, Math.max(24, half * 2))), c = AH / 2;
      Object.assign(d.el.style, { left: `${(ax / W) * 100}%`, top: `${(ay / H) * 100}%`, width: `${L}px`, height: `${AH}px`, marginTop: `${-c}px`, transform: `rotate(${ang}rad)` });
      d.el.style.setProperty("--L", `${L}px`);
      d.el.style.setProperty("--h", `${c.toFixed(1)}px`);
      d.el.style.setProperty("--upx", (-Math.sin(ang)).toFixed(3)); d.el.style.setProperty("--upy", (-Math.cos(ang)).toFixed(3));
      d.el.classList.remove("n3");
      d.el.classList.toggle("occ3", !!d.occ);
    }
  }

  // takarás a 3D-ből (a jelölők takarás-frissítése hívja – markers.js _updateOcclusion): rejtett, ha a radiátor teteje vagy a fölötte lévő levegő
  // bármelyik pontja takarva van kívülről nézve a ház falára ne rajzolódjon (a fal felső része a nézet vágása fölött van, ott a takarás nem fogja
  // meg, ezért egy takart pont is elég)
  updateOcclusion() {
    const eng = this._host.engine(), v = this._host.view();
    for (const d of this._list) if (d.el.dataset.on) {
      d.occ = [0, 0.15, 0.6].some((t) => eng.occluded(v, d.a3.clone().addScaledVector(UP, t)));
      d.el.classList.toggle("occ3", !d.geo || d.occ);
    }
  }
}
