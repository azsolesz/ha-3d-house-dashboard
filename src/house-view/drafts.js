// Huzat (house-3d-view): nyitott ablaknál / ajtónál a beáramló levegő a 3D-s nyílásból vetítve. A szín és a mozgás a kinti és a szobai hőmérséklet különbségéből
// jön: hideg (kint ≥ 2°-kal hidegebb) – jégkék párafoszlányok, a padlón szétterülnek; meleg (kint ≥ 2°-kal melegebb) – borostyán, remegő hőhullám, keskenyebb,
// gyorsabban elillan; különben halvány légmozgás. Az erősség a különbséggel nő. Kiegészítő: esik / havazik (a csapadék-animáció feltétele szerint) → csepp- /
// pehelycsíkok esnek be. Minden nyílásnál (a bejárati ajtóknál is) megy, amíg nyitva van; a nyitástól halk és lassú (calm), mindig egyforma erős. A réteg
// CSS-animáció (a 3D-s jelenet nem rajzolódik újra miatta); a helyét a motor képkockái (_onEngineFrame) adják, mint a klíma légáramáét. Önálló rész: a saját
// állapotát (a nyílások rétegei) csak ő írja; a házzal a host felületen beszél (house-view.js _draft). Nyilvános: list, build, update, place3d, updateOcclusion.
import * as THREE from "three";
import { roomPolygon, FLOOR_NAME } from "./room-geometry.js";
import { windLinesHtml } from "./wind-lines.js";
import HOUSE_ROOMS from "./rooms.json";
import { E } from "../common/model/entities.js";

// DT_MIN: ennyi fok különbségtől hideg / meleg a huzat; DRAFT_K: az erősség (állandó – a különbség csak a színt adja)
const DT_MIN = 2, DRAFT_K = 0.5;

/**
 * @typedef {import("./kits.js").BaseKit & { rooms: () => any[], roomTemperature: (r: any) => number|null, precipState: () => any,
 *   engine: () => any, view: () => any, occlusionStale: () => void }} DraftsHost
 */
export class Drafts {
  /** @param {DraftsHost} host */
  constructor(host) {
    this._host = host;
    this._list = []; // nyílásonként: { e, k, room, el, kind, a3, n3, w, floorY, geo, occ, scr, sp, fit }
    this._wh = null; // a legutóbbi elhelyezés képmérete (a takarás-frissítés újra elhelyez vele)
  }

  // a nyílások (a jelölők elhelyezési kulcsa olvassa – markers.js)
  list() { return this._list; }

  // a színpad építésekor: nyílásonként (nyitásérzékelőnként) egy réteg
  build(stage) {
    this._list = [];
    if (this._host.floor() === "kulso") return;
    for (const r of this._host.rooms() || []) for (const a of r.alarms || []) {
      if (a.k !== "window" && a.k !== "door") continue;
      const el = document.createElement("div");
      el.className = "drf calm n3";
      el.innerHTML = windLinesHtml("drf") + "<i></i><i></i><i></i><i></i><i></i><i></i>"; // szélvonalak (wind-lines.js) + a nyíláson beeső eső / hó
      stage.appendChild(el);
      this._list.push({ e: a.e, k: a.k, room: r, el });
    }
  }

  // állapot → huzat (a _renderState hívja; az olvasások feljegyződnek, így a változásukra újra fut)
  update() {
    const H = this._host, h = H.hass(), list = this._list;
    if (!h || !list.length) return;
    const fx = H.config().effects, out = this._outdoorTemp(), precip = H.precipState()?.[0];
    for (const d of list) {
      const open = h.states[d.e]?.state === "on", gone = !open || !fx;
      d.el.classList.toggle("on", !gone);
      d.el.dataset.on = gone ? "" : "1";
      if (gone) continue;
      // hőmérséklet-különbség → fajta és erősség
      const tin = H.roomTemperature(d.room) ?? this._floorAvgTemp(), dt = out != null && tin != null ? out - tin : 0;
      const kind = dt <= -DT_MIN ? "cold" : dt >= DT_MIN ? "warm" : "mild";
      // a tablet terhelése miatt a huzat a nyitástól halk és lassú (calm), mindig ugyanolyan erős; nem kap plusz effektet, ha kint nagyon hideg
      // van. A különbség csak a színt adja (hideg – kék, meleg – borostyán, különben semleges). A hideg vonalai a képernyő-síkú rétegen mennek
      // (scr, _screenPlace)
      d.kind = kind;
      d.el.classList.toggle("cold", kind === "cold"); d.el.classList.toggle("warm", kind === "warm"); d.el.classList.toggle("mild", kind === "mild");
      // csapadék a nyíláson át (a hulló csapadék-animáció feltételével: a jelenlegi óra valószínűsége)
      d.el.classList.toggle("rain", precip === "rain" || precip === "pour" || precip === "sleet");
      d.el.classList.toggle("snow", precip === "snow");
    }
  }

  // a szint szobáinak átlagos hőmérséklete (hőmérő nélküli szobához, pl. előszoba)
  _floorAvgTemp() {
    const t = (this._host.rooms() || []).filter((r) => r.id !== "kint").map((r) => this._host.roomTemperature(r)).filter((x) => x != null);
    return t.length ? t.reduce((a, b) => a + b, 0) / t.length : null;
  }

  // a kinti hőmérséklet: a beállítás (outdoor_temp, alap: sensor.outdoor_temp), tartalékként a Kint jelölő hőmérője
  _outdoorTemp() {
    const h = this._host.hass(), v = parseFloat(h.states[this._host.config().outdoor_temp || E.outdoorTemp]?.state);
    if (Number.isFinite(v)) return v;
    const u = parseFloat(h.states[E.yardTemp]?.state);
    return Number.isFinite(u) ? u : null;
  }

  // a nyílás 3D-s helye (a szárny / ajtólap csukott helyzete) és a befelé mutató irány: a lap vastagság-tengelye (a saját, helyi befoglaló
  // dobozának legvékonyabb vízszintes tengelye) a világban – a ház a világ tengelyeihez képest el van forgatva, ezért a világbeli doboz nem jó –,
  // előjele a szoba felé (a szobapoligon középpontja)
  _openingAnchor(d) {
    const eng = this._host.engine(), ws = (eng?.openings || []).filter((w) => w.sensor === d.e);
    if (!ws.length) return null;
    const B = new THREE.Box3(), tmp = new THREE.Box3(), q = new THREE.Quaternion(), wq = new THREE.Quaternion();
    let n = null, width = 0;
    for (const w of ws) {
      q.copy(w.o.quaternion); w.o.quaternion.copy(w.q0); w.o.updateWorldMatrix(true, false);
      const g = w.o.geometry; if (!g.boundingBox) g.computeBoundingBox();
      B.union(tmp.copy(g.boundingBox).applyMatrix4(w.o.matrixWorld));
      if (!n) {
        const sz = g.boundingBox.getSize(new THREE.Vector3()), sc = w.o.getWorldScale(new THREE.Vector3());
        const dims = /** @type {[string, number][]} */ ([["x", sz.x * Math.abs(sc.x)], ["y", sz.y * Math.abs(sc.y)], ["z", sz.z * Math.abs(sc.z)]]);
        w.o.getWorldQuaternion(wq);
        // a vízszintes tengelyek közül (a világban vízszintesre forduló helyi tengelyek) a legvékonyabb a fal normálisa, a másik a lap szélessége
        const hor = dims.map(([k, len]) => ({ k, len, v: new THREE.Vector3(k === "x" ? 1 : 0, k === "y" ? 1 : 0, k === "z" ? 1 : 0).applyQuaternion(wq) }))
          .filter((x) => Math.abs(x.v.y) < 0.7).sort((p, r) => p.len - r.len);
        if (hor.length) { n = hor[0].v.setY(0).normalize(); width = hor[hor.length - 1].len; }
      }
      w.o.quaternion.copy(q); w.o.updateWorldMatrix(true, false);
    }
    const c = B.getCenter(new THREE.Vector3());
    if (!n) { const sz = B.getSize(new THREE.Vector3()); n = sz.x >= sz.z ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0); width = Math.max(sz.x, sz.z); }
    const plan = HOUSE_ROOMS[FLOOR_NAME[this._host.floor()]], poly = plan && roomPolygon(plan, d.room.name)?.pts;
    if (poly?.length) {
      let sx = 0, sz2 = 0; for (const [x, z] of poly) { sx += x; sz2 += z; }
      if ((sx / poly.length - c.x) * n.x + (sz2 / poly.length - c.z) * n.z < 0) n.negate();
    }
    const y = Math.min(c.y, (plan?.elev ?? c.y) + 1.3);
    return { floorY: plan?.elev ?? c.y - 1.2, a3: new THREE.Vector3(c.x, y, c.z).addScaledVector(n, 0.24), n3: n, w: Math.max(0.6, ws.length > 2 ? width * 2 : width) };
  }

  // a motor képkockái után (_onEngineFrame): a látszó huzat-rétegek helye, iránya és a fonalak íve
  place3d(W, H) {
    const eng = this._host.engine(), v = this._host.view();
    this._wh = [W, H];
    for (const d of this._list) {
      if (!d.el.dataset.on) continue;
      if (!d.a3) { const A = this._openingAnchor(d); if (!A) continue; Object.assign(d, A); }
      // képernyő-síkú hidegnél (scr) a réteg a _screenPlace által talált helyen van – ahol a sáv minden pontja a ház belsejében látszik (ne
      // kerüljön a külső homlokzati falra, a tetőre sem); amíg nincs ilyen hely, a réteg rejtve marad
      const sp = d.scr ? d.sp : null, A = sp ? sp.a : d.a3;
      const Lm = sp ? sp.len : 1.55 + 1.05 * DRAFT_K, p0 = eng.project(v, A), p1 = eng.project(v, A.clone().addScaledVector(d.n3, Lm));
      const side = new THREE.Vector3(-d.n3.z, 0, d.n3.x), ps = eng.project(v, A.clone().addScaledVector(side, sp ? sp.hb : Math.max(0.5, d.w / 2)));
      if (!p0 || !p1) { d.el.classList.add("occ3"); d.geo = false; continue; }
      d.geo = true;
      const ax = (p0[0] / 100) * W, ay = (p0[1] / 100) * H, dx = ((p1[0] - p0[0]) / 100) * W, dy = ((p1[1] - p0[1]) / 100) * H;
      const half = ps ? Math.hypot(((ps[0] - p0[0]) / 100) * W, ((ps[1] - p0[1]) / 100) * H) : 20; // a nyílás fél szélessége a képen
      const L = Math.max(sp ? 30 : 46, Math.hypot(dx, dy)), ang = Math.atan2(dy, dx);
      const cold = d.kind === "cold", warm = d.kind === "warm";
      // a sáv magassága: a nyílás szélessége, a hideg levegő a padlón szélesebbre terül, a meleg keskenyebb
      const AH = sp ? Math.round(Math.max(16, half * 2)) : Math.round(Math.min(150, Math.max(40, half * 2 * (cold ? 2.3 : warm ? 1.35 : 1.6)))), c = AH / 2, f = (x) => x.toFixed(1);
      Object.assign(d.el.style, { left: `${(ax / W) * 100}%`, top: `${(ay / H) * 100}%`, width: `${L}px`, height: `${AH}px`, marginTop: `${-c}px`, transform: `rotate(${ang}rad)` });
      d.el.style.setProperty("--L", `${L}px`);
      d.el.style.setProperty("--h", `${f(c)}px`);
      // merre van „fel” a képen az elem saját (elforgatott) tengelyein – a meleg erre száll, a hideg ellenkezőleg süllyed
      d.el.style.setProperty("--upx", (-Math.sin(ang)).toFixed(3)); d.el.style.setProperty("--upy", (-Math.cos(ang)).toFixed(3));
      // a hideg huzat a képernyő-síkú rétegen (scr), a szoba belsejében látszó helyen (_screenPlace); padlón kúszó páraleplet nem rajzolunk
      const scr = cold;
      d.el.classList.toggle("scr", scr);
      if (scr !== !!d.scr) { d.scr = scr; d.sp = null; this._host.occlusionStale(); } // a helyét a takarás-frissítés keresi meg (updateOcclusion)
      d.el.classList.toggle("nosp", scr && !d.sp);
      d.el.classList.remove("n3");
      d.el.classList.toggle("occ3", !!d.occ);
    }
  }

  // a képernyő-síkú hideg huzat (scr) helye – a szoba belsejében az a sáv (a nyílás irányában len méter hosszú, oldalra ±hb méter széles, a
  // padló fölött y magasan), amelynek minden mintapontja látszik a kamerából (motor: occluded). Így a rajz nem kerül a kamera felőli
  // (homlokzati) falra és a tetőre sem. A nyíláshoz legközelebbi ilyen sávot adja, a takarás-frissítés hívja (updateOcclusion); null, ha ebből
  // a nézetből nincs ilyen (akkor a vonalak nem látszanak, csak a jelölő)
  _screenPlace(d) {
    const eng = this._host.engine(), v = this._host.view(), F = (d.fit ||= this._fit(d)), n = d.n3, o = d.a3;
    const fy = d.floorY ?? o.y - 1.2, hb = 0.3, len = Math.min(1.7, F.deep - 0.2), side = new THREE.Vector3(-n.z, 0, n.x), p = new THREE.Vector3();
    if (!(len > 0.5) || F.hi - F.lo < 2 * hb + 0.2) return null;
    const ts = []; for (let t = F.lo + hb + 0.1; t <= F.hi - hb - 0.1 + 1e-6; t += 0.3) ts.push(t);
    ts.sort((a, b) => Math.abs(a) - Math.abs(b));
    for (const h of [1.3, 2.0]) for (const t of ts.slice(0, 8)) {
      let ok = true;
      for (const u of [0.15, len / 2, len]) { for (const w of [t - hb, t, t + hb]) { p.set(o.x + n.x * u + side.x * w, fy + h, o.z + n.z * u + side.z * w); if (eng.occluded(v, p)) { ok = false; break; } } if (!ok) break; }
      if (ok) return { a: new THREE.Vector3(o.x + side.x * t, fy + h, o.z + side.z * t), hb, len, key: `${h}|${t.toFixed(2)}` };
    }
    return null;
  }

  // a szoba alaprajzának kiterjedése a nyílástól: befelé (deep) és a nyílás mentén (lo … hi), méterben – a képernyő-síkú hideg huzat ebben a
  // sávban keres helyet (a padló-pára rétege nem fut, ezért nem az számolja – különben a hideg huzat soha nem jelenne meg, csak a jelvény)
  _fit(d) {
    const n = d.n3, o = d.a3, sx = -n.z, sz = n.x;
    const plan = HOUSE_ROOMS[FLOOR_NAME[this._host.floor()]], poly = plan && roomPolygon(plan, d.room.name)?.pts;
    let deep = 4, lo = -3, hi = 3;
    if (poly?.length) {
      deep = -Infinity; lo = Infinity; hi = -Infinity;
      for (const [x, z] of poly) { const dx = x - o.x, dz = z - o.z, a = dx * n.x + dz * n.z, b = dx * sx + dz * sz; deep = Math.max(deep, a); lo = Math.min(lo, b); hi = Math.max(hi, b); }
    }
    return { deep: Math.max(0.8, deep - 0.15), lo: lo + 0.1, hi: hi - 0.1 };
  }

  // takarás a 3D-ből (a jelölők takarás-frissítése hívja – markers.js _updateOcclusion): a nyílás előtt, a szoba felőli oldalon nézve
  updateOcclusion() {
    const eng = this._host.engine(), v = this._host.view();
    for (const d of this._list) if (d.a3 && d.el.dataset.on) {
      // rejtett, ha a szoba felőli mintapontok mind takarva vannak (a nyílás magasságában és a padló közelében; egy pult, bútor egyedül ne rejtse el)
      const fy = d.floorY ?? d.a3.y - 1.2;
      d.occ = [0.35, 1.0, 1.7].every((t) => { const p = d.a3.clone().addScaledVector(d.n3, t); return eng.occluded(v, p) && eng.occluded(v, p.setY(fy + 0.15)); });
      d.el.classList.toggle("occ3", !d.geo || d.occ);
      // a képernyő-síkú hideg huzat helye ebből a nézetből (_screenPlace); ha változott, a réteg azonnal a helyére kerül. A helykeresés
      // (legfeljebb 144 takarás-vizsgálat huzatonként) csak álló nézetben fut: forgatás közben a réteg a meglévő horgonyát követi, a
      // megálláskor a végső nézetből újra keres (a mozgás végén mindig jön egy takarás-frissítés)
      if (d.scr && !eng.moving) { const sp = this._screenPlace(d); if (sp?.key !== d.sp?.key || !sp !== !d.sp) { d.sp = sp; if (this._wh) this.place3d(...this._wh); } else if (sp) d.sp = sp; }
    }
  }
}
