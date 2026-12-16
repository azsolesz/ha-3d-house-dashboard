// Szobakamera (house-3d-view): a szoba alapterületére vetített kamerakép, amíg a redőnye lent van – vagy amíg a show_when entitása „on”
// (room_cams; a gyerekszoba kamerája: amíg a gyerek alszik); koppintásra teljes képernyő.
import * as THREE from "three";
import { camHasFrame } from "../camera/camera-controls.js";
import { camStream } from "../common/data.js";
import { flightRecorderMark } from "../common/flight-recorder.js";
import { cardHelpers, createCard, cameraView } from "../common/ha-compat.js";
import { CUT_HEIGHT } from "../engine/engine.js";
import { FLOOR_NAME, roomPolygon, pointInPolygon } from "./room-geometry.js";
import HOUSE_ROOMS from "./rooms.json";

// Önálló rész: a saját állapota a szobák kamerakép-rétegei (_rc); a házzal a host felületen beszél (house-view.js _roomCams).
// Nyilvános: update, place3d, markerCorner, fullscreen, atPointer, layer, layers, reset.
/**
 * @typedef {Pick<import("./kits.js").BaseKit, "hass" | "config" | "floor" | "later"> & { realHass: () => any, rooms: () => any[],
 *   marks: () => any, overlay: () => HTMLElement, roomBox: () => HTMLElement|null, scene: () => import("./scene.js").Scene, placeNow: () => void,
 *   camFs: () => import("./camera-fullscreen.js").CameraFullscreen, cams: () => import("./cameras.js").CameraKit }} RoomCamerasHost
 */
// a vetített kép (körvonal, a réteg %-ában) négy csúcsa: jobb felső, bal felső, jobb alsó, bal alsó – a körvonal csúcsai, nem a befoglaló
// téglalapé, mert elforgatott nézetben a téglalap sarka a képen kívülre esett. A csúcs a kép közepe felé húzva (inset px, de legfeljebb a
// távolság 45 %-a), hogy a rá tett elem (✕, szobajelölő) a képen belül maradjon. W, H: a réteg mérete px-ben; az eredmény a réteg %-ában
/** @param {number[][]} P @param {number} W @param {number} H @param {number} inset @returns {number[][]} */
function insetCorners(P, W, H, inset) {
  const pts = P.map(([a, b]) => [(a * W) / 100, (b * H) / 100]);
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const most = (f) => pts.reduce((b, p) => (f(p) > f(b) ? p : b));
  return [most(([a, b]) => a - b), most(([a, b]) => -a - b), most(([a, b]) => a + b), most(([a, b]) => b - a)].map(([a, b]) => {
    const dx = cx - a, dy = cy - b, L = Math.hypot(dx, dy) || 1, k = Math.min(inset, L * 0.45);
    return [((a + (dx / L) * k) / W) * 100, ((b + (dy / L) * k) / H) * 100];
  });
}

export class RoomCameras {
  /** @param {RoomCamerasHost} host */
  constructor(host) {
    this._host = host;
    this._rc = {}; // szoba → a kamerakép rétege (a szint szobáinál, amelyekhez room_cams tartozik)
  }

  // A szoba kamerakép-rétege (vagy undefined), ill. mind (a jelölők elhelyezési kulcsa olvassa).
  layer(roomId) { return this._rc[roomId]; }
  // A színpad újraépítésekor (stage.js): a régi rétegek a régi színpaddal együtt eltűntek.
  reset() { for (const el of Object.values(this._rc)) { clearInterval(el._timer); clearTimeout(el._liveTimer); clearTimeout(el._reshowTimer); } this._rc = {}; }
  layers() { return Object.values(this._rc); }

  // Kamerakép a szoba alapterületén, amíg a szoba redőnye lent van (room_cams). Pillanatkép a kamera entity_picture-jéből, refresh
  // mp-enként frissítve, csak amíg látszik; a kép a szoba befoglaló téglalapját tölti ki, a szoba körvonalára vágva – a helyét a 3D-s
  // nézetből vetítve a place3d adja (addig rejtve: n3).
  update() {
    const H = this._host, h = H.hass(), cfg = H.config(), roomBox = H.roomBox(), plan = HOUSE_ROOMS[FLOOR_NAME[H.floor()]];
    if (!roomBox || !plan) return; // a szintnek nincs alaprajza (Kívül): nincs szobakamera
    const RC = this._rc;
    for (const rc of cfg.room_cams || []) {
      const room = (H.rooms() || []).find((r) => r.id === rc.room);
      if (!room || !roomPolygon(plan, room.name)) continue; // csak a szint szobája, ha van poligonja
      // ha a room_cams-nak van show_when entitása (a gyerekszoba kamerájánál az alvásjelző), a redőny helyett az dönt: a kép csak
      // akkor látszik, amikor az „on”; a ✕-szel elrejtett kép room_cam_reshow mp után, vagy a következő alváskor / lehúzáskor jelenik meg újra
      const cs = room.cover && h.states[room.cover];
      const pos = cs?.attributes.current_position;
      const down = rc.show_when ? h.states[rc.show_when]?.state === "on" : !!cs && (cs.state === "closed" || (typeof pos === "number" && pos < 10));
      const up = !!h.states[rc.camera] && !["unavailable", "unknown"].includes(h.states[rc.camera].state);
      let el = RC[rc.room];
      if (!el) {
        el = RC[rc.room] = /** @type {any} */ (document.createElement("div"));
        el.className = "rcam n3"; // n3: amíg a place3d el nem helyezi
        el._roomCam = rc;
        // Kezdetben a teljes képet tölti ki (rejtve, így az élőkép már betölthet); a szoba befoglaló téglalapját és körvonalát a place3d állítja be.
        const box = "left:0%;top:0%;width:100%;height:100%";
        el.innerHTML = `<img alt="" style="${box}"><div class="lv" style="${box}"></div>`;
        roomBox.after(el);
        // Bezáró ✕ a kép jobb felső sarkában (a koppintható rétegen; a helyét a _placeClose adja); room_cam_reshow mp-ig (vagy a redőny következő lehúzásáig) rejtve marad.
        const x = el._closeButton = document.createElement("div");
        x.className = "rcx";
        x.title = "Kamerakép elrejtése";
        x.innerHTML = `<ha-icon icon="mdi:close"></ha-icon>`;
        x.addEventListener("click", (ev) => {
          ev.stopPropagation();
          // a ✕-szel elrejtett kép room_cam_reshow mp (alap 180) után magától visszajön, ha addig is fennáll a feltétel
          const sec = +(el._roomCam.reshow ?? H.config().room_cam_reshow ?? 180);
          el._dismissed = sec > 0 ? Date.now() + sec * 1000 : Infinity;
          clearTimeout(el._reshowTimer);
          if (sec > 0) el._reshowTimer = H.later(() => this.update(), sec * 1000 + 50);
          this.update();
        });
        H.overlay().appendChild(x);
      }
      if (!down || Date.now() >= (el._dismissed || 0)) el._dismissed = 0; // felhúzott redőny / vége az alvásnak, vagy letelt a rejtés ideje: újra megjelenik
      // a tablet képernyővédője alatt is fut (a sötétített képernyőn is látszik a gyerekszoba)
      const show = down && up && !el._dismissed;
      // Az alvást csak a szobajelölő mutatja, ezért a kamera mellett is maradjon látható.
      const keepMarker = rc.room === "gyerekszoba" && cfg.sleep?.entity && h.states[cfg.sleep.entity]?.state === "on";
      H.marks()?.[rc.room]?.classList.toggle("rcon", show && !keepMarker);
      // a rajta maradó jelölő a kép sarkába kerül (markerCorner); ha a kép már látszik, azonnal – nyugalomban a 3D nem rajzol, ami elhelyezne
      if (!!keepMarker !== !!el._markerCorner) { el._markerCorner = !!keepMarker; if (el.classList.contains("on")) H.placeNow(); }
      if (show === !!el._shown) continue;
      el._shown = show;
      const small = camStream(rc.camera, "small", cfg.cam_streams);
      flightRecorderMark("szobakamera", `${rc.room} ${show ? (small ? "élő" : "kép") : "le"}`); // fekete doboz
      clearInterval(el._timer);
      clearTimeout(el._liveTimer);
      if (!show) {
        this._show(el, false);
        // Élő kép: elhalványulás után leáll a stream (a kártya kikerül).
        el._liveTimer = setTimeout(() => { if (!el._shown) { el.querySelector(".lv").replaceChildren(); el.classList.remove("live"); } }, 700);
        continue;
      }
      // Az új kép a háttérben töltődik, és csak kész állapotban cserélődik (nincs villogás); amíg az előző tölt, nem indul
      // új.
      const load = () => {
        // A kártya lekerült az oldalról (pl. nézetváltás): leáll, és a visszakerüléskor az update újraindítja.
        if (!el.isConnected) { clearInterval(el._timer); el._shown = false; return; }
        const pic = H.hass().states[rc.camera]?.attributes.entity_picture;
        if (!pic || el._busy) return;
        el._busy = true;
        const im = new Image();
        im.onload = () => { el._busy = false; el.firstChild.src = im.src; if (el._shown) this._show(el, true); };
        im.onerror = () => { el._busy = false; };
        im.src = `${pic}${pic.includes("?") ? "&" : "?"}t=${Date.now()}`;
      };
      // a pillanatkép az élőkép tartaléka is (lásd lent); a kép a load()-dal úszik be
      const snapshot = () => { clearInterval(el._timer); el.classList.remove("live"); load(); el._timer = setInterval(load, (rc.refresh ?? 10) * 1000); };
      // Élőkép: saját house-camera a kamera kis streamjére (cam_streams small; WebRTC, a szobát kitöltve, némítva), amint jön a kép; ha nincs
      // ilyen stream: pillanatkép.
      const live = () => {
        const lv = el.querySelector(".lv");
        // a kép csak akkor úszik be, ha már valódi képkocka jön (camHasFrame). Ha 16 mp alatt sem jön (pl. csak a hangsáv érkezik,
        // mert a böngésző nem tudja a kamera kodekjét – H.265), a pillanatkép úszik be; a lejátszó a háttérben (rejtve) még 60 mp-ig próbálkozik –
        // ha közben jön a kép, átvált élőképre –, utána leáll, és a pillanatkép marad
        const wait = (cam, n = 0) => {
          if (!el._shown || cam.parentNode !== lv) return;
          if (camHasFrame(cam)) { clearInterval(el._timer); el.classList.add("live"); this._show(el, true); return; } // a pillanatkép frissítése leáll
          if (n === 40) snapshot();
          if (n < 150) el._liveTimer = setTimeout(() => wait(cam, n + 1), 400);
          else cam.remove();
        };
        let cam = lv.firstChild; // meglévő lejátszó: beúszás, amint jön a kép
        if (!cam) {
          cam = H.cams().streamCamera(small, { fit: "cover" });
          if (!cam) { snapshot(); return; }
          lv.appendChild(cam);
        }
        wait(cam);
      };
      if (small) live();
      else snapshot();
    }
    this.place3d();
  }

  // A szobára vetített kép és a ✕ együtt jelenik meg / tűnik el; megjelent / eltűnt: azonnal a helyére kerül (a 3D nem rajzol újra
  // miatta).
  _show(el, on) {
    el.classList.toggle("on", on);
    el._closeButton?.classList.toggle("on", on);
    if (on && el._closeButton) this._placeClose(el);
    this._host.placeNow();
  }

  // a ✕ a kép négy sarka közül (insetCorners) oda kerül, ahol nem takar jelölőt: a szomszéd szobáét (pl. a mellette lévő szoba
  // „21.9° · 61%” címkéjét), ill. a saját, a kép bal felső sarkába tett jelölőt (alvó gyerek – markerCorner).
  // Sorrend: jobb felső, bal felső, jobb alsó, bal alsó
  _placeClose(el) {
    const x = el._closeButton, P = el._poly, ov = this._host.overlay();
    if (!P?.length || !ov) return;
    const corners = insetCorners(P, ov.clientWidth || 1, ov.clientHeight || 1, 24); // a ✕ 26 px-es
    const oth = /** @type {any[]} */ (Object.entries(this._host.marks() || {})
      .filter(([id, m]) => (id !== el._roomCam.room || el._markerCorner) && !m.classList.contains("rcon")).map(([, m]) => m));
    const hit = () => {
      const r = x.getBoundingClientRect(), m = 6;
      return oth.some((k) => [k, ...k.querySelectorAll("*")].some((n) => { const q = n.getBoundingClientRect();
        return q.width && q.right + m > r.left && q.left - m < r.right && q.bottom + m > r.top && q.top - m < r.bottom; }));
    };
    const put = (/** @type {number[]} */ [a, b]) => {
      x.style.left = `${a.toFixed(2)}%`; x.style.top = `${b.toFixed(2)}%`;
      x.style.setProperty("--rcx-t", "translate(-50%, -50%)");
    };
    for (const c of corners) { put(c); if (!hit()) return; }
    put(corners[0]); // mindenhol takar: a jobb felső csúcsnál marad
  }

  // a szobajelölő helye (a réteg %-ában), amíg a szoba kamerája látszik, és a jelölő rajta marad (a gyerekszoba alvásjelzője): a kép bal felső
  // sarka; különben null, és a jelölő a szoba közepén marad. W, H: a kép mérete px-ben
  /** @param {string} roomId @param {number} W @param {number} H @returns {number[] | null} */
  markerCorner(roomId, W, H) {
    const el = this._rc[roomId];
    if (!el?._markerCorner || !el.classList.contains("on") || !W || !H) return null;
    const P = this._project(roomId);
    return P ? insetCorners(P, W, H, 36)[1] : null; // a jelölő 36 px-es: így a köre a képen belül marad
  }

  // A szobára vetített kamerakép koppintásra teljes képernyős lesz. A futó kis élőkép (vagy a pillanatkép) azonnal átkerül, a
  // nagy felbontású élőkép a háttérben indul és átveszi a helyét, amint jön a kép; bezáráskor a kis kép visszakerül a szobára.
  fullscreen(el) {
    const H = this._host;
    // a kis élőkép csak akkor kerül át, ha már ad képet (.live); a még próbálkozó (rejtett) lejátszó helyett a pillanatkép
    const rc = el._roomCam, lv = el.querySelector(".lv"), small = el.classList.contains("live") ? lv.firstChild : null;
    const first = /** @type {any} */ (small || Object.assign(document.createElement("img"), { src: el.querySelector("img").src }));
    if (!small) first.style.objectFit = "contain";
    const slot = /** @type {any} */ ({ _entity: rc.camera, _card: first, get isConnected() { return lv.isConnected; }, replaceChildren() {} });
    H.camFs().open({ name: H.cams().name(rc.camera), camera: rc.camera }, slot, null, () => {
      if (!lv.isConnected) return;
      if (small && el._shown) lv.replaceChildren(small);
      else lv.replaceChildren();
      this.update(); // ha közben megszűnt a feltétel, most áll le
    });
    const mount = (big) => {
      if (!slot._fullscreenView) return;
      lv.replaceChildren(big); // a teljes képernyő mögött tölt be, onnan kerül át (a frissen létrehozott, nem csatolt elem nem indulna el)
      slot._card = big;
      H.camFs().moveTo(slot, big);
    };
    // Nagy élőkép: house-camera a kamera nagy streamjére (cam_streams big). MSE-vel indul, mint a kameraablak (holtsávos sebesség: kevesebb
    // megtorpanás, mint WebRTC-n); ha a böngésző az MSE-n nem tudja a kodeket, magától WebRTC-re vált. Ha nincs ilyen stream: a HA kártyája.
    const cam = H.cams().streamCamera(camStream(rc.camera, "big", H.config().cam_streams), { mode: "mse" });
    if (cam) { mount(cam); return; }
    cardHelpers().then((helpers) => {
      if (!helpers) return;
      const big = createCard(helpers, { type: "picture-entity", entity: rc.camera, camera_view: cameraView(H.realHass() || H.hass(), rc.camera),
        show_name: false, show_state: false, tap_action: { action: "none" }, hold_action: { action: "none" }, double_tap_action: { action: "none" } });
      big.hass = H.realHass() || H.hass();
      mount(big);
    });
  }

  // a koppintás helyén látszó szobakamera-kép (a vetített körvonala – el._poly, a kép %-ában, mint az .ov), különben null.
  // A koppintás nem csak a padló síkján dől el (_roomAtPointer), mert a kép a falak tetején látszik: ferde nézetben ~90 px-es elcsúszás lenne
  atPointer(ev) {
    const box = this._host.overlay()?.getBoundingClientRect();
    if (!box?.width || !box.height) return null;
    const x = ((ev.clientX - box.left) / box.width) * 100, y = ((ev.clientY - box.top) / box.height) * 100;
    return Object.values(this._rc).find((el) => el._shown && el.classList.contains("on") && !el.classList.contains("n3") &&
      el._poly?.length > 2 && pointInPolygon(x, y, el._poly)) || null;
  }

  // a szoba körvonala a falak tetejének magasságában a nézetre vetítve (a réteg %-ában; felülről ez a szoba látszó belseje), vagy null
  /** @param {string} roomId @returns {number[][] | null} */
  _project(roomId) {
    const H = this._host, S = H.scene(), floor = H.floor();
    const plan = HOUSE_ROOMS[FLOOR_NAME[floor]], top = CUT_HEIGHT[floor] ?? (plan ? plan.elev + 2.75 : 2.75);
    const r = (H.rooms() || []).find((x) => x.id === roomId), q = r && plan && roomPolygon(plan, r.name);
    if (!q) return null;
    const P = q.pts.map(([x, z]) => S.project(new THREE.Vector3(x, top, z)));
    return P.some((p) => !p) ? null : P;
  }

  // a szobakamera képe a szoba körvonalára vágva (_project)
  place3d() {
    if (!this._host.scene().width) return;
    for (const el of Object.values(this._rc)) {
      if (!el.classList.contains("on")) continue; // csak a látszó kamerakép
      const P = this._project(el._roomCam.room);
      if (!P) continue;
      const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), bb = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      const box = `left:${bb[0].toFixed(2)}%;top:${bb[1].toFixed(2)}%;width:${(bb[2] - bb[0]).toFixed(2)}%;height:${(bb[3] - bb[1]).toFixed(2)}%`;
      for (const ch of el.children) ch.style.cssText = box;
      el.style.clipPath = `polygon(${P.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(", ")})`;
      el._poly = P; // a ✕ helyéhez (_placeClose)
      el.classList.remove("n3");
      if (el.classList.contains("on")) this._placeClose(el);
    }
  }
}
