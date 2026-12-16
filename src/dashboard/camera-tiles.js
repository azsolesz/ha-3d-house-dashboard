// A három kültéri kamera élőképe csempéken a Kívül nézetben, a bal felső szabad helyen; koppintásra megnyílik a kamera ablaka.
import { CAMS, escapeHtml, frigateLive } from "../common/data.js";
import { cardHelpers, createCard } from "../common/ha-compat.js";

// Önálló rész: a saját állapota a csempék kártyái, az ürítés és a frissítés időzítője, a szabadon hagyandó terület számolója; a
// kerettel a host felületen beszél (house-dashboard.js _camTiles). Nyilvános: layout, drop, dispose.
/** @typedef {{ hass: () => any, frame: () => any, floors: () => any, pageOpen: () => boolean }} CameraTilesHost */
export class CameraTiles {
  /** @param {CameraTilesHost} host */
  constructor(host) { this._host = host; this._cards = {}; this._dropTimer = null; this._hassTimer = null; this._keepClearFn = null; }
  // a keret leválásakor a csempék frissítése leáll
  dispose() { clearInterval(this._hassTimer); this._hassTimer = null; }

  // ---- a három kültéri kamera a 3D Kívül nézetben: élőkép (Frigate go2rtc, mint a kameraablakban) ----
  layout(R) {
    this._syncKeepClear();
    const fr = this._host.frame();
    let box = fr.querySelector(".ct3box");
    if (!R) {
      if (box?.classList.contains("on")) { box.classList.remove("on"); clearTimeout(this._dropTimer); this._dropTimer = setTimeout(() => this.drop(), 30000); }
      clearInterval(this._hassTimer); this._hassTimer = null;
      this._sync(); // a rejtett csempék nem streamelnek
      return;
    }
    clearTimeout(this._dropTimer);
    const cams = CAMS.foldszint || [];
    if (!box) {
      box = document.createElement("div");
      box.className = "ct3box";
      box.innerHTML = cams.map((c) => `<div class="ct3" data-cam="${c.id}"><div class="sl"></div><span class="lb"><i></i>${escapeHtml(c.name)}</span></div>`).join("");
      box.addEventListener("click", (ev) => {
        const t = ev.target.closest(".ct3");
        const outsideView = this._host.floors().k3?.el;
        if (!t || !outsideView) return;
        ev.stopPropagation();
        outsideView.openPopup(`cam:${t.dataset.cam}`); // a kamera ablaka (élőkép, mozgatás, napló), mint a pöttyre koppintva
      });
      fr.appendChild(box);
    }
    // elrendezés: az első kamera nagyban felül, a másik kettő alatta egymás mellett (16:9), a szabad helyhez méretezve
    const g = 10, Wd = R.x1 - R.x0, Hd = R.y1 - R.y0;
    let w = Wd, bh = (w * 9) / 16, sw = (w - g) / 2, sh = (sw * 9) / 16;
    const k = Math.min(1, Hd / (bh + g + sh)); w *= k; bh *= k; sw = (w - g) / 2; sh = (sw * 9) / 16;
    const x0 = R.x0 + (Wd - w) / 2, y0 = R.y0 + (Hd - (bh + g + sh)) / 2;
    Object.assign(box.style, { left: `${x0}px`, top: `${y0}px`, width: `${w}px`, height: `${bh + g + sh}px` });
    [...box.children].forEach((t, i) => {
      const r = i === 0 ? [0, 0, w, bh] : [(i - 1) * (sw + g), bh + g, sw, sh];
      Object.assign(t.style, { left: `${r[0]}px`, top: `${r[1]}px`, width: `${r[2]}px`, height: `${r[3]}px` });
    });
    box.classList.add("on");
    this._fill();
    this._sync();
    // 2 mp-enként: a csempék hass-a, és a láthatóságuk újraellenőrzése (a Több oldal, a teljes képernyős kamera nyílása / zárulása)
    if (!this._hassTimer) this._hassTimer = setInterval(() => { this._sync(); for (const c of Object.values(this._cards || {})) if (c.card) c.card.hass = this._host.hass(); }, 2000);
  }

  // a csempék élőképe a saját house-camera elemmel (csak kép, MSE, a Frigate go2rtc-jén át – mint az értesítésé: a Frigate
  // restreamjét kéri, a kamerákhoz nem nyit új kapcsolatot, ~0,5–1 mp alatt indul). Eddig az advanced-camera-card kellett volna hozzá, ami
  // élőben nincs telepítve, így mindig a HA saját élőképe (picture-entity) indult: kameránként egy újabb kapcsolat a kamerához, több mp-es indulás.
  // A régi út (advanced-camera-card, picture-entity) csak tartalék, ha nincs Frigate-kamera entitás vagy house-camera elem. Amíg nincs kép, a kamera
  // legutóbbi pillanatképe látszik a csempén.
  async _fill() {
    const box = this._host.frame()?.querySelector(".ct3box"), h = this._host.hass();
    if (!box || !h) return;
    const tiles = (this._cards ||= {}), view = this._host.floors()?.k3?.el;
    let helpers;
    // mindig élőkép (a képernyővédős pillanatkép-mód a forgatással együtt kikerült)
    for (const c of CAMS.foldszint || []) {
      const t = box.querySelector(`.ct3[data-cam="${c.id}"]`);
      if (!t || tiles[c.id]) continue;
      let card = view?.createCameraElement?.(c, null, { video: true, mode: "mse" });
      if (!card) {
        helpers ??= await cardHelpers();
        if (!helpers || !box.isConnected || this._cards !== tiles || tiles[c.id]) break;
        const cfg = frigateLive(h, c, c.camera) || { type: "picture-entity", entity: c.camera, camera_view: "live",
          show_name: false, show_state: false, tap_action: { action: "none" }, hold_action: { action: "none" }, double_tap_action: { action: "none" } };
        card = createCard(helpers, cfg, h);
        card.hass = h;
      }
      const slot = t.querySelector(".sl"), pic = (h.states[`camera.${c.frigate}`] || h.states[c.camera])?.attributes.entity_picture;
      if (pic && card.tagName === "HOUSE-CAMERA") slot.style.background = `url("${pic}") center / cover no-repeat`;
      slot.replaceChildren();
      tiles[c.id] = { card, slot, camera: c.camera };
    }
    this._sync();
  }

  // a csempék csak látható állapotban streamelnek – rejtett csempedoboznál (a Kívül nézetből kilépve a 30 mp-es ürítésig), a Több
  // oldal, a teljes képernyős kamera alatt és képernyővédő-alvásban az élőkép-elemek lekerülnek a lapról (a house-camera 5 mp múlva bontja a
  // kapcsolatot; ha addig visszakerül, nem szakad meg), utána újra. A látható csempék kameráit a Kívül nézet megkapja (_tileCams): ezekre
  // nem ugrik fel személyészlelés-értesítés (az ugyanannak a kamerának egy második élőképét indította)
  _sync() {
    const on = !!this._host.frame()?.querySelector(".ct3box.on") && !this._host.pageOpen() && !Object.values(this._host.floors() || {}).some((x) => x.el.fullscreen);
    const tiles = Object.values(this._cards || {});
    for (const c of tiles) {
      if (on && c.card.parentNode !== c.slot) {
        c.slot.appendChild(c.card);
        if (c.card.tagName === "HOUSE-CAMERA" && c.card.video) c.card.video.style.objectFit = "cover"; // a 16:9-es csempét kitölti
      } else if (!on && c.card.parentNode) c.card.remove();
    }
    const k3 = this._host.floors()?.k3?.el, seen = on ? tiles.map((c) => c.camera) : [];
    if (k3) k3.tileCameras = seen;
  }

  // az ürítő időzítőt is törli (a setConfig ezt hívja, a régi keret csempéi és a rájuk mutató lista az újban ne maradjanak)
  drop() {
    clearTimeout(this._dropTimer);
    this._host.frame()?.querySelector(".ct3box")?.remove(); this._cards = {}; clearInterval(this._hassTimer); this._hassTimer = null;
    const k3 = this._host.floors()?.k3?.el;
    if (k3) k3.tileCameras = [];
  }

  // a kamera- és a naplóablak, a személyészlelés értesítése ne takarja ki az infó-oszlopot (időjárás, naptár), ha mellette / alatta
  // van hely – a szintek ezen a függvényen át kérik le a helyét (képernyő-koordinátákban; house-3d-view keepClearBoxes). Telefonon (sáv vagy rejtett)
  // és nem kamerás ablaknál (a keret ilyenkor elhalványítja az oszlopot: .fr.busy) nincs ilyen terület. Minden elrendezéskor (a _layout végén) fut.
  _syncKeepClear() {
    this._keepClearFn ||= () => {
      const fr = this._host.frame(), info = fr?.querySelector("div.info");
      if (!info || info.hidden || fr.classList.contains("narrow") || fr.classList.contains("busy")) return [];
      const r = info.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? [r] : [];
    };
    for (const x of Object.values(this._host.floors() || {})) x.el.keepClearRects = this._keepClearFn;
  }
}
