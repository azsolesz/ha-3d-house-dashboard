// A kamera felugró ablaka (house-3d-view): élőkép (HD / 4K), irányítás, napló gomb; az ablak a kép valódi arányához igazodik.
import { camHasFrame } from "../camera/camera-controls.js";
import { CAM_RATIO, ptzPad, camUp, camSize, saveCamRatio } from "../common/data.js";
import { hasCardHelpers, cardHelpers, createCard, cameraView } from "../common/ha-compat.js";
import { ptzOpen, setPtzOpen } from "./cameras.js";

// Önálló rész: a házzal a host felületen beszél (house-view.js _camPop: a közös alap, a felugró ablakok kezelője, a kamerák
// közös segédei, a kameranapló és a teljes képernyő). Nyilvános: render.
/**
 * @typedef {import("./kits.js").BaseKit & { popups: import("./kits.js").PopupKit, realHass: () => any, cams: () => import("./cameras.js").CameraKit,
 *   camLog: () => import("./camera-log.js").CameraLog, camFs: () => import("./camera-fullscreen.js").CameraFullscreen }} CameraPopupHost
 */
export class CameraPopup {
  /** @param {CameraPopupHost} host */
  constructor(host) { this._host = host; }

  // kamera felugró ablak: élőkép + PTZ (nyomva tartva mozog, elengedve megáll) + alaphelyzet
  render(c) {
    const H = this._host, P = H.popups, layer = P.layer(), cams = H.cams();
    let p = /** @type {any} */ (layer.querySelector(".pop:not(.out)"));
    const h = H.hass(), key = `cam:${c.id}`;
    if (!p || p.dataset.r !== key) {
      const mf = P.morphOut(p, `log:${c.id}`, -1); // a naplóból vissza: lapozás balra
      p = /** @type {any} */ (document.createElement("div"));
      p._morph = mf;
      p.className = "pop campop";
      p.dataset.r = key;
      const btn = (cls, icon, attrs, title) => `<div class="pb ${cls}" ${attrs} title="${title}"><ha-icon icon="${icon}"></ha-icon></div>`;
      const wide = layer.clientWidth >= 600, narrow = layer.clientWidth < 480;
      p.classList.toggle("wide", wide);
      p.classList.toggle("narrow", narrow);
      // telefonon az Irányítás alapból zárva (csak ha ott kifejezetten bekapcsolták), hogy ne takarja a képet
      const ptzOn = ptzOpen(narrow);
      // széles helyen akkora, amekkora kifér: az élőkép a kártya magasságát tölti ki, mellette az irányítás. a képarány
      // a kamera tényleges képéből jön (lásd _fit), addig 16:9
      p._fitWidth = (ratio) => {
        if (!wide) return;
        const OW = layer.clientWidth, OH = layer.clientHeight;
        const imgW = (OH - 12 - 24 - 54) * ratio * 0.8; // magasság - margó - padding - fejléc és köz; 20 %-kal kisebb
        // legfeljebb az infó-oszlop előtti sáv szélessége (széles keret, pl. 1366 × 768; az ablak oda tolódik: _avoidKeepClear)
        const fw = P.freeWidth() - 12;
        p.style.width = `${Math.round(Math.min((OW - 12) * 0.8, imgW + 24, fw >= 480 ? fw : Infinity))}px`; // az irányítás a képen van
      };
      p._fitWidth(CAM_RATIO[c.camera] || CAM_RATIO[c.hq] || 16 / 9); // a HD-val nyílik (lásd mountCam lent)
      // HD/4K a fejléc közepén; a képen bal fent a teljes képernyő, bal lent a Napló, jobb lent egy kis
      // üveglapon Hang / Beszéd / Irányítás; a PTZ-rács a csoport fölött nyílik, ha az Irányítás be van kapcsolva
      const ctl = `<div class="cctl">${cams.controlsHtml(c, "ccb", false)}` +
        cams.extrasHtml(c) + // reflektor + sziréna, külön gomb mögött
        (c.ptz ? `<button class="ccb ptzb${ptzOn ? " on" : ""}" data-ptzt title="Irányítás"><ha-icon icon="mdi:arrow-all"></ha-icon></button>` : "") + `</div>`;
      // a fejléc közepén: Napló és HD/4K (egy csoportban, egyenletesen)
      const hmid = `<div class="hmid">` +
        (c.frigate && H.camLog().config() ? `<button class="lgb2" data-log title="Napló: mi történt"><ha-icon icon="mdi:timeline-clock-outline"></ha-icon><span>Napló</span></button>` : "") +
        // csúszó lencsés választó (gombok + lencse, segLens); alapból a HD kijelölt
        (c.hq ? `<div class="hq seg" data-seg="hq" title="Képminőség" style="--n:2;--i:0"><button class="on" data-q="hd">HD</button><button data-q="4k">4K</button>${P.SEG_LENS}</div>` : "") + `</div>`;
      p.innerHTML = `<div class="hd">${P.headerHtml({ icon: "mdi:cctv", name: c.name }).replace('<div class="x"', `${hmid}<div class="x"`)}</div><div class="camrow">` +
        `<section class="sec cm camview"><div class="slot cam" data-k="cam"></div>` +
        `<div class="fsb" data-fs title="Teljes képernyő"><ha-icon icon="mdi:fullscreen"></ha-icon></div>` +
        ctl +
        (c.ptz ? `<div class="ptzo${ptzOn ? " on" : ""}">${ptzPad(c, btn)}</div>` : "") +
        `</section></div>`; // a dizájnkerettel, de felirat nélkül, hogy minél nagyobb legyen
      p.querySelectorAll(".sec").forEach((s, i) => s.style.setProperty("--i", String(i)));
      p.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (ev.target.closest("[data-close]")) { P.open(null); return; }
        // a teljes képernyő mindig 4K-val nyílik – a HD-n álló ablak előbb 4K-ra vált (a futó HD-kép addig a teljes
        // képernyőn marad, a 4K az első képkockájánál veszi át: _moveToFullscreen), bezáráskor az ablak visszaáll HD-ra. A teljes képernyő HD | 4K
        // váltója megmarad (kézzel lehet HD-ra váltani)
        if (ev.target.closest("[data-fs]")) {
          const sl = p.querySelector(".slot"), toHq = !!c.hq && sl._entity !== c.hq;
          if (toHq) setQ("4k"); // előbb: így a teljes képernyő választója is 4K-n indul (a slot._entity már a 4K-é)
          H.camFs().open(c, sl, setQ, toHq ? () => { if (p.isConnected && sl._entity !== c.camera) setQ("hd"); } : null);
          return;
        }
        if (ev.target.closest("[data-log]")) { P.open(`log:${c.id}`); return; }
        if (cams.extrasClick(p, c, ev)) return;
        if (ev.target.closest("[data-ptzt]")) {
          const o = p.querySelector(".ptzo"), on = o.classList.toggle("on");
          p.querySelector(".ccb.ptzb")?.classList.toggle("on", on);
          setPtzOpen(on);
        }
      });
      if (c.ptz) cams.bindPtz(p, c);
      const hsEl = p.querySelector(".hs"), setHs = (t, err) => { p._statusText = t; hsEl.textContent = t; hsEl.classList.toggle("err", !!err); };
      p._syncControls = cams.bindControls(p.querySelector(".cctl"), () => p.querySelector(".slot")._card, setHs, p);
      layer.appendChild(p); // kamerakép: nem zár be magától
      p._estimatedHeight = wide ? 60 + 340 : 60 + 250;
      const slot = p.querySelector(".slot");
      // élőkép: alapból a folyékony (HD) lencse (a kézzel nyitott ablak HD-val nyílik – a tabletnek könnyebb),
      // a 4K gombbal a tiszta lencse; a teljes képernyő mindig 4K (lásd [data-fs] fent)
      const mountCam = (e) => {
        slot._entity = e;
        // ismert arány: azonnal ehhez igazodik, nem kell megvárni a képet
        if (CAM_RATIO[e]) {
          slot._ratio = CAM_RATIO[e];
          slot.style.aspectRatio = String(CAM_RATIO[e]);
          p._fitWidth?.(CAM_RATIO[e]);
        }
        const houseCam = cams.createHouseCamera(c, e, { sound: cams.soundOn(), mode: "mse" }); // MSE-vel indul (gyorsabb kép), Beszédre WebRTC
        if (!houseCam && !hasCardHelpers()) { slot.innerHTML = cams.fallbackHtml(e); return; }
        // a naplóból jövet a kamerakártya csak az átmenet után indul (a képkeret mérete már most beáll), hogy ne akadjon
        const wait = p._morph ? new Promise((r) => setTimeout(r, 400)) : Promise.resolve();
        wait.then(() => (houseCam ? null : cardHelpers())).then((helpers) => {
          // a teljes képernyő minőségváltója az ablak nélkül is működik (ha az ablak közben bezárult, a kártya egyenesen a teljes
          // képernyőre kerül – camera-fullscreen.js moveTo)
          if ((!p.isConnected && !slot._fullscreenView) || slot._entity !== e || (!houseCam && !helpers)) return;
          // élőkép nélküli kameránál állókép
          const el = houseCam || createCard(helpers, { type: "picture-entity", entity: e, camera_view: cameraView(H.realHass() || H.hass(), e),
            show_name: false, show_state: false, tap_action: { action: "none" }, hold_action: { action: "none" }, double_tap_action: { action: "none" } });
          el.hass = H.realHass() || H.hass();
          if (el.prepareTalk && c.talk !== false) el.prepareTalk(); // próba: a beszéd-csatorna előre felépül, a gomb csak a sávot cseréli
          p._syncControls?.();
          // a kamerakártya mindig a felugró ablakban indul (a teljes képernyőn létrehozott új kártya fekete marad);
          // teljes képernyőn, amint jön a kép, átkerül oda – addig a régi minőség látszik
          slot.replaceChildren(el);
          slot._card = el;
          // amíg az élőkép elindul: a HA legutóbbi pillanatképe fölötte (ne fekete keret látsszon)
          const pic = (H.hass().states[c.camera] || H.hass().states[e])?.attributes.entity_picture; // a HD lencséé: kisebb, gyorsabban jön
          if (pic) {
            const ph = Object.assign(document.createElement("img"), { className: "camprev", alt: "", src: pic });
            slot.appendChild(ph);
            // csak az első valódi képkockánál tűnik el (nem 15 mp után: ha nem jönne kép, üres / fekete keret maradna)
            const gone = () => {
              if (slot._card !== el || !ph.isConnected) { ph.remove(); return; }
              if (camHasFrame(el)) ph.remove();
              else setTimeout(gone, 200);
            };
            setTimeout(gone, 200);
          }
          H.camFs().moveTo(slot, el);
          if (!p.isConnected) return; // bezárt ablak: csak a teljes képernyő kapja meg
          requestAnimationFrame(() => P.place(p, c));
          this._fit(p, c, slot, el);
        });
      };
      mountCam(c.camera); // megnyitáskor a HD (folyékony lencse), a 4K gombbal a tiszta
      const setQ = (q) => {
        p.querySelectorAll(".hq [data-q]").forEach((x) => x.classList.toggle("on", x.dataset.q === q));
        P.segLens(p.querySelector(".hd")); // a lencse a koppintáskor átúszik (a kép csak utána cserélődik)
        mountCam(q === "4k" ? c.hq : c.camera);
      };
      P.segLens(p.querySelector(".hd")); // a kiinduló állapot (HD) – ehhez képest mozog a lencse
      p.querySelector(".hq")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const q = ev.target.closest("[data-q]");
        if (!q || q.classList.contains("on")) return;
        setQ(q.dataset.q);
      });
    }
    const up = camUp(h, c);
    p.querySelector(".hs").textContent = up ? (p._statusText || "kapcsolódás…") : "nem elérhető";
    p.querySelector(".ri").classList.toggle("lit", false);
    const slot = p.querySelector(".slot");
    if (slot._card) slot._card.hass = H.realHass() || h;
    p._syncControls?.();
    cams.syncExtras(p, c); // a reflektor / sziréna gombjai a valódi állapotot mutatják (a h.states olvasása miatt váltáskor újrarajzol)
    H.camFs().current()?.sync?.();
    P.place(p, c);
    if (p._morph) { P.morphIn(p, p._morph); p._morph = null; }
  }

  // a kamera ablaka a kép tényleges arányához igazodik (pl. a kaputelefon 4:3): megvárjuk, hogy a kártyában megjelenjen
  // a videó / kép, kiolvassuk a méretét, és ehhez állítjuk a képkeret arányát és az ablak szélességét
  _fit(p, c, slot, el) {
    const find = camSize;
    let tries = 0;
    const poll = () => {
      if (!p.isConnected || slot._card !== el || ++tries > 40) return;
      const sz = find(el.shadowRoot || el) || find(el);
      if (!sz || !sz[1]) { setTimeout(poll, 400); return; }
      const ratio = sz[0] / sz[1];
      saveCamRatio(slot._entity, ratio);
      if (Math.abs((slot._ratio || 16 / 9) - ratio) > 0.02) {
        slot._ratio = ratio;
        slot.style.aspectRatio = `${sz[0]} / ${sz[1]}`;
        p._fitWidth?.(ratio);
        requestAnimationFrame(() => this._host.popups.place(p, c));
      }
    };
    setTimeout(poll, 300);
  }
}
