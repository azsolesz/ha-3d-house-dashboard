// TV-k (house-3d-view): a futó alkalmazás a modell képernyőjére vetítve, koppintás a képernyőre, a TV-ablak (be / ki, hangerő, távirányító,
// számok, alkalmazások). Önálló rész: a saját állapotát (a képernyők) csak ő írja; a házképpel a host felületen át beszél (house-view.js _tv:
// a közös alap, a felugró ablakok kezelője – kits.js –, a vetítési réteg, a 3D-motor és a nézet). Nyilvános: definitions, runningApp, build,
// screens, atPointer, update, place3d, updateOcclusion, render.
import * as THREE from "three";
import { TV_DEF, tvApp, quadMatrix3d, TV_LAUNCH, escapeHtml } from "../common/data.js";
import { play } from "../common/animations.js";
import { OFF_STATES } from "../common/helpers.js";
import { FLOOR_NAME, pointInPolygon, roomCenter } from "./room-geometry.js";
import HOUSE_ROOMS from "./rooms.json";

/** @typedef {import("./kits.js").BaseKit & { popups: import("./kits.js").PopupKit, overlay: () => HTMLElement, engine: () => any, view: () => any }} TvHost */
export class Tv {
  /** @param {TvHost} host */
  constructor(host) {
    this._host = host;
    this._screens = []; // a nézet TV-képernyői (build): { ...leírás, s: réteg, b: hátlap, key, lit, q3, c3, k3, t3, n3, geo, occ … } – a jelölők takarás-vizsgálata is olvassa
  }

  // A képernyők (a jelölők elhelyezése és takarás-vizsgálata – markers.js – olvassa).
  screens() { return this._screens; }

  // A koppintás alatti TV: a képernyő vetített négyszöge (q3, lásd place3d).
  atPointer(ev) {
    const box = this._host.overlay().getBoundingClientRect(), hass = this._host.hass();
    const x = ((ev.clientX - box.left) / box.width) * 100, y = ((ev.clientY - box.top) / box.height) * 100;
    return this._screens.find((d) => {
      if (!d.q3 || !hass.states[d.tv]) return false;
      const cx = d.q3.reduce((a, p) => a + p[0], 0) / 4, cy = d.q3.reduce((a, p) => a + p[1], 0) / 4;
      const q = d.q3.map(([px, py]) => [cx + (px - cx) * 1.35, cy + (py - cy) * 1.35]); // a képen kicsi: nagyobb érintési felület
      const sg = q.map(([ax, ay], i) => { const [bx, by] = q[(i + 1) % 4]; return Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax)); });
      return sg.every((s) => s >= 0) || sg.every((s) => s <= 0);
    }) || null;
  }

  // ---- TV-k: a futó alkalmazás a képernyőn (a 3D-s modell képernyőjére vetítve) ----
  definitions() {
    const c = this._host.config();
    return c.tvs === false ? [] : Array.isArray(c.tvs) ? c.tvs : TV_DEF;
  }

  // A TV-n éppen futó alkalmazás (csak ha a TV be van kapcsolva és a box is megy), különben null.
  runningApp(d) {
    const h = this._host.hass(), os = h.states[d.on], bs = h.states[d.box];
    const on = os ? os.state === "on" : h.states[d.tv]?.state === "on";
    return on && bs?.state === "on" ? tvApp(bs.attributes.app_id) : null;
  }

  // TV-nként a képernyő (.tvs) a burkában (.tvw); a helyét a place3d adja (a 3D-s modell képernyőjére vetítve).
  build(stage) {
    const floor = this._host.floor();
    this._screens = this.definitions().filter((d) => (d.floor || "foldszint") === floor && d.q?.length === 4).map((d) => {
      const s = document.createElement("div");
      s.className = "tvs";
      const w = document.createElement("div");
      w.className = "tvw";
      // Sötét hátlap a képernyő helyén (.tvb) – csak a képcső-mozdulat idejére látszik (_crt): eltakarja a modell saját, a lámpakörével
      // áttűnő képernyőjét, hogy a fénycsík sötét alapon látsszon.
      const b = document.createElement("div");
      b.className = "tvb";
      w.appendChild(b);
      w.appendChild(s);
      stage.append(w);
      return { ...d, s, b, key: null };
    });
  }

  // A futó alkalmazás (logó vagy ikon, márkaszín) a képernyőn.
  update() {
    const cfg = this._host.config();
    for (const d of this._screens) {
      const app = this.runningApp(d), key = app ? `${app.n}|${app.c}` : "";
      if (key !== d.key) {
        d.key = key;
        if (app) {
          d.s.style.setProperty("--tc", app.c);
          d.s.className = "tvs" + (app.calm ? " calm" : "") + (app.l ? " lg" : "");
          d.s.innerHTML = app.l ? `<img src="${cfg.path}/logos/${app.l}.svg?v=${cfg.version}" alt="">` : `<ha-icon icon="${app.i}"></ha-icon>`;
        }
      }
      // Be- és kikapcsoláskor képcső-mozdulat (mint a főoldal eszközcsempéin: tileOn / tileOff); az első állapotnál (betöltés) nincs mozgás.
      // (A saját állapot neve „lit”: a d.on a TV leírásának mezője – a képernyő lámpaköre –, azt nem szabad felülírni.)
      const on = !!app, was = d.lit;
      d.lit = on;
      d.s.classList.toggle("on", on);
      if (was !== undefined && was !== on && cfg.effects) this._crt(d, on);
    }
  }

  // A képernyő rétege (320 × 180 px, matrix3d-vel a modell képernyőjére vetítve) a saját közepe körül nyílik ki egy vízszintes fénycsíkból, ill.
  // húzódik össze csíkká, majd ponttá. A mozgás a vetítéshez ADÓDIK (composite: add), így a réteg a helyén marad; csak transform / opacity; a
  // play() csökkentett mozgásnál nem csinál semmit (akkor a réteg egyszerűen át- / eltűnik).
  _crt(d, on) {
    const el = d.s, T = (sx, sy) => `translate(160px, 90px) scale(${sx}, ${sy}) translate(-160px, -90px)`;
    // A hátlap: bekapcsoláskor a mozdulat végéig takar (addigra a modell képernyője is felgyullad), kikapcsoláskor addig, amíg a modell képernyője kihuny.
    play(d.b, on ? [{ opacity: 1 }, { offset: 0.65, opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { offset: 0.1, opacity: 1 }, { offset: 0.8, opacity: 1 }, { opacity: 0 }],
      { duration: on ? 760 : 1000, easing: "linear" });
    if (on) {
      play(el, [{ transform: T(1.3, 0.03) }, { offset: 0.55, transform: T(1.04, 1.06) }, { transform: T(1, 1) }], { duration: 520, easing: "ease-out", composite: "add" });
      play(el, [{ opacity: 0.85 }, { offset: 0.3, opacity: 1 }, { opacity: 1 }], { duration: 820, easing: "ease-out" }); // a csík azonnal látszik, nincs .8 mp-es beúszás
    } else {
      play(el, [{ transform: T(1, 1) }, { offset: 0.45, transform: T(1.25, 0.03) }, { offset: 0.72, transform: T(0.03, 0.03) }, { transform: T(0.03, 0.03) }], { duration: 700, easing: "ease-in-out", composite: "add" });
      play(el, [{ opacity: 1 }, { offset: 0.45, opacity: 0.95 }, { offset: 0.72, opacity: 0 }, { opacity: 0 }], { duration: 700, easing: "ease-in-out" });
    }
  }

  // ---- TV: a futó alkalmazás a modell képernyőjére vetítve (a képernyő a TV-kör fénycsomópontja) ----
  place3d(W, H) {
    const eng = this._host.engine(), v = this._host.view(), cp = v.cam.position;
    for (const d of this._screens) {
      if (!d.s?.classList.contains("on")) continue; // kikapcsolt TV-nél nincs képernyő-réteg
      if (!d.c3) {
        const B = eng.circuitBox(d.on);
        if (!B) continue;
        const c = B.getCenter(new THREE.Vector3()), sz = B.getSize(new THREE.Vector3()), alongX = sz.x >= sz.z;
        // A képernyő a szoba felé néz (amelyik szobában a TV van).
        const plan = HOUSE_ROOMS[FLOOR_NAME[this._host.floor()]], room = plan?.rooms.find((q) => pointInPolygon(c.x, c.z, q.pts)), rc = room && roomCenter(room.pts, c.y);
        const sg = Math.sign(rc ? (alongX ? rc.z - c.z : rc.x - c.x) : (alongX ? -c.z : -c.x)) || 1;
        const n = alongX ? new THREE.Vector3(0, 0, sg) : new THREE.Vector3(sg, 0, 0), r = new THREE.Vector3(n.z, 0, -n.x), up = new THREE.Vector3(0, 1, 0);
        const hw = (alongX ? sz.x : sz.z) / 2, hh = sz.y / 2;
        d.n3 = n; d.c3 = c.clone().addScaledVector(n, 0.01);
        d.k3 = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => d.c3.clone().addScaledVector(r, a * hw).addScaledVector(up, b * hh)); // bal felső, jobb felső, jobb alsó, bal alsó
        d.t3 = [d.c3, ...d.k3.map((p) => p.clone().lerp(d.c3, 0.15))]; // a takarás pontjai – a közép és a négy sarok 15%-kal befelé (markers.js _updateOcclusion)
      }
      const w = d.s.parentNode, q = d.k3.map((p) => eng.project(v, p)), to = cp.clone().sub(d.c3);
      d.geo = q.every(Boolean) && to.dot(d.n3) > 0.08 * to.length(); // szemből látszik (élből / hátulról nem)
      if (q.every(Boolean)) d.s.style.transform = d.b.style.transform = quadMatrix3d(320, 180, q.map(([x, y]) => [(x / 100) * W, (y / 100) * H]));
      // Forgatás / nagyítás közben is látszik, a takarást képkockánként nézi – a képernyő közepét és körbe-körbe egy (befelé húzott) sarkát, TV-nként 2 sugár /
      // képkocka (a közös takarás-vizsgálat 150 ms-onként fut, közben a kép a fal előtt is látszott); nyugalomban mind az öt pontot (markers.js
      // _updateOcclusion).
      if (eng.moving && d.geo && d.t3) {
        d.occPts ||= d.t3.map(() => false);
        d.occK = ((d.occK || 0) % (d.t3.length - 1)) + 1;
        for (const i of [0, d.occK]) d.occPts[i] = eng.occluded(v, d.t3[i].clone().addScaledVector(d.n3, 0.03));
        d.occ = d.occPts.some(Boolean);
      }
      d.q3 = d.geo && !d.occ ? q : null;
      w.classList.remove("n3");
      w.classList.toggle("occ3", !d.geo || !!d.occ);
    }
  }

  // Takarás nyugalomban (a jelölők takarás-frissítése hívja – markers.js _updateOcclusion): a képernyő közepe és négy (befelé húzott) sarka (d.t3) – ha
  // bármelyiket takarja fal vagy bútor, a réteg rejtve. A DOM-réteget a fal nem tudja részben takarni: nem elég a közepét nézni, mert ha a fal csak az
  // alsó részét takarja, a teljes kép a fal elé rajzolódna. Forgatás közben a képkockánkénti vizsgálat (place3d) dolgozik, itt csak nyugalomban – a
  // megálláskor a végső nézetből mind az öt pont.
  updateOcclusion() {
    const eng = this._host.engine(), v = this._host.view();
    for (const d of this._screens) if (d.c3) {
      if (eng.moving) continue;
      d.occPts = (d.t3 || [d.c3]).map((p) => eng.occluded(v, p.clone().addScaledVector(d.n3, 0.03)));
      d.occ = d.occPts.some(Boolean);
      d.q3 = d.geo && !d.occ ? d.k3.map((p) => eng.project(v, p)) : null;
      d.s.parentNode.classList.toggle("occ3", !d.geo || d.occ);
    }
  }

  // ---- TV-ablak (a szoba TV-csempéjéről): be/ki és hangerő a TV-n, távirányító, számok, alkalmazások a boxon ----
  _isOn(d) {
    const h = this._host.hass(), os = h.states[d.on];
    return os ? os.state === "on" : !OFF_STATES.includes(h.states[d.tv]?.state);
  }

  // data-tvp: be/ki · data-tvv: hangerő (up / down / mute) · data-tvk: a box gombja · data-tva: alkalmazás · data-tvn: számok / nyilak
  // A hívások a közös hívón át mennek (house-view.js: _callService) – a HA hibája nem marad kezeletlen, a buborék jelzi.
  _action(d, ds, p) {
    const H = this._host, h = H.hass(), on = this._isOn(d), pw = h.states[d.uni] ? d.uni : d.tv, call = (domain, service, data) => H.callService(domain, service, data);
    if ("tvp" in ds) {
      call("media_player", on ? "turn_off" : "turn_on", { entity_id: pw });
      p._powerPending = { on: !on, at: Date.now() }; // „Bekapcsolás…”, amíg a TV állapota megjön
      H.later(() => H.update(), 15100);
    } else if (ds.tvv === "mute") call("media_player", "volume_mute", { entity_id: d.tv, is_volume_muted: !h.states[d.tv]?.attributes.is_volume_muted });
    else if (ds.tvv) call("media_player", `volume_${ds.tvv}`, { entity_id: d.tv });
    else if (ds.tvk) call("remote", "send_command", { entity_id: d.remote, command: ds.tvk });
    else if (ds.tva) {
      const link = TV_LAUNCH.find(([id]) => id === ds.tva)?.[1];
      const go = () => link === "HOME"
        ? call("remote", "send_command", { entity_id: d.remote, command: "HOME" })
        : call("media_player", "play_media", { entity_id: d.box, media_content_type: "url", media_content_id: link });
      // Kikapcsolt TV: előbb bekapcsol (a boxot a TV HDMI-CEC-en felkelti), az alkalmazás csak utána indul.
      if (!on) { call("media_player", "turn_on", { entity_id: pw }); H.later(go, 12000); } else go(); // ablakzáráskor is elindul (szándékos); a kártya leválása törli
      p._pendingApp = { id: ds.tva, at: Date.now() }; // azonnal kijelölve, amíg a box jelenti
      H.later(() => H.update(), on ? 8100 : 20100);
    } else if ("tvn" in ds) p._numpad = !p._numpad;
    else if ("tvm" in ds) {
      call("script", "turn_on", { entity_id: d.mozi_script });
      p._cinemaPending = { on: h.states[d.mozi]?.state !== "on", at: Date.now() }; // azonnal átvált, amíg a kapcsoló megjön
      H.later(() => H.update(), 5100);
    }
  }

  render() {
    const H = this._host, P = H.popups, hass = H.hass(), id = P.openId(), layer = P.layer();
    const d = this.definitions().find((t) => `tv:${t.tv}` === id);
    let p = /** @type {any} */ (layer.querySelector(".pop:not(.out)"));
    if (!d || !hass.states[d.tv]) { P.setOpen(null); P.close(p); return; }
    let par = null;
    if (!p || p.dataset.r !== id) {
      par = P.park(p); // a szobaablakból nyitva az parkol (lapozó ablak – popups.js), különben a régi ablak bezárul
      p = /** @type {any} */ (document.createElement("div"));
      p.className = "pop rp";
      p.dataset.r = id;
      // A TV képernyője felé nyílik; a szobaablakból nyitva a szobaablak helyén.
      const c = (i) => (d.q?.length === 4 ? d.q.reduce((a, q) => a + q[i], 0) / 4 : 50);
      p._anchor = par ? P.inherit(p, par) : { id, x: c(0), y: c(1) };
      p.innerHTML = `<div class="hd">${par ? P.BACK_BTN : ""}<div class="ri"><ha-icon icon="mdi:television"></ha-icon></div>` +
        `<div class="ht"><b>${escapeHtml(hass.states[d.tv].attributes.friendly_name || d.tv)}</b><small class="hs"></small></div>` +
        `<div class="x" data-close title="Bezár"><ha-icon icon="mdi:close"></ha-icon></div></div>` +
        `<div class="vcols"><div><section class="rs" data-k="ctl" style="--i:0"></section><section class="rs" data-k="ap" style="--i:2"></section></div>` +
        `<div><section class="rs" data-k="rc" style="--i:1"></section></div></div>`;
      p.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (ev.target.closest("[data-close]")) { P.open(null); return; }
        if (ev.target.closest("[data-back]")) { P.back(); return; }
        const b = ev.target.closest("[data-tvp],[data-tvv],[data-tvk],[data-tva],[data-tvn],[data-tvm]");
        if (!b) return;
        this._action(d, b.dataset, p);
        this._fill(p, d);
      });
      layer.appendChild(p);
      P.armIdleClose(p);
      // Ha egy oszlopban nem fér ki: széles, két oszlop (bal: vezérlés + alkalmazások, jobb: távirányító).
      this._fill(p, d);
      if ((par?.classList.contains("wide") || p.scrollHeight > layer.clientHeight - 12) && layer.clientWidth >= 600) { // (széles szobaablakból is széles)
        p.classList.add("vw");
        p.style.width = "min(720px, calc(100% - 12px))";
      }
    }
    this._fill(p, d);
    P.place(p, p._anchor);
    if (par) P.enter(p);
  }

  _fill(p, d) {
    const H = this._host, h = H.hass(), cfg = H.config(), ts = h.states[d.tv], bs = h.states[d.box], a = ts.attributes, now = Date.now();
    const put = (k, html) => { const el = /** @type {any} */ (p.querySelector(`[data-k="${k}"]`)); if (el && el._html !== html) { el.innerHTML = html; el._html = html; } };
    const dis = (ok) => (ok ? "" : "disabled");
    const un = ts.state === "unavailable", on = this._isOn(d);
    const pend = p._powerPending && now - p._powerPending.at < 15000 && p._powerPending.on !== on ? p._powerPending.on : null; // kapcsolás folyamatban
    const pa = p._pendingApp && now - p._pendingApp.at < (on ? 8000 : 20000) && p._pendingApp.id !== bs?.attributes.app_id ? tvApp(p._pendingApp.id) : null;
    const cur = on ? pa || this.runningApp(d) : null;
    const col = cur?.c || (on ? "169,155,214" : "154,163,173");
    p.style.setProperty("--vr", col);
    p.style.setProperty("--vc", `rgb(${col})`);
    const ri = /** @type {HTMLElement} */ (p.querySelector(".ri"));
    ri.style.background = `rgba(${col}, var(--ico-alpha))`;
    ri.style.color = `rgb(${col})`;
    const vol = a.volume_level != null ? Math.round(a.volume_level * 100) : null, mute = !!a.is_volume_muted;
    const vtx = mute ? "némítva" : vol != null ? `hangerő ${vol}%` : "";
    const ms = d.mozi && h.states[d.mozi], mz = p._cinemaPending && now - p._cinemaPending.at < 5000 ? p._cinemaPending.on : ms?.state === "on";
    const sum = (mz ? "Mozi mód · " : "") + (un ? "Nem elérhető" : on ? [cur ? `${cur.n} megy` : "Bekapcsolva", vtx].filter(Boolean).join(" · ") : "Kikapcsolva");
    const hs = p.querySelector(".hs");
    if (hs.textContent !== sum) hs.textContent = sum;
    // Vezérlés: be/ki, némítás, hangerő (a TV-n).
    const logo = (x) => `<img src="${cfg.path}/logos/${x.l}.svg?v=${cfg.version}" alt="">`;
    const big = un ? "Nem elérhető" : pend != null ? (pend ? "Bekapcsolás…" : "Kikapcsolás…") : on ? cur?.n || "Bekapcsolva" : "Kikapcsolva";
    const sub = on && pend == null ? vtx.replace(/^\w/, (m) => m.toUpperCase()) : !on && pend == null && !un ? "A box bekapcsolva marad" : "";
    // Négy gomb két oszlopban, a felirat a gombban (mint a szobaablakban).
    const bl = (t) => `<span class="bl">${t}</span>`;
    put("ctl", `<div class="rs-t">Vezérlés</div><div class="rp-blk"><div class="rp-cv-row">` +
      `<div class="rp-ico vc tvl${cur?.l ? " lg" : ""}">${cur?.l ? logo(cur) : `<ha-icon icon="${cur?.i || (on ? "mdi:television" : "mdi:television-off")}"></ha-icon>`}</div>` +
      `<div class="rp-cv-mid"><div class="t">${big}</div><div class="s">${sub}</div></div></div>` +
      (on && vol != null ? `<div class="tvvol"><i style="width:${mute ? 0 : vol}%"></i></div>` : "") +
      `<div class="rp-ctl c4 lbl">` +
      `<button class="rp-btn${on ? "" : " pwr"}" data-tvp title="${on ? "Kikapcsolás" : "Bekapcsolás"}" ${dis(!un && pend == null)}><ha-icon icon="mdi:power"></ha-icon>${bl(on ? "Kikapcsolás" : "Bekapcsolás")}</button>` +
      `<button class="rp-btn${mute ? " act" : ""}" data-tvv="mute" title="Némítás" ${dis(on)}><ha-icon icon="${mute ? "mdi:volume-off" : "mdi:volume-mute"}"></ha-icon>${bl(mute ? "Hang vissza" : "Némítás")}</button>` +
      `<button class="rp-btn" data-tvv="down" title="Halkabb" ${dis(on)}><ha-icon icon="mdi:volume-minus"></ha-icon>${bl("Halkabb")}</button>` +
      `<button class="rp-btn" data-tvv="up" title="Hangosabb" ${dis(on)}><ha-icon icon="mdi:volume-plus"></ha-icon>${bl("Hangosabb")}</button></div>` +
      // Mozi mód: TV be, redőny le, lámpák ki (vége: a TV kikapcsolásakor magától, a lámpák napszak szerint vissza).
      (ms && d.mozi_script ? `<button class="tvmz${mz ? " on" : ""}" data-tvm><ha-icon icon="${mz ? "mdi:movie-open" : "mdi:movie-open-outline"}"></ha-icon>` +
        `<span><b>${mz ? "Mozi mód vége" : "Mozi mód"}</b><small>${mz ? "a lámpák visszaállnak" : "redőny le, lámpák ki, TV be"}</small></span></button>` : "") + `</div>`);
    // Távirányító (a box gombjai): nyilak + OK + csatorna, vagy számbillentyűzet.
    const rs = h.states[d.remote], remoteOk = !!rs && rs.state !== "unavailable";
    const B = (k, ic, t, cls = "", lb = "") => `<button class="rp-btn${cls}" data-tvk="${k}" title="${t}" ${dis(remoteOk)}>${ic.startsWith("mdi:") ? `<ha-icon icon="${ic}"></ha-icon>` : ic}${lb ? bl(lb) : ""}</button>`;
    const pad = p._numpad
      ? [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => B(String(n), String(n), String(n), " tx")).join("") +
        B("BACK", "mdi:backspace-outline", "Vissza") + B("0", "0", "0", " tx") + B("DPAD_CENTER", "OK", "OK", " tx ok")
      : B("BACK", "mdi:arrow-u-left-top", "Vissza") + B("DPAD_UP", "mdi:chevron-up", "Fel") + B("HOME", "mdi:home-outline", "Kezdőképernyő") +
        B("DPAD_LEFT", "mdi:chevron-left", "Balra") + B("DPAD_CENTER", "OK", "OK", " tx ok") + B("DPAD_RIGHT", "mdi:chevron-right", "Jobbra") +
        B("CHANNEL_DOWN", "Csat −", "Előző csatorna", " tx") + B("DPAD_DOWN", "mdi:chevron-down", "Le") + B("CHANNEL_UP", "Csat +", "Következő csatorna", " tx");
    put("rc", d.remote && rs ? `<div class="rs-t">Távirányító</div><div class="rp-blk"><div class="tvrc">${pad}</div>` +
      `<div class="rp-ctl c4 lbl">${B("MEDIA_REWIND", "mdi:rewind", "Visszatekerés", "", "Vissza")}${B("MEDIA_PLAY_PAUSE", "mdi:play-pause", "Lejátszás / szünet", "", "Lejátszás")}` +
      `${B("MEDIA_FAST_FORWARD", "mdi:fast-forward", "Előretekerés", "", "Előre")}` +
      `<button class="rp-btn${p._numpad ? " act" : ""}" data-tvn title="${p._numpad ? "Nyilak" : "Számok"}"><ha-icon icon="${p._numpad ? "mdi:gamepad-round-outline" : "mdi:dialpad"}"></ha-icon>${bl(p._numpad ? "Nyilak" : "Számok")}</button></div></div>` : "");
    // Alkalmazások (a boxon; kikapcsolt TV-t előbb bekapcsol).
    const boxOk = !!bs && bs.state !== "unavailable";
    put("ap", d.box && bs ? `<div class="rs-t">Alkalmazások</div><div class="rp-blk"><div class="tvap">${TV_LAUNCH.map(([id]) => {
      const x = tvApp(id);
      return `<button class="${cur?.n === x.n ? "on" : ""}" data-tva="${id}" title="${x.n}" ${dis(boxOk)}><span class="lgo">${x.l ? logo(x) : `<ha-icon icon="${x.i}"></ha-icon>`}</span><span>${x.n}</span></button>`;
    }).join("")}</div></div>` : "");
    H.popups.newlyOn(p.querySelector('[data-k="ap"]'), ".tvap button"); // az újonnan kijelölt alkalmazás felpattan
  }
}
