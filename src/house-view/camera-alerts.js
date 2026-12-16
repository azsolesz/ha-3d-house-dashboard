// Kameraértesítések (house-3d-view): személyészleléskor beúszó élőkép a kamerája fölött (vagy a sarokban), több értesítés váltakozva,
// kamerapötty hosszú nyomásra kis pillanatkép.
import { camHasFrame } from "../camera/camera-controls.js";
import { CAMS, OPEN_CAM_VIEWS, escapeHtml, seesText, camSees, CAM_RATIO, camSize, saveCamRatio } from "../common/data.js";
import { hasCardHelpers, cardHelpers, createCard } from "../common/ha-compat.js";
import { markerXY } from "./marker-position.js";

// az ✕-szel bezárt értesítés némítása kameránként (cam_alert_mute mp) – localStorage-ban, így a többi szint nézete és egy
// újratöltés (a tablet hajnali újraindítása) után is érvényes
const MUTE_KEY = "house-cam-alert-mute";
const readMutes = () => { try { return JSON.parse(localStorage.getItem(MUTE_KEY) || "{}") || {}; } catch { return {}; } };
const mutedUntil = (cam) => +readMutes()[cam] || 0;
const WARM_MS = 2500; // ennyivel a váltás előtt indul a következő értesítés élőképe (az MSE ~0,5–1,5 mp alatt indul)

// Önálló rész: a saját állapota az értesítések tárolója, kameránkénti állapota, a csempéken látszó kamerák, a másik szinten
// nyitott kamerakép jelzése és a váltakozás időzítői. A házzal a host felületen beszél (house-view.js _camAlerts). Nyilvános: build, update,
// isViewOpen, isBusy, shown, bindPeek, placeLabels, anchor, tileCameras / setTileCameras, elsewhere / setElsewhere.
/**
 * @typedef {import("./kits.js").BaseKit & { popups: import("./kits.js").PopupKit, realHass: () => any, rooms: () => any[],
 *   camFs: () => import("./camera-fullscreen.js").CameraFullscreen, cams: () => import("./cameras.js").CameraKit, overlay: () => HTMLElement,
 *   wrap: () => HTMLElement, cameraDots: () => any, marks: () => any, compact: () => boolean, mini: () => boolean, hidden: () => boolean,
 *   placeKey: () => any, syncPrecip: () => void, emit: (type: string, detail?: any) => void, keepClearBoxes: (ref?: any) => any[] }} CameraAlertsHost
 */
export class CameraAlerts {
  /** @param {CameraAlertsHost} host */
  constructor(host) {
    this._host = host;
    this._toasts = null; // az értesítések tárolója (build)
    this._states = {}; // kamera → { el, card, slot, active, until, dismissed, since, warm, t, t2, muteT, alarm, alarmOpen, what }
    this._tileCams = []; // a keret csempéin látszó kamerák (ezekre nem ugrik fel értesítés)
    this._elsewhere = false; // a másik szinten látszik kamerakép (a keret jelzi)
    this._toastTimer = null;
    this._warmTimer = null;
  }

  // A gazda leváláskor törli a határidőket, az észlelés tovább élhet.
  suspend() {
    this._suspended = true;
    for (const st of Object.values(this._states)) st.muteT = 0;
  }

  resume() {
    if (!this._suspended) return;
    this._suspended = false;
    this.update();
    for (const st of Object.values(this._states)) {
      if (!st.active && st.until > Date.now()) {
        clearTimeout(st.t);
        st.t = this._host.later(() => this.update(), st.until - Date.now() + 50);
      }
    }
    this._sync();
  }

  // a csempéken látszó kamerák és a másik szinten nyitott kamerakép (a keret állítja – house-view.js nyilvános felülete); változáskor újraszámol
  tileCameras() { return this._tileCams; }
  setTileCameras(ids) { ids = ids || []; if (this._tileCams.join() === ids.join()) return; this._tileCams = ids; this.update(); }
  elsewhere() { return this._elsewhere; }
  setElsewhere(v) { if (this._elsewhere === !!v) return; this._elsewhere = !!v; this.update(); }

  // látszik-e a kamera értesítése (a kamerapötty felirata ilyenkor felesleges – render-state.js)
  shown(cam) { return !!this._states[cam]?.el; }

  // a színpad építésekor (stage.js): az értesítések tárolója; koppintás: ✕ – bezárás és némítás; az értesítés – a kamera ablaka
  build() {
    const H = this._host, P = H.popups;
    this._toasts?.remove();
    const ct = document.createElement("div");
    ct.className = "camt";
    ct.addEventListener("click", (/** @type {any} */ ev) => {
      const x = ev.target.closest("[data-x]");
      if (x) { ev.stopPropagation(); const a = this._states[x.dataset.x]; if (a) { a.dismissed = true; a.alarmOpen = false; a.dismissUntil = this._mute(x.dataset.x); this._hide(x.dataset.x); H.update(); } return; }
      // az értesítésre (kép, fejléc) koppintva a kamera ablaka nyílik (nagy kép, HD / 4K, Beszéd, irányítás).
      // Ha a kamera nincs ezen a szinten (az értesítés a sarokban), nincs ablak – ott a kurzor sem mutató (styles.js)
      const t = ev.target.closest(".ctst");
      const c = t && !t.classList.contains("out") && (CAMS[H.floor()] || []).find((k) => k.camera === t.dataset.cam);
      const open = () => P.open(`cam:${c.id}`);
      if (c && H.cameraDots()?.[c.id] && H.mini()) {
        // a kicsi szint értesítése (álló tablet, Emelet nézet: a Földszint a bal felső sarokban): a koppintás továbbmegy a gazdaelemre, a keret erre a
        // szintre vált (floors.js), az ablak azután nyílik, hogy a jelölők a nagy nézetben a helyükre kerültek (új elhelyezés: placeKey)
        const k0 = H.placeKey();
        const later = (n) => { // legfeljebb 60 próba (nem idő: a nézetváltás alatt a lap másodpercekig foglalt lehet)
          if (H.hidden() || n > 60) return;
          if (H.mini() || !H.placeKey() || H.placeKey() === k0) { setTimeout(() => later(n + 1), 100); return; }
          open();
        };
        setTimeout(() => later(0), 100);
        return;
      }
      ev.stopPropagation();
      if (c && H.cameraDots()?.[c.id]) open();
    });
    H.wrap().appendChild(ct);
    this._toasts = ct;
    for (const k in this._states) this._states[k].el = null;
  }

  // kameraértesítések: beúszik, ha a kamera személyt lát vagy veszélyt jelző hangot hall (cam_alerts sensors, alarms); az észlelés vége után cam_alert_hold mp-ig marad
  update() {
    const H = this._host, h = H.hass(), cfg = H.config(), openId = H.popups.openId(), floor = H.floor();
    if (this._suspended || !this._toasts || !h) return;
    const hold = (cfg.cam_alert_hold ?? 30) * 1000;
    // a most látható kameraképek: kamera-popup (HD és 4K lencse is), teljes képernyő, a nyitott szoba kamerái
    const seen = new Set();
    const pc = openId?.startsWith("cam:") && (CAMS[floor] || []).find((c) => `cam:${c.id}` === openId);
    if (pc) seen.add(pc.camera);
    if (H.camFs().current()?.cam) seen.add(H.camFs().current().cam);
    for (const e of (H.rooms() || []).find((r) => r.id === openId)?.cams || []) seen.add(e);
    // a Kívül nézet csempéin futó kamerák (a keret adja, ha a csempék látszanak) – az élőképük már látszik: értesítés (és vele egy
    // második élőkép ugyanarról a kameráról) nem kell; az észlelést a kamera jelölője továbbra is jelzi (piros, „Személy” felirat)
    for (const e of this._tileCams) seen.add(e);
    // rejtett szinten (telefon: a nem látszó szintek) nem indul és nem marad élőkép – különben beragadhatna, és a háttérben futna
    const block = H.hidden() || this.isViewOpen() || this._elsewhere || OPEN_CAM_VIEWS.size > 0;
    for (const a of cfg.cam_alerts || []) {
      const st = (this._states[a.camera] ||= { el: null, until: 0, dismissed: false, since: 0 });
      const sees = camSees(h, a), alarm = sees.alarms.length > 0, on = sees.person || alarm;
      let fresh = false;
      // veszélyt jelző hang kezdete: az ✕-szel bezárt, némított kamerán is feljön (a következő ✕-ig)
      if (alarm && !st.alarm) { st.dismissed = false; st.alarmOpen = true; fresh = st.active; }
      st.alarm = alarm;
      if (on) {
        if (!st.active) { st.dismissed = false; st.since = Date.now(); fresh = true; }
        st.active = true;
        st.until = 0;
      } else if (st.active) {
        st.active = false;
        st.until = Date.now() + hold;
        clearTimeout(st.t);
        st.t = H.later(() => this.update(), hold + 50); // leválásnál törlődik
      }
      // ha bármilyen kamerakép látszik (kamera- / naplóablak, teljes képernyő, a nyitott szoba kamerái, ugyanez a másik
      // szinten, vagy a csengetés-ablak), egyik értesítés sem ugrik fel – addig rejtve, a kép bezárása után jöhet (ha még tart / hold)
      const mute = Math.max(mutedUntil(a.camera), st.dismissUntil || 0);
      if (st.dismissed && st.dismissUntil && mute <= Date.now()) st.dismissed = false;
      if (mute > Date.now() && st.muteT !== mute) { // a némítás végén újra eldől (ha még tart az észlelés, akkor feljön)
        clearTimeout(st.t2);
        st.muteT = mute;
        st.t2 = H.later(() => this.update(), Math.min(mute - Date.now() + 50, 2 ** 31 - 1));
      }
      const show = !st.dismissed && (mute <= Date.now() || st.alarmOpen) && !block && !seen.has(a.camera) && (st.active || Date.now() < st.until);
      if (!st.active && Date.now() >= st.until) { st.alarmOpen = false; st.what = null; }
      if (alarm) st.what = seesText({ alarms: sees.alarms }); // a hang elhallgatása után is ez marad az értesítésen
      if (show && !st.el) this._show(a, st);
      else if (!show && st.el) this._hide(a.camera);
      if (st.el) {
        st.watchStill?.();
        if (st.el.classList.contains("live") !== st.active) { st.el.classList.toggle("live", st.active); if (!fresh) this._sync(); }
        const wt = (st.active && seesText(sees)) || st.what || "Személy";
        st.el.classList.toggle("alarm", !!st.what);
        const we = st.el.querySelector(".ctwh");
        if (we.textContent !== wt) we.textContent = wt;
        if (st.card) st.card.hass = H.realHass() || h;
        // új észlelés egy még látszó („az imént”) értesítésű kamerán: azonnal ez kerül előre
        if (fresh) this._sync(st.el);
      }
    }
    H.syncPrecip();
  }

  // nyitva van-e kamerakép ezen a szinten (kamera- / naplóablak, teljes képernyő, kamerás szoba ablaka) – az értesítés nélkül
  isViewOpen() { const H = this._host, id = H.popups.openId(); return /^(cam|log):/.test(id || "") || H.camFs().isOpen() || !!(H.rooms() || []).find((r) => r.id === id)?.cams?.length; }

  // az eső / zápor / hó / havas eső és a villámlás áll, amíg kamerakép látszik: személyészlelés felugró ablaka,
  // kamera- vagy naplóablak, teljes képernyős kamerakép – ezen a szinten, vagy (a keret jelzi: _precipSuppressed) a másikon
  isBusy() { const H = this._host; return /^(cam|log):/.test(H.popups.openId() || "") || H.camFs().isOpen() || !!this._toasts?.querySelector(".ctst:not(.out)"); }

  _show(a, st) {
    const H = this._host;
    const el = document.createElement("div");
    el.className = "ctst live";
    el.dataset.cam = a.camera;
    el.innerHTML = `<div class="cth"><div class="cti"><ha-icon icon="mdi:cctv"></ha-icon></div>
      <div class="ctt"><b>${escapeHtml(a.name || a.camera)}</b><small><span class="ctwh">Személy</span></small></div><span class="ctn"></span>
      <div class="ctx" data-x="${a.camera}"><ha-icon icon="mdi:close"></ha-icon></div></div><div class="ctimg"></div>`;
    this._toasts.prepend(el);
    st.el = el;
    this._sync(el); // az új észlelés azonnal előre kerül
    const slot = /** @type {HTMLElement} */ (el.querySelector(".ctimg"));
    slot.style.aspectRatio = String(CAM_RATIO[a.camera] || 16 / 9); // ugyanaz a képarány, mint a kamera-popupban
    // azonnali pillanatkép (a Frigate legutóbbi képkockája a HA kameraproxyján át): rögtön van kép, amíg az élőkép a következő
    // kulcsképkockára vár; az élőkép első kockájánál elhalványul
    const pic = (H.hass().states[`camera.${a.frigate}`] || H.hass().states[a.camera])?.attributes.entity_picture;
    if (pic) {
      const ph = Object.assign(document.createElement("img"), { className: "camprev", alt: "", src: `${pic}${pic.includes("?") ? "&" : "?"}t=${Date.now()}` });
      slot.appendChild(ph);
      // csak az élőkép első valódi képkockájánál tűnik el (nem 15 mp után: ha nem jönne kép, fekete kép maradna)
      let timer = null;
      const gone = () => {
        timer = null;
        if (!ph.isConnected) return; // levett dashboardnál nem fut tovább; visszakerüléskor az update indítja újra (st.watchStill)
        if (st.card && camHasFrame(st.card)) { ph.classList.add("gone"); st.watchStill = null; setTimeout(() => ph.remove(), 400); }
        else timer = setTimeout(gone, 150);
      };
      st.watchStill = () => { if (!timer) timer = setTimeout(gone, 150); };
      st.watchStill();
    }
    // élőkép a Frigate go2rtc-jén át (house-camera, csak kép, MSE); ha nincs Frigate-kamera: a HA pillanatképe
    const houseCam = H.cams().createHouseCamera({ frigate: a.frigate }, null, { video: true, mode: "mse" }); // csak MSE (nincs mikrofon, azonnal van kép)
    if (houseCam || hasCardHelpers()) {
      (houseCam ? Promise.resolve(null) : cardHelpers()).then((helpers) => {
        if (st.el !== el || (!houseCam && !helpers)) return;
        const card = houseCam || createCard(helpers, { type: "picture-entity", entity: a.camera, camera_view: "auto",
          show_name: false, show_state: false, tap_action: { action: "none" }, hold_action: { action: "none" }, double_tap_action: { action: "none" } });
        card.hass = H.realHass() || H.hass();
        st.slot = slot;
        st.card = card;
        // csak az elöl lévő (és a soron következő) értesítés élőképe fut – a többié félre van téve (_syncStreams)
        if (el.classList.contains("cur") || st.warm) slot.appendChild(card);
        // a valódi képarány a megjött képből; elmentve a kamera-popup is ezt használja
        let tries = 0;
        const poll = () => {
          if (st.card !== card || ++tries > 40) return;
          const sz = camSize(card.shadowRoot || card) || camSize(card);
          if (!sz || !sz[1]) { setTimeout(poll, 400); return; }
          saveCamRatio(a.camera, sz[0] / sz[1]);
          slot.style.aspectRatio = `${sz[0]} / ${sz[1]}`;
          this.anchor();
        };
        setTimeout(poll, 300);
      });
    } else slot.innerHTML = `<div class="camph"><ha-icon icon="mdi:cctv"></ha-icon><span>${escapeHtml(a.name || a.camera)}</span><small>élőkép a dashboardon</small></div>`;
    H.emit("house-view-update"); // a keret átrendezi a rétegeket
  }

  // ✕: ez a kamera cam_alert_mute mp-ig nem ugrik fel (új észleléskor sem); a kamerajelölő továbbra is jelzi az észlelést
  _mute(cam) {
    const sec = +(this._host.config().cam_alert_mute ?? 180);
    if (!(sec > 0)) return;
    const now = Date.now(), m = readMutes();
    for (const k of Object.keys(m)) if (!(m[k] > now)) delete m[k];
    m[cam] = now + sec * 1000;
    try { localStorage.setItem(MUTE_KEY, JSON.stringify(m)); } catch { /* privát mód: az aktuális nézetben őrizzük */ }
    return m[cam];
  }

  _hide(cam) {
    const st = this._states[cam];
    if (!st?.el) return;
    const el = st.el;
    st.el = null;
    st.card = null;
    st.watchStill = null;
    st.warm = false;
    el.classList.add("out");
    el.classList.remove("cur");
    setTimeout(() => { el.remove(); this.anchor(); }, 450);
    this._sync();
    this._host.syncPrecip();
    this._host.emit("house-view-update"); // a keret visszarendezi a rétegeket
  }

  // kamerajelölő hosszan nyomva: kis pillanatkép a jelölő fölött, elengedéskor eltűnik (koppintás: a szokásos kamera-popup)
  bindPeek(d, c) {
    const H = this._host;
    let t = null, box = null;
    const end = () => {
      clearTimeout(t);
      t = null;
      box?.remove();
      box = null;
    };
    d.addEventListener("pointerdown", (ev) => {
      d._swallowClick = false; // új mozdulat – az előző pillanatkép kattintás-elnyelése törlődik (stage.js)
      const x0 = ev.clientX, y0 = ev.clientY;
      const mv = (e) => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 10) end(); };
      const up = () => { end(); for (const k of ["pointerup", "pointercancel", "pointerleave"]) d.removeEventListener(k, up); d.removeEventListener("pointermove", mv); };
      for (const k of ["pointerup", "pointercancel", "pointerleave"]) d.addEventListener(k, up);
      d.addEventListener("pointermove", mv);
      clearTimeout(t);
      t = setTimeout(() => {
        d._swallowClick = true; // a felengedéskor jövő kattintás nem nyit ablakot
        navigator.vibrate?.(15);
        box = document.createElement("div");
        box.className = "cprev";
        // a pötty helye a translate-ből (marker-position.js markerXY) – a left / top nem a hely
        const [bx, by] = markerXY(d);
        box.style.left = `${bx.toFixed(1)}px`;
        box.style.top = `${by.toFixed(1)}px`;
        box.innerHTML = `<div class="img"><ha-icon icon="mdi:cctv"></ha-icon></div><div class="cap"><b>${escapeHtml(c.name)}</b><span>pillanatkép</span></div>`;
        H.overlay().appendChild(box);
        // a képernyő (és a kártya) szélén ne lógjon ki – a vízszintes hely a szélekhez szorítva, mint a felugró ablakoknál;
        // a kis nyíl továbbra is a pöttyre mutat (--ax). Eddig a pötty fölött középen nyílt: a Hátsó kameránál 145, a Kaputelefonnál 114 px lógott ki
        {
          const ov = H.overlay().getBoundingClientRect(), pl = H.popups.layer()?.getBoundingClientRect() || ov, dr = d.getBoundingClientRect(), bw = box.offsetWidth, m = 8;
          const x = dr.left + dr.width / 2, lo = Math.max(0, pl.left) + m + bw / 2, hi = Math.min(innerWidth, pl.right) - m - bw / 2;
          const cx = hi >= lo ? Math.max(lo, Math.min(x, hi)) : x;
          box.style.left = `${(cx - ov.left).toFixed(1)}px`;
          box.style.setProperty("--ax", `${Math.max(16, Math.min(bw - 16, bw / 2 + x - cx)).toFixed(1)}px`);
        }
        const b = box;
        cardHelpers().then((helpers) => {
          if (!helpers) return;
          if (box !== b) return;
          const el = createCard(helpers, { type: "picture-entity", entity: c.camera, camera_view: "auto", show_name: false, show_state: false,
            tap_action: { action: "none" }, hold_action: { action: "none" }, double_tap_action: { action: "none" } });
          el.hass = H.realHass() || H.hass();
          b.querySelector(".img").replaceChildren(el);
        });
      }, 450);
    });
    d.addEventListener("contextmenu", (ev) => ev.preventDefault());
  }

  // a kamerapötty észlelés-felirata („Személy”, „Autó” …) arra az oldalra kerül (.lft: balra), ahol nem takar más jelölőt
  // (szobajelölő az állapotgyűrűjével és a hőmérséklet-címkéjével, másik kamerapötty), és nem lóg ki a képből. Eddig a régi 2D-s x-koordinátából
  // dőlt el (stage.js: c.x > 80), így az Első kamera felirata az Előszoba jelölőjére lógott. A vetített helyekből számol (a _spreadMarkers hívja,
  // minden elhelyezéskor, akkor is, ha a felirat épp nem látszik); DOM-méretet nem olvas (képkockánként nincs kényszerített elrendezés): a felirat
  // szélessége a szövegéből becsülve. Ha a két oldal egyformán jó, marad a mostani.
  placeLabels(W, H) {
    const host = this._host, dots = /** @type {any[]} */ (Object.values(host.cameraDots() || {})).filter((d) => d._pos);
    if (!dots.length || !W || !H) return;
    const k = host.compact() ? 0.84 : 1;
    const at = (e) => [(e._pos[0] / 100) * W + (e._spreadOffset?.[0] || 0) + (e._edgeOffsetX || 0), (e._pos[1] / 100) * H + (e._spreadOffset?.[1] || 0)];
    // a fal mögötti (rejtett) kültéri jelölő nem akadály; a hőfokcímke a tényleges helyén (t._box: _placeMarkerLabels, markers.js)
    const shown = (e) => e.style.visibility !== "hidden" && !e.classList.contains("under") && !e.classList.contains("rcon") && !e.classList.contains("occ");
    const circles = [], rects = []; // akadályok: kör [x, y, r, elem], téglalap [x0, y0, x1, y1]
    for (const m of /** @type {any[]} */ (Object.values(host.marks() || {}))) {
      if (!m._pos || !shown(m)) continue;
      const [x, y] = at(m);
      circles.push([x, y, 28 * k, m]); // a jelölő állapotgyűrűje (56 px)
      const t = m.querySelector(".tmp");
      if (t && !t.hidden && t.textContent) { const w = (12 + 8 * t.textContent.length) * k, x1 = t.classList.contains("end") ? x + 18 * k : x + w / 2; rects.push(t._box || [x1 - w, y + 26 * k, x1, y + 48 * k]); }
    }
    for (const d of dots) if (shown(d)) circles.push([...at(d), 20 * k, d]);
    for (const d of dots) {
      const [x, y] = at(d), r = 19 * k, gap = 6 * k, lh = 23 * k;
      const lw = (34 + 7 * (d.querySelector(".lbl")?.textContent.length || 7)) * k, y0 = y - lh / 2, y1 = y + lh / 2;
      const cost = (x0) => {
        const x1 = x0 + lw;
        let c = (x0 < 0 ? 10 - x0 : 0) + (x1 > W ? 10 + x1 - W : 0) + (y0 < 0 || y1 > H ? 10 : 0);
        for (const [cx, cy, cr, el] of circles) {
          if (el === d) continue;
          const dx = Math.max(x0 - cx, 0, cx - x1), dy = Math.max(y0 - cy, 0, cy - y1), dd = Math.hypot(dx, dy);
          if (dd < cr) c += 10 + cr - dd;
        }
        for (const [a0, b0, a1, b1] of rects) {
          const ow = Math.min(x1, a1) - Math.max(x0, a0), oh = Math.min(y1, b1) - Math.max(y0, b0);
          if (ow > 0 && oh > 0) c += 10 + Math.min(ow, oh);
        }
        return c;
      };
      const right = cost(x + r + gap), left = cost(x - r - gap - lw);
      if (left !== right) d.classList.toggle("lft", left < right);
    }
  }

  // a személyészlelés értesítése a kamerája fölé kerül, ha a kamera ezen a szinten van (különben a jobb alsó sarokban marad)
  anchor() {
    const H = this._host, ct = this._toasts;
    if (!ct) return;
    const cur = ct.querySelector(".ctst.cur");
    // az utolsó értesítés eltűnésekor a záró animáció a kamera fölött fusson le (ne ugorjon vissza a jobb alsó sarokba)
    if (!cur && ct.classList.contains("anch") && ct.querySelector(".ctst.out")) { ct.classList.add("nocur"); return; }
    ct.classList.remove("nocur");
    const c = cur && (CAMS[H.floor()] || []).find((x) => x.camera === /** @type {HTMLElement} */ (cur).dataset.cam);
    const d = c && H.cameraDots()?.[c.id];
    const wrap = H.wrap();
    if (!d || !wrap || !d.offsetWidth) {
      ct.style.transition = "none"; // vissza a sarokba: azonnal (ekkor már nincs látható értesítés, vagy másik szinten van a kamera)
      ct.classList.remove("anch");
      ct.style.left = ct.style.bottom = ct.style.width = "";
      void ct.offsetWidth;
      ct.style.transition = "";
      return;
    }
    // első odahelyezéskor ne ússzon a jobb alsó sarokból a kamera fölé (az átúszás csak két kamera között kell)
    const fresh = !ct.classList.contains("anch");
    if (fresh) ct.style.transition = "none";
    ct.classList.add("anch");
    const W = wrap.getBoundingClientRect(), r = d.getBoundingClientRect();
    // képméret mint a kamera-popupban ((képmagasság − keretek) × képarány), de elférjen a kamera fölött és a kártyában
    const ratio = CAM_RATIO[/** @type {HTMLElement} */ (cur).dataset.cam] || 16 / 9, pad = 24, head = 50;
    const OH = H.popups.layer()?.clientHeight || W.height;
    // legfeljebb 480 px széles kép – a teljes képernyős Nappalin különben szinte a fél képernyőt eltakarta; 640 px
    const imgW = Math.min(640, (OH - 90) * ratio, W.width - 16 - pad, (r.top - W.top - 12 - 8 - head - pad) * ratio);
    let w = Math.max(240, Math.round(imgW + pad));
    const x = r.left + r.width / 2 - W.left;
    let left = Math.max(8, Math.min(x - w / 2, W.width - w - 8));
    // ne lógjon az infó-oszlopba (PC-n a kamera fölött középre téve az oszlop felét takarta, miközben balra bőven volt hely):
    // az oszlop elé tolódik (a kamera felőli oldalra), ha ott sem fér el, keskenyebb lesz (legalább 240 px)
    const y1 = r.top - W.top - 12, y0 = y1 - (head + pad + (w - pad) / ratio);
    for (const K of H.keepClearBoxes(W)) {
      if (!(left < K.x1 + 8 && left + w > K.x0 - 8 && y0 < K.y1 + 8 && y1 > K.y0 - 8)) continue;
      if (K.x0 > x) { if (K.x0 - 16 - w >= 0) left = K.x0 - 8 - w; else if (K.x0 - 16 >= 240) { w = Math.round(K.x0 - 16); left = 8; } }
      else if (K.x1 < x) { if (K.x1 + 16 + w <= W.width) left = K.x1 + 8; else if (W.width - K.x1 - 16 >= 240) { w = Math.round(W.width - K.x1 - 16); left = K.x1 + 8; } }
    }
    ct.style.width = `${w}px`;
    ct.style.left = `${left}px`;
    ct.style.bottom = `${W.bottom - r.top + 12}px`;
    ct.style.setProperty("--ax", `${x - left}px`);
    if (fresh) { void ct.offsetWidth; ct.style.transition = ""; }
  }

  // több értesítés: egyszerre egy látszik (.cur), cam_alert_rotate mp-enként a következő jön; számláló a fejlécben
  _sync(focus) {
    const H = this._host;
    if (!this._toasts) return;
    const list = [...this._toasts.children].filter((x) => !x.classList.contains("out"));
    const live = list.filter((x) => x.classList.contains("live"));
    const cur = focus || list.find((x) => x.classList.contains("cur")) || live[0] || list[0];
    // számláló és váltakozás csak a friss („most”) észlelések között; ha mind véget ért, a legutóbbi marad, nem váltakoznak
    list.forEach((x) => {
      x.classList.toggle("cur", x === cur);
      const i = live.indexOf(x);
      x.querySelector(".ctn").textContent = live.length > 1 && i >= 0 ? `${i + 1}/${live.length}` : "";
    });
    this.anchor(); // azonnal, hogy már az első képkocka az ikonból nőjön ki
    requestAnimationFrame(() => this.anchor());
    clearTimeout(this._toastTimer);
    clearTimeout(this._warmTimer);
    this._syncStreams(null);
    if (live.length > 1 || (live.length && cur && !cur.classList.contains("live"))) {
      const rot = (H.config().cam_alert_rotate ?? 8) * 1000;
      const nextOf = () => {
        const lv = [...this._toasts.children].filter((x) => !x.classList.contains("out") && x.classList.contains("live"));
        return lv.length ? lv[(lv.findIndex((x) => x.classList.contains("cur")) + 1) % lv.length] : null;
      };
      // a következő értesítés élőképe WARM_MS-mal a váltás előtt indul, így váltáskor már mozog (nem a pillanatkép látszik)
      this._warmTimer = H.later(() => this._syncStreams(nextOf()), Math.max(0, rot - WARM_MS));
      this._toastTimer = H.later(() => { // leválásnál törlődik
        const n = nextOf();
        if (n) this._sync(n);
      }, rot);
    }
  }

  // több értesítésnél egyszerre egy látszik, ezért nem fut mindegyik élőképe (az átlátszó, hátul lévőké sem: letöltés + dekódolás
  // a tableten). Csak az elöl lévőé (.cur) és a soron következőé (warm, WARM_MS-mal a váltás előtt) fut; a többié félre van téve: a
  // house-camera kikerül a DOM-ból (a video-rtc ilyenkor bontja a kapcsolatot; 5 mp-en belüli visszatételnél a régit használja tovább), a
  // helyén a kamera legutóbbi pillanatképe látszik. Egyetlen értesítésnél semmi nem változik.
  _syncStreams(warmEl) {
    const H = this._host, h = H.hass();
    for (const st of /** @type {any[]} */ (Object.values(this._states))) {
      if (!st.el) continue;
      st.warm = !!warmEl && st.el === warmEl;
      if (!st.card || !st.slot) continue;
      const want = st.el.classList.contains("cur") || st.warm, on = st.card.parentNode === st.slot;
      if (want && !on) st.slot.appendChild(st.card);
      else if (!want && on) {
        const a = (H.config().cam_alerts || []).find((x) => x.camera === st.el.dataset.cam);
        const pic = a && (h?.states[`camera.${a.frigate}`] || h?.states[a.camera])?.attributes.entity_picture;
        if (pic) st.slot.style.background = `url("${pic}${pic.includes("?") ? "&" : "?"}t=${Date.now()}") center / cover no-repeat`;
        st.card.remove();
      }
    }
  }
}
