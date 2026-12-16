// Teljes képernyős kamerakép (house-3d-view): a futó kamerakártya átkerül nagyba (document.body, saját shadowRoot), bezáráskor vissza.
import { bindTapFx, camHasFrame } from "../camera/camera-controls.js";
import { camStream, ptzPad, CAMS } from "../common/data.js";
import { cardHelpers, createCard, cameraView } from "../common/ha-compat.js";
import { FULLSCREEN_CSS, TAP_FX_SELECTOR } from "./styles.js";
import { adoptSharedStyles } from "../common/design.js";
import { lens } from "../common/animations.js";
import { ptzOpen, setPtzOpen } from "./cameras.js";

// Önálló rész: a saját állapota a nyitott teljes képernyős nézet; a házzal a host felületen beszél (house-view.js _camFs).
// Nyilvános: open, popupFullscreen, moveTo, current, isOpen, close.
/**
 * @typedef {Pick<import("./kits.js").BaseKit, "hass" | "config" | "floor"> & { realHass: () => any, cams: () => import("./cameras.js").CameraKit,
 *   alertsChanged: () => void, segLens: string }} CameraFullscreenHost
 */
export class CameraFullscreen {
  /** @param {CameraFullscreenHost} host */
  constructor(host) {
    this._host = host;
    this._fs = null; // a nyitott nézet: { cam, sync, close }
  }

  // a nyitott nézet (cam: a kamera entitása, sync: a reflektor / sziréna gombjai) vagy null
  current() { return this._fs; }
  isOpen() { return !!this._fs; }
  close() { this._fs?.close(); }

  // a felugró ablakban elindított kamerakártya átkerül a teljes képernyős nézetbe, amint jön a kép (max. 10 mp)
  // ha a felugró ablak közben bezárult (a kártya egy lapon kívüli helyen van, ott nem indulna el), azonnal átkerül – így a
  // teljes képernyő HD / 4K váltója az ablak nélkül is működik; „jön a kép” =
  // valódi képkocka (camHasFrame)
  moveTo(slot, el) {
    if (!slot._fullscreenView) return;
    const t0 = Date.now();
    const wait = () => {
      if (slot._card !== el || !slot._fullscreenView) return; // közben újra váltott vagy bezárta
      if (camHasFrame(el) || !slot.isConnected || Date.now() - t0 > 10000) {
        slot._fullscreenView.replaceChildren(el);
        // a felirat és a gombok az átkerült elem állapotát mutassák: a mód eseménye még a teljes képernyőn kívül futott le
        if (el.tagName === "HOUSE-CAMERA") el._emit("house-camera-mode", { mode: el.liveMode });
      } else setTimeout(wait, 300);
    };
    wait();
  }

  // a szoba felugró ablakának kamera-névtáblája koppintásra: teljes képernyő élőképpel (addig a pillanatkép látszik);
  // bezáráskor az élőkép leáll – a szobaablakban nincs kamerakép, csak névtábla
  popupFullscreen(slot) {
    const H = this._host, e = slot._entity;
    const name = H.cams().name(e); // a közös névtisztítóval
    this.open({ name, camera: e }, slot, null, () => { slot._card = null; slot.replaceChildren(); });
    const mount = (el) => {
      if (!slot._fullscreenView) return;
      slot.replaceChildren(el);
      slot._card = el;
      this.moveTo(slot, el);
    };
    // a modellen kívüli kamera nagy streamje (cam_streams big) a saját lejátszóval, MSE-vel indulva, mint a kameraablak; ha nincs: a HA kártyája
    const cam = H.cams().streamCamera(camStream(e, "big", H.config().cam_streams), { mode: "mse" });
    if (cam) { mount(cam); return; }
    cardHelpers().then((helpers) => {
      if (!helpers) return;
      // élőkép nélküli kameránál állókép
      const el = createCard(helpers, { type: "picture-entity", entity: e, camera_view: cameraView(H.realHass() || H.hass(), e),
        show_name: false, show_state: false, tap_action: { action: "none" }, hold_action: { action: "none" }, double_tap_action: { action: "none" } });
      el.hass = H.realHass() || H.hass();
      mount(el);
    });
  }

  // teljes képernyős élőkép: a felugró ablakban már futó kamerakártyát teszi át nagyba (új kártyát nem nyit), bezáráskor
  // visszakerül. A document.body-ba kerül, mert a kártya backdrop-filtere miatt a position: fixed ott nem az ablakhoz
  // igazodna. A HD | 4K váltó és a PTZ irányítás itt is megvan; bezárás: ✕, koppintás bárhova (az irányításon kívül) vagy Esc
  open(c, slot, setQ, onClose) {
    const H = this._host, cams = H.cams();
    this._fs?.close();
    const host = document.createElement("div");
    const sr = host.attachShadow({ mode: "open" });
    const q4k = slot._entity === c.hq, ptzOn = ptzOpen(innerWidth < 480);
    adoptSharedStyles(sr); // a nézet a kártyán kívül él (saját shadowRoot): az ikonbőr ide is kell
    sr.innerHTML = `<style>${FULLSCREEN_CSS}</style><div class="fs"><div class="v"></div>` +
      (c.ptz ? `<div class="pad${ptzOn ? " on" : ""}">${ptzPad(c, (cls, icon, attrs, title) =>
        `<div class="pb ${cls}" ${attrs} title="${title}"><ha-icon icon="${icon}"></ha-icon></div>`)}</div>` : "") +
      `<div class="cbar">${cams.controlsHtml(c, "ccb", false)}${cams.extrasHtml(c)}` +
      (c.ptz ? `<button class="ccb ptzb${ptzOn ? " on" : ""}" data-ptzt title="Irányítás"><ha-icon icon="mdi:arrow-all"></ha-icon></button>` : "") +
      `</div><div class="top">` +
      // csúszó lencsés választó, mint a kameraablakban (gombok + lencse; a mozgás a koppintáskor: lens())
      (c.hq ? `<div class="hq seg" style="--n:2;--i:${q4k ? 1 : 0}"><button data-q="hd"${q4k ? "" : ' class="on"'}>HD</button><button data-q="4k"${q4k ? ' class="on"' : ""}>4K</button>${H.segLens}</div>` : "") +
      `<div class="hs2"></div><div class="x" title="Bezárás"><ha-icon icon="mdi:fullscreen-exit"></ha-icon></div></div></div>`;
    const v = /** @type {HTMLElement} */ (sr.querySelector(".v"));
    bindTapFx(sr.querySelector(".fs"), TAP_FX_SELECTOR);
    // nem 16:9-es kamera (pl. a nappali tablet álló képe, Fully Kiosk): a keret a pillanatkép valódi arányát veszi fel, így nincs levágva
    const pic = H.hass()?.states[c.camera]?.attributes.entity_picture;
    // amíg az élőkép el nem indul, a pillanatkép látszik
    if (pic) v.style.background = `url("${pic}") center / contain no-repeat`;
    if (pic) {
      const im = new Image();
      im.onload = () => {
        const ar = im.naturalWidth / im.naturalHeight;
        if (!(ar > 0) || Math.abs(ar - 16 / 9) < 0.05) return;
        v.style.aspectRatio = `${im.naturalWidth} / ${im.naturalHeight}`;
        v.style.width = `min(100vw, calc(100vh * ${ar.toFixed(4)}))`;
      };
      im.src = pic;
    }
    // innentől a felugró ablak élőképe ide kerül (a minőségváltáskor újonnan létrejövő kártya is)
    slot._fullscreenView = v;
    if (slot._card) v.appendChild(slot._card);
    const key = (ev) => ev.key === "Escape" && fs.close();
    const fs = {
      cam: null,
      sync: () => cams.syncExtras(sr.querySelector(".fs"), c),
      close: () => {
        document.removeEventListener("keydown", key);
        if (slot._fullscreenView === v) slot._fullscreenView = null;
        if (slot._card && slot.isConnected) slot.replaceChildren(slot._card);
        host.remove();
        if (this._fs === fs) this._fs = null;
        onClose?.();
        H.alertsChanged(); // a kamera értesítése visszajöhet
      },
    };
    const fsEl = sr.querySelector(".fs");
    if (c.ptz) cams.bindPtz(fsEl, c);
    cams.syncExtras(fsEl, c);
    const hs2 = sr.querySelector(".hs2");
    cams.bindControls(sr.querySelector(".cbar"), () => slot._card, (t, err) => { hs2.textContent = t; hs2.classList.toggle("err", !!err); }, fsEl);
    { const el = /** @type {any} */ (slot._card), lbl = { webrtc: "WebRTC", mse: "MSE", hls: "HLS", mjpeg: "MJPEG" }; // a mostani állapot (az esemény már lezajlott)
      if (el?.tagName === "HOUSE-CAMERA" && el.liveMode) hs2.textContent = `élő · ${lbl[el.liveMode]}${el.talk ? " · beszéd" : ""}`;
      else if (el?.failed) { hs2.textContent = "nem sikerült kapcsolódni"; hs2.classList.add("err"); } }
    fsEl.addEventListener("click", (/** @type {any} */ ev) => {
      ev.stopPropagation();
      const pt = ev.target.closest("[data-ptzt]");
      if (cams.extrasClick(fsEl, c, ev)) return;
      if (pt) { const on = sr.querySelector(".pad")?.classList.toggle("on"); pt.classList.toggle("on", !!on); setPtzOpen(!!on); return; }
      if (ev.target.closest(".pad") || ev.target.closest(".cbar") || ev.target.closest(".hs2")) return; // irányítás, hang / beszéd: nem zár be
      const q = ev.target.closest("[data-q]");
      if (!q) { if (ev.target.closest(".x")) fs.close(); return; } // csak a bezáró ikon zár be – a képre koppintás nem
      if (q.classList.contains("on")) return;
      const qs = [...sr.querySelectorAll("[data-q]")], from = qs.findIndex((x) => x.classList.contains("on")), to = qs.indexOf(q);
      qs.forEach((x) => x.classList.toggle("on", x === q));
      const seg = q.closest(".seg"); // a lencse átúszik (a kép csak utána cserélődik)
      if (seg) { /** @type {HTMLElement} */ (seg).style.setProperty("--i", String(to)); lens(seg, from, to, 4); }
      setQ(q.dataset.q);
    });
    document.addEventListener("keydown", key);
    document.body.appendChild(host);
    fs.cam = (CAMS[H.floor()] || []).find((x) => x.camera === c.camera || x.hq === c.camera)?.camera || c.camera;
    this._fs = fs;
    H.alertsChanged(); // ennek a kamerának az értesítése addig rejtve
  }
}
