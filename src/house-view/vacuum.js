// Poros, a robotporszívó a képen (house-3d-view): a robot és a felirata a 3D-ből vetítve, az állapota, a takarított sáv (a motor rajzolja) és a
// „Poros végzett” buborék. Önálló rész: a saját állapotát (_v: a robot elemei, módja, helye, szobája, nyomvonala) csak ő írja; a ház magja
// (jelölők, színpad, 3D-kapcsolat) és a Poros-ablak (vacuum-popup.js) a state()-en át olvassa. A házzal a host felületen beszél (house-view.js
// _vac). Nyilvános: build, state, worldPoint, layout, place3d, update, stats, batteryPercent, hideDone.
import * as THREE from "three";
import { escapeHtml, VAC_TO_HOUSE, VAC_ORIGIN, VAC_DEF, VAC_HEIGHTS, vacHomography, applyHomography, vacMode, VAC_COL, vacRoom, VAC_TXT, vacCal, vacuumFaultText } from "../common/data.js";
import { vacuumBattery } from "../common/ha-compat.js";
import { FLOOR_HEIGHT } from "../engine/engine.js";
import { E } from "../common/model/entities.js";

// A porszívó síkja (u, v: cm a VAC_ORIGIN-tól; a síkon 1 px = 1 cm) → ház-JSON (m) a megadott magasságon: [X, Y, Z, 1] = E · [u, v, 1].
export const vacuumPlaneMatrix = (y) => {
  const [a, b] = VAC_TO_HOUSE, o = VAC_ORIGIN;
  return [[10 * a[0], 10 * a[1], a[0] * o[0] + a[1] * o[1] + a[2]], [0, 0, y], [10 * b[0], 10 * b[1], b[0] * o[0] + b[1] * o[1] + b[2]], [0, 0, 1]];
};
export const matrixProduct = (M, E) => M.map((r) => [0, 1, 2].map((j) => r.reduce((s, p, k) => s + p * E[k][j], 0)));
// A nyomvonal vászna (ház-JSON x/z, 1,25 cm/képpont) a földszint fölött.
export const TRAIL_CANVAS = { x0: -7, z0: -5, sx: 14, sz: 10, w: 1120, h: 800 };

// Az utolsó, élőben látott dokkolás ideje (ms) – a takarított sáv ennyi ideig látszik még (trail_hold); nincs adat: 0 (nem látszik).
const VAC_DOCKED_KEY = "haz-render-card:vacdock";
const vacuumDockedAt = () => { try { return +localStorage.getItem(VAC_DOCKED_KEY) || 0; } catch (e) { return 0; } };
// A dokkolás csak akkor „élő”, ha a vacuum last_changed-je legfeljebb ennyi ideje volt. Egy régi, csak később látott dokkolás
// (háttérből visszatérő telefon, kapcsolatvesztés, rejtett Földszint) így nem hoz „Poros végzett” buborékot és nyomvonalat.
const VAC_LIVE_DOCK_MS = 120000;

/**
 * @typedef {import("./kits.js").BaseKit & { popups: import("./kits.js").PopupKit, engine: () => any, view: () => any,
 *   picture: () => HTMLElement|null, marks: () => any[], occlusion: () => void, placeNow: () => void, emit: (type: string, detail: any) => void,
 *   toastRoot: () => HTMLElement|null }} VacuumHost
 */
export class Vacuum {
  /** @param {VacuumHost} host */
  constructor(host) {
    this._host = host;
    this._v = null; // a robot (build): { c, box, lb, planes, rt, G, key, mode, room, u, v, a, g3, st, visited, … }
    this._doneToast = null; // „Poros végzett” (önálló, keret nélküli nézetben)
    this._doneTimer = null;
  }

  // A robot állapota (csak olvasásra: jelölők, színpad, 3D-kapcsolat, Poros-ablak); nincs robot ezen a szinten: null.
  state() { return this._v; }

  // ---- Poros (robotporszívó): felépítés szintváltáskor, a síkok vetítése átméretezéskor, állapot a hass-ból ----
  build(stage) {
    const H = this._host, cfg = H.config();
    this._v = null;
    const c = cfg.vacuum === false ? null : { ...VAC_DEF, ...(cfg.vacuum || {}) };
    if (!c || c.floor !== H.floor()) return;
    const box = document.createElement("div");
    box.className = "vac off" + (c.color === "black" ? " blk" : "");
    // A robot sugara cm-ben (= px a síkon); oldalkefe elöl jobbra, lidar-torony középen kicsit hátrébb.
    const R = 17.5 * (+c.scale || 1), f = (k) => (R * k).toFixed(1);
    for (const [k, v] of [["--R", f(1)], ["--Rb", f(0.36)], ["--bx", f(0.62)], ["--by", f(0.62)], ["--Rl", f(0.3)]]) box.style.setProperty(k, v);
    const planes = VAC_HEIGHTS.map((h, i) => {
      const pl = document.createElement("div"), last = i === VAC_HEIGHTS.length - 1;
      pl.className = "vpl";
      if (!i) pl.innerHTML = `<svg class="vrt"><path></path></svg><i class="vcm"></i>`; // vcm – a hazaúton végigfutó fénypont
      const vb = document.createElement("div");
      vb.className = "vb" + (i && !last ? " m" : "");
      vb.innerHTML = !i ? `<i class="sh"></i><i class="rp"></i><i class="rp"></i><i class="br"></i><i class="bd"></i>`
        : last ? `<i class="tp"></i><i class="bm"></i><i class="ld"></i>` : `<i class="bd"></i>`;
      pl.appendChild(vb);
      box.appendChild(pl);
      return { h, pl, vb };
    });
    stage.appendChild(box); // (a takarított sávot a motor rajzolja a padlóra – lásd _trail)
    // Felirat és érintési felület a robot fölött (a szobaikonok rétegébe kerül, képernyő-síkban). A .hc a robot közepe (24 px) – a jelölők fölött
    // marad; a 44 px-es felület többi része a jelölők alatt (styles.js, stage.js).
    const lb = document.createElement("div");
    lb.className = "vlb off";
    lb.innerHTML = `<div class="hit"><i class="hc"></i></div><div class="tag"><div class="ic"><ha-icon icon="mdi:robot-vacuum"></ha-icon><b></b></div>` +
      `<div><span></span><small></small></div></div>`;
    lb.querySelector(".hit").addEventListener("click", (ev) => {
      ev.stopPropagation();
      const P = this._host.popups;
      P.open(P.openId() === "vac" ? null : "vac"); // a Poros-ablak
    });
    // G: síkonként a sík → kép (1920 × 1200) leképezés; a 3D-s nézet első képkockájáig a renderkamera szerinti (vacHomography – addig
    // a robot és a felirat rejtve: n3), utána a 3D-s kamerából (layout, g3).
    this._v = { c, box, lb, planes, rt: planes[0].pl.querySelector("path"), G: VAC_HEIGHTS.map(vacHomography), key: null };
  }

  // ---- Poros a 3D-ben: a robot síkjai matrix3d-vel a 3D-s nézet kamerájából; a sík pontja (u, v cm a VAC_ORIGIN-tól, h m magasan) a ház-JSON-ban ----
  worldPoint(u, v, h) {
    const E = vacuumPlaneMatrix((FLOOR_HEIGHT[this._host.floor()] ?? 0) + h);
    return new THREE.Vector3(E[0][0] * u + E[0][1] * v + E[0][2], E[1][2], E[2][0] * u + E[2][1] * v + E[2][2]);
  }

  // A síkok leképezése a 3D-s nézet kamerájából (amint van képkocka), és a síkok matrix3d-je a kép mostani méretében.
  layout(W) {
    const V = this._v, view = this._host.view();
    if (V && view?.w) {
      const M = this._host.engine().pixelMatrix(view, 1920, 1200), y0 = FLOOR_HEIGHT[this._host.floor()] ?? 0;
      if (M) { V.G = VAC_HEIGHTS.map((h) => matrixProduct(M, vacuumPlaneMatrix(y0 + h))); V.g3 = true; }
    }
    if (V && !V.g3) return; // még nincs 3D-s kamera: a korábbi leképezés itt nem érvényes
    if (!V || !W) return;
    const s = W / 1920;
    V.planes.forEach((p, i) => {
      const G = V.G[i], n = G[2][2], g = (r, k) => ((r < 2 ? G[r][k] * s : G[r][k]) / n).toFixed(10);
      p.pl.style.transform = `matrix3d(${[g(0, 0), g(1, 0), 0, g(2, 0), g(0, 1), g(1, 1), 0, g(2, 1), 0, 0, 1, 0, g(0, 2), g(1, 2), 0, g(2, 2)].join(",")})`;
    });
    this._fadeMarks();
  }

  place3d(W) {
    const V = this._v;
    if (!V || !V.mode) return; // dokkolt / rejtett porszívónál nincs mit elhelyezni
    this.layout(W);
    if (!V.g3) return;
    V.box.classList.remove("n3"); V.lb.classList.remove("n3");
    if (V.u != null) { // a felirat a robot (cél)helye fölött; forgatáskor azonnal, csúszás nélkül
      const [lx, ly] = applyHomography(V.G[V.G.length - 1], V.u, V.v);
      V.lb.style.transition = "opacity .4s";
      V.lb.style.left = `${(lx / 19.2).toFixed(2)}%`;
      V.lb.style.top = `${(ly / 12).toFixed(2)}%`;
      V.a = [lx, ly];
    }
  }

  // Állapot a hass-ból (_apply), utána a takarás a 3D-ből; ha a robot megjelent / eltűnt: azonnal a helyére kerül.
  update() {
    const was = this._v?.mode;
    this._apply();
    if (this._v?.g3) this._host.occlusion();
    if (!!this._v?.mode !== !!was) this._host.placeNow(); // be- / kikapcsolt: azonnal a helyére
  }

  // A robot állapota, helye, iránya és felirata (csak ha változott valami).
  _apply() {
    const V = this._v, h = this._host.hass();
    if (!V || !h) return;
    const c = V.c, vs = h.states[c.entity], ps = h.states[c.position], ms = c.trail ? h.states[c.map] : null;
    const fx = !!this._host.config().effects;
    // A hibakód és a robot szövege is (hibaállapotban a hiba oka változhat úgy is, hogy az állapot marad).
    const va = vs?.attributes || {};
    const key = [vs?.state, vs?.last_changed, vacuumBattery(h, c.entity, c.battery), ps?.state, ms?.state, fx, va["vacuum.fault"], va["vacuum.status_desc"]].join("|");
    if (key === V.key) return;
    V.key = key;
    const mode = vacMode(vs?.state), busy = ["run", "pause", "ret"];
    // Takarítás / szünet / hazatérés → dokk, és a last_changed friss (legfeljebb 2 perce): élőben látott dokkolás. Az előző
    // megfigyelt módot önmagában nem elég nézni, mert így egy órákkal korábbi dokkolás is frissnek számítana.
    const lc = Date.parse(vs?.last_changed), docked = mode === "dock" && busy.includes(V.st) && Date.now() - lc < VAC_LIVE_DOCK_MS;
    // Takarítás vége (élőben látott átmenet): „Poros végzett” buborék; új takarításnál a bejárt szobák listája újraindul.
    if (docked && c.done_toast) this._showDone(vs);
    if (mode === "run" && !busy.includes(V.st)) V.visited = new Set();
    // A dokkolás pillanata, amikor a dashboard élőben látja (takarítás / szünet / hazatérés → dokk); a tablet megőrzi, így az oldal újratöltése
    // sem veszíti el, egy HA-újraindulás (minden entitás last_changed-je újraíródik) pedig nem hozza vissza a régi útvonalat. Az érték a
    // dokkolás ideje (last_changed), nem a mostani idő.
    if (docked) try { localStorage.setItem(VAC_DOCKED_KEY, String(Math.min(lc, Date.now()))); } catch (e) { /* privát mód */ }
    V.st = mode;
    // dokkolva a dokkolóhelyen áll (a kivonó dokkolva már nem frissít, az utolsó pontja a dokkoló előtt lehet)
    const pa = ps?.attributes || {}, x = +pa.x, y = +pa.y;
    const pos = mode === "dock" ? c.dock : isFinite(x) && isFinite(y) && (x || y) ? [x, y] : null;
    const show = !!mode && !!pos && (mode !== "dock" || c.show_docked);
    V.box.classList.toggle("off", !show);
    V.lb.classList.toggle("off", !show);
    V.mode = show ? mode : null;
    V.room = null;
    this._trail(ms, mode, vs);
    if (!show) {
      // A rejtett rétegen ne fusson tovább a forgás / hullám / LED / útvonal animációja – a 0,6 mp-es elhalványulás UTÁN
      // (megjelenéskor lent visszakerül; ha közben újra megjelent, nem nyúl hozzá).
      clearTimeout(V.offT);
      V.offT = this._host.later(() => { if (this._v === V && !V.mode) { V.box.classList.remove("fx", ...Object.keys(VAC_COL)); V.rt?.setAttribute("d", ""); } }, 650);
      this._fadeMarks();
      return;
    }
    const col = VAC_COL[mode];
    for (const el of [V.box, V.lb]) { el.style.setProperty("--vr", col); el.style.setProperty("--vc", `rgb(${col})`); }
    V.box.classList.toggle("fx", fx);
    for (const m of Object.keys(VAC_COL)) V.box.classList.toggle(m, m === mode);
    V.lb.classList.toggle("dock", mode === "dock");
    const u = (pos[0] - VAC_ORIGIN[0]) / 10, v = (pos[1] - VAC_ORIGIN[1]) / 10, now = Date.now();
    if (u !== V.u || v !== V.v) {
      // Rövid csúszással (legfeljebb 2,5 mp) ér a jelentett pontra, aztán vár a következőig. (A két frissítés közti ~10 mp
      // alatt csúszva folyamatos lenne a mozgás, de egy frissítésnyit késne – élőben nagyon lemaradna.) Első elhelyezés,
      // dokkolás és 4 m-nél nagyobb ugrás (újra-helymeghatározás): azonnal.
      const d = V.u == null ? Infinity : Math.hypot(u - V.u, v - V.v);
      const dur = d > 400 || mode === "dock" ? 0 : Math.min(2500, Math.max(1500, now - (V.t || now)));
      // Irány: mozgás közben a haladás iránya, álló helyzetben a robot saját iránya (a), a legrövidebb forgással.
      let ang = d > 8 && d <= 400 ? (Math.atan2(v - V.v, u - V.u) * 180) / Math.PI
        : isFinite(+pa.a) ? +pa.a + (+c.angle_offset || 0) : V.rot ?? 0;
      if (V.rot != null) { while (ang - V.rot > 180) ang -= 360; while (ang - V.rot < -180) ang += 360; }
      const turn = V.rot == null ? 0 : 0.7;
      V.rot = ang;
      for (const p of V.planes) {
        p.vb.style.transition = `translate ${dur}ms linear, rotate ${turn}s ease`;
        p.vb.style.translate = `${u.toFixed(1)}px ${v.toFixed(1)}px`;
        p.vb.style.rotate = `${ang.toFixed(1)}deg`;
      }
      const [lx, ly] = applyHomography(V.G[V.G.length - 1], u, v);
      V.lb.style.transition = `left ${dur}ms linear, top ${dur}ms linear, opacity .4s`;
      V.lb.style.left = `${(lx / 19.2).toFixed(2)}%`;
      V.lb.style.top = `${(ly / 12).toFixed(2)}%`;
      V.u = u; V.v = v; V.t = now; V.a = [lx, ly];
    }
    // Melyik szobában van (a takarását a fal / bútor mögött a 3D-ből a jelölők takarás-vizsgálata adja – host.occlusion).
    const room = vacRoom(pos);
    V.room = room?.n || null;
    if (mode === "run" && V.room) (V.visited ||= new Set()).add(V.room === "Lépcsőház" ? "Folyosó" : V.room);
    // Felirat: bal oldalt a robot ikonja, alatta kicsiben az akku %; jobbra két sorban állapot / szoba.
    const bat = vacuumBattery(h, c.entity, c.battery); // ha-compat – előbb az akku-szenzor (a vacuum battery_level attribútuma elavult)
    const err = mode === "err" ? vacuumFaultText(vs.attributes) : ""; // a hibakód magyarul
    const txt = VAC_TXT[mode] + (err ? `: ${err}` : ""), where = V.room && mode !== "ret" && mode !== "dock" ? V.room : "";
    const tag = V.lb.querySelector(".tag"), bb = tag.querySelector(".ic b");
    tag.querySelector("span").textContent = txt;
    tag.querySelector("small").textContent = where;
    bb.textContent = isFinite(bat) ? `${Math.round(bat)}%` : "";
    bb.classList.toggle("low", isFinite(bat) && bat <= 20);
    /** @type {HTMLElement} */ (V.lb.querySelector(".hit")).title = `${c.name} – ${[txt, where, isFinite(bat) ? `akku ${Math.round(bat)}%` : ""].filter(Boolean).join(" · ")}`;
    // Hazatérés: szaggatott, a dokkoló felé áramló vonal.
    const du = (c.dock[0] - VAC_ORIGIN[0]) / 10, dv = (c.dock[1] - VAC_ORIGIN[1]) / 10;
    V.rt.setAttribute("d", mode === "ret" ? `M${u.toFixed(1)} ${v.toFixed(1)}L${du.toFixed(1)} ${dv.toFixed(1)}` : "");
    // A pontsor áll, az irányt egy fénypont mutatja, amely a robottól a dokkig fut (styles.js .vcm; csak eltolás).
    const cm = /** @type {HTMLElement} */ (V.rt.ownerSVGElement?.parentNode?.querySelector(".vcm"));
    if (cm && mode === "ret") for (const [k, x] of [["--cx0", `${u.toFixed(1)}px`], ["--cy0", `${v.toFixed(1)}px`], ["--cx1", `${du.toFixed(1)}px`], ["--cy1", `${dv.toFixed(1)}px`], ["--ca", `${Math.atan2(dv - v, du - u).toFixed(3)}rad`]]) cm.style.setProperty(k, x);
    this._fadeMarks();
  }

  // A robot és a címkéje alá eső szobaikon (és hőmérséklet-felirata) elhalványul: valódi átfedés a képernyőn, a robot
  // célhelyével számolva (a címke odacsúszik), 6 px ráhagyással.
  _fadeMarks() {
    const V = this._v, pic = this._host.picture();
    if (!V || !pic) return;
    const W = pic.clientWidth, H = pic.clientHeight, on = !!V.mode && V.mode !== "dock" && !!V.a && W > 0;
    const P = pic.getBoundingClientRect(), tag = /** @type {HTMLElement} */ (V.lb.querySelector(".tag")), pad = 6;
    const ax = on ? (V.a[0] / 1920) * W : 0, ay = on ? (V.a[1] / 1200) * H : 0, tw = tag.offsetWidth, th = tag.offsetHeight;
    const boxes = [[ax - tw / 2, ay - 16 - th, ax + tw / 2, ay - 16], [ax - 22, ay - 22, ax + 22, ay + 22]]; // címke, robot
    const hit = (el) => {
      if (!el || el.hidden) return false;
      const r = el.getBoundingClientRect(), x0 = r.left - P.left, y0 = r.top - P.top, x1 = x0 + r.width, y1 = y0 + r.height;
      return boxes.some(([a, b, c, d]) => x0 < c + pad && x1 > a - pad && y0 < d + pad && y1 > b - pad);
    };
    for (const m of this._host.marks()) m.classList.toggle("vnear", on && (hit(m) || hit(m.querySelector(".tmp"))));
  }

  // Takarított sáv: a térképképből a nyomvonal színű pontok → ház-JSON x/z vászon → a motor a padlóra rajzolja (a falak, bútorok takarják).
  _trail(ms, mode, vs) {
    const V = this._v, hold = (+V.c.trail_hold || 0) * 60000, eng = this._host.engine(), view = this._host.view();
    const since = Date.now() - vacuumDockedAt(); // az élőben látott dokkolás óta (nem a vacuum last_changed-je: az újraindításkor friss lenne)
    const on = !!ms && !!mode && (mode !== "dock" || since < hold);
    clearTimeout(V.tt);
    if (on && mode === "dock") V.tt = setTimeout(() => { if (this._v === V) { V.key = null; this.update(); } }, hold - since + 500);
    const url = on && ms.attributes.entity_picture, cal = on && vacCal(ms.attributes.calibration_points);
    if (!url || !cal) { eng?.setVacuumTrail(view, null); return; }
    const src = url.startsWith("data:") ? url : url + (url.includes("?") ? "&" : "?") + "_=" + encodeURIComponent(ms.state);
    if (V.turl === src) { if (V.t3) eng?.setVacuumTrail(view, V.t3); return; }
    V.turl = src;
    const im = new Image();
    im.onload = () => {
      if (this._v !== V || V.turl !== src) return;
      const w = im.naturalWidth, hh = im.naturalHeight, tmp = document.createElement("canvas");
      tmp.width = w; tmp.height = hh;
      const tx = tmp.getContext("2d", { willReadFrequently: true });
      tx.drawImage(im, 0, 0);
      const p = tx.getImageData(0, 0, w, hh).data, [r, g, b] = V.c.path_color, [m0, m1] = cal, [A, B] = VAC_TO_HOUSE, pts = [];
      const kx = TRAIL_CANVAS.w / TRAIL_CANVAS.sx, kz = TRAIL_CANVAS.h / TRAIL_CANVAS.sz;
      for (let k = 0, i = 0; k < p.length; k += 4, i++) {
        if (!(p[k + 3] > 160 && Math.abs(p[k] - r) < 12 && Math.abs(p[k + 1] - g) < 12 && Math.abs(p[k + 2] - b) < 12)) continue;
        const mx = i % w, my = (i / w) | 0, vx = m0[0] * mx + m0[1] * my + m0[2], vy = m1[0] * mx + m1[1] * my + m1[2];
        const X = A[0] * vx + A[1] * vy + A[2], Z = B[0] * vx + B[1] * vy + B[2];
        pts.push([(X - TRAIL_CANVAS.x0) * kx, (Z - TRAIL_CANVAS.z0) * kz]);
      }
      const cv = V.tc || (V.tc = document.createElement("canvas")), ctx = cv.getContext("2d");
      cv.width = TRAIL_CANVAS.w; cv.height = TRAIL_CANVAS.h;
      // A szívósáv (~10 cm a nyomvonal két oldalán) egyenletes halvány színnel külön vásznon (az átfedések ne sötétedjenek), fölötte a nyomvonal.
      const off = document.createElement("canvas"), ox = off.getContext("2d"), rr = 0.1 * kx;
      off.width = TRAIL_CANVAS.w; off.height = TRAIL_CANVAS.h;
      ox.fillStyle = "rgb(150,230,255)";
      ox.beginPath();
      for (const [x, y] of pts) { ox.moveTo(x + rr, y); ox.arc(x, y, rr, 0, 6.2832); }
      ox.fill();
      ctx.globalAlpha = 0.24;
      ctx.drawImage(off, 0, 0);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = "rgb(170,236,255)";
      const d = 0.022 * kx;
      for (const [x, y] of pts) ctx.fillRect(x - d / 2, y - d / 2, d, d);
      const y0 = FLOOR_HEIGHT[this._host.floor()] ?? 0;
      V.t3 = { canvas: cv, box: [TRAIL_CANVAS.x0, TRAIL_CANVAS.z0, TRAIL_CANVAS.sx, TRAIL_CANVAS.sz], y: [y0 - 0.03, y0 + 0.04], key: src, a: 0.85 };
      if (V.mode || (V.st === "dock" && Date.now() - vacuumDockedAt() < hold)) this._host.engine()?.setVacuumTrail(this._host.view(), V.t3);
    };
    im.src = src;
  }

  // Az akku %-a (egész) vagy null.
  batteryPercent() {
    const v = vacuumBattery(this._host.hass(), this._v.c.entity, this._v.c.battery);
    return isFinite(v) ? Math.round(v) : null;
  }

  // A legutóbbi (vagy a futó) takarítás területe és ideje.
  stats(vs) {
    const h = this._host.hass(), a = vs?.attributes || {};
    const area = parseFloat(a.clean_area ?? h.states[E.vacuumCleanArea]?.state);
    const mins = parseFloat(a.clean_time ?? h.states[E.vacuumCleanTime]?.state);
    return { area: isFinite(area) ? `${area.toLocaleString("hu-HU", { maximumFractionDigits: 1 })} m²` : "",
      mins: isFinite(mins) ? `${Math.round(mins)} perc` : "" };
  }

  // a nézet leválásakor a buborék eltűnik
  hideDone() { this._doneToast?.classList.remove("on"); }

  // „Poros végzett” buborék a kártya alján (20 mp, koppintásra eltűnik).
  _showDone(vs) {
    const H = this._host, V = this._v;
    // A keretben (main-dashboard) a keret mutatja, a saját rétegében, a dokk fölött (house-vacuum-done esemény: dashboard/floors.js, popups.js) – a
    // nézet alján nyitott ablak nélkül a dokk alá kerülne, ablaknál a dokkra lógna.
    if (H.config().bare) {
      const st = this.stats(vs);
      H.emit("house-vacuum-done", { icon: "mdi:check-circle", title: `${V.c.name} végzett`,
        sub: [[...(V.visited || [])].join(", "), st.area, st.mins].filter(Boolean).join(" · ") || "visszaért a töltőre" });
      return;
    }
    let t = this._doneToast;
    if (!t?.isConnected) {
      t = document.createElement("div");
      t.className = "vdone";
      t.addEventListener("click", () => t.classList.remove("on"));
      H.toastRoot()?.appendChild(t);
      this._doneToast = t;
    }
    const st = this.stats(vs), rooms = [...(V.visited || [])].join(", ");
    t.innerHTML = `<ha-icon icon="mdi:check-circle"></ha-icon><div><b>${escapeHtml(V.c.name)} végzett</b>` +
      `<small>${[escapeHtml(rooms), st.area, st.mins].filter(Boolean).join(" · ") || "visszaért a töltőre"}</small></div>`;
    requestAnimationFrame(() => t.classList.add("on"));
    clearTimeout(this._doneTimer);
    this._doneTimer = H.later(() => t.classList.remove("on"), 20000); // leválásnál törlődik
  }
}
