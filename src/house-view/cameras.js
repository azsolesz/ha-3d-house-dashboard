// Kamerakártyák és -vezérlők (house-3d-view; közös a kameraablakban, a teljes képernyőn, a szoba ablakában és az értesítésben):
// saját house-camera elem vagy HA picture-entity kártya, hang, beszéd, reflektor, sziréna, PTZ.
import { camControlsHtml, bindCamControls } from "../camera/camera-controls.js";
import { camDisplayName } from "../common/data.js";
import { cardHelpers, createCard } from "../common/ha-compat.js";

export const SIREN_TIMES = 2, SIREN_ACTIVE_MS = 15000;

// a kamera Irányítás (PTZ) paneljének nyitott állapota – a kameraablak és a teljes képernyő közös beállítása. Telefonon (narrow) alapból
// zárva (csak ha ott kifejezetten bekapcsolták), hogy ne takarja a képet; a tároló hiánya / tiltása nem hiba.
const PTZ_KEY = "haz-render-card:ptz";
export const ptzOpen = (narrow) => { try { const v = localStorage.getItem(PTZ_KEY); return narrow ? v === "1" : v !== "0"; } catch (e) { return !narrow; } };
export const setPtzOpen = (on) => { try { localStorage.setItem(PTZ_KEY, on ? "1" : "0"); } catch (e) { /* nem baj */ } };

// Önálló rész: a kamerák közös segédei (a kameraablak, a teljes képernyő, a szobaablak, az értesítés és a szobakamera használja). Saját állapot: a
// sziréna-gombok lejárata. A host (house-view.js _cams) adja: hass, valódi hass, beállítás, szolgáltatáshívás, kapcsolás, a kameranapló
// Frigate-példánya. Nyilvános: name, mountCard, fallbackHtml, bindPtz, createHouseCamera, streamCamera, soundOn, controlsHtml, extrasHtml, extrasClick,
// syncExtras, bindControls.
/**
 * @typedef {Pick<import("./kits.js").BaseKit, "hass" | "config" | "callService"> & { realHass: () => any,
 *   toggle: (e: string, what: string) => void, frigateInstance: () => string|undefined }} CameraKitHost
 */
export class CameraKit {
  /** @param {CameraKitHost} host */
  constructor(host) {
    this._host = host;
    this._sirenUntil = {}; // sziréna → meddig aktív a gombja (a kamera nem jelzi vissza a sziréna állapotát)
  }

  // a közös névtisztítóval (common/data.js camDisplayName: CAM_NAMES, „Gördülékeny” / „Tiszta” lencse, „ (Frigate)”)
  name(e) { return camDisplayName(this._host.hass(), e); }

  // kamera: a HA beépített picture-entity kártyája (10 mp-es pillanatkép); koppintásra nem nyit HA-ablakot
  async mountCard(slot, entity) {
    const helpers = await cardHelpers();
    if (!helpers) return false;
    const name = this.name(entity);
    // a szobaablak kameraképe kitölti a helyét (a széles ablakban a maradék magasságot): a kép levágva tölt ki
    const el = createCard(helpers, { type: "picture-entity", entity, camera_view: "auto", name, fit_mode: "cover",
      show_name: false, show_state: false, tap_action: { action: "none" }, hold_action: { action: "none" }, double_tap_action: { action: "none" } });
    el.hass = this._host.realHass() || this._host.hass();
    slot.innerHTML = "";
    slot.appendChild(el);
    slot._card = el;
    return true;
  }

  fallbackHtml(entity) {
    const n = this.name(entity);
    return `<div class="camph" data-more="${entity}"><ha-icon icon="mdi:cctv"></ha-icon><span>${n}</span><small>élőkép a dashboardon</small></div>`;
  }

  // PTZ: nyomva tartva indul a mozgás, elengedéskor (vagy ha az ujj lecsúszik) stop; a ház gomb az alaphelyzet
  bindPtz(el, c) {
    const H = this._host, press = (e) => H.callService("button", "press", { entity_id: e }, c.name); // hibakezeléssel
    el.addEventListener("click", (ev) => {
      if (ev.target.closest("[data-home]"))
        H.callService("select", "select_option", { entity_id: c.preset, option: c.home }, c.name);
    });
    el.addEventListener("pointerdown", (ev) => {
      const b = ev.target.closest("[data-mv]");
      if (!b || b.classList.contains("off")) return;
      ev.preventDefault();
      b.setPointerCapture?.(ev.pointerId);
      b.classList.add("hold");
      press(b.dataset.mv);
      const end = () => {
        b.classList.remove("hold");
        for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) b.removeEventListener(t, end);
        press(`button.${c.ptz}_ptz_stop`);
      };
      for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(t, end);
    });
  }

  // ---- élőkép: saját house-camera elem a Frigate go2rtc-jéhez (hang, beszéd); ha nincs Frigate-kamera: null → HA kártya ----
  // c: { frigate, hq? }, e: a kért kamera-entitás (hq → <frigate>_4k); opts: lásd streamCamera
  createHouseCamera(c, e, opts = {}) {
    if (!c.frigate || !this._host.hass()?.states[`camera.${c.frigate}`]) return null;
    return this.streamCamera(e && e === c.hq ? `${c.frigate}_4k` : c.frigate, opts);
  }

  // house-camera egy megnevezett Frigate go2rtc-streamre. A szobakamera streamjei a dashboard beállításából jönnek (cam_streams), mert a
  // nevükben személynév lehet, és a csomag (/local) bejelentkezés nélkül olvasható. opts.video: csak kép; opts.sound: hang bekapcsolva;
  // opts.mode: a go2rtc-mód (mse | webrtc …); opts.fit: a kép illesztése (contain | cover)
  streamCamera(stream, opts = {}) {
    const H = this._host, hass = H.hass(), cfg = H.config();
    if (!stream || !customElements.get("house-camera") || !hass) return null;
    const el = /** @type {any} */ (document.createElement("house-camera"));
    el.instance = H.frigateInstance() || "frigate";
    el.stream = stream;
    if (opts.video) el.media = "video";
    if (opts.mode) el.mode = opts.mode;
    if (opts.fit) el.fit = opts.fit;
    el.sound = !!opts.sound;
    if (cfg.go2rtc_url) el.url = `${cfg.go2rtc_url}/api/ws?src=${el.stream}`;
    el.hass = H.realHass() || hass;
    return el;
  }

  soundOn() { try { return localStorage.getItem("haz-render-card:camsound") === "1"; } catch (e) { return false; } }

  // kamera-vezérlők (Hang, Beszéd): a közös camera-controls modulból (a kapucsengő-kártya is ugyanazt használja)
  controlsHtml(c, cls, labels = true) { return camControlsHtml(c, cls, labels); }

  // reflektor és sziréna egy külön gomb mögött, hogy véletlenül senki ne nyomjon rá. A gomb koppintásra kinyitja a kettőt, 8 mp tétlenség után
  // visszacsukódik. A kameraablakban és a teljes képernyőn ugyanez.
  extrasHtml(c) {
    if (!c.light && !c.siren) return "";
    return `<span class="cx"><button class="ccb cxb" data-cx title="Reflektor és sziréna – koppintásra nyílik"><ha-icon icon="mdi:alarm-light-outline"></ha-icon></button><span class="cxt">` +
      (c.light ? `<button class="ccb lgt" data-lgt title="Reflektor"><ha-icon icon="mdi:spotlight-beam"></ha-icon></button>` : "") +
      (c.siren ? `<button class="ccb srn" data-srn title="Sziréna"><ha-icon icon="mdi:bullhorn-outline"></ha-icon></button>` : "") + `</span></span>`;
  }

  // a csoport koppintásai; igazat ad, ha az esemény ide tartozott
  extrasClick(root, c, ev) {
    const H = this._host, cx = root.querySelector(".cx");
    if (!cx || !ev.target.closest(".cx")) return false;
    const arm = () => { clearTimeout(cx._timer); cx._timer = setTimeout(() => cx.classList.remove("on"), 8000); };
    if (ev.target.closest("[data-cx]")) { if (cx.classList.toggle("on")) arm(); else clearTimeout(cx._timer); }
    else if (ev.target.closest("[data-lgt]")) { H.toggle(c.light, `${c.name} reflektora`); arm(); } // a buborék neve
    else if (ev.target.closest("[data-srn]")) {
      // a sziréna állapotát a kamera nem jelzi vissza: a gomb SIREN_ACTIVE_MS ideig aktív, közben koppintásra leállítja
      const S = this._sirenUntil, on = (S[c.siren] || 0) > Date.now();
      H.callService("siren", on ? "turn_off" : "turn_on", on ? { entity_id: c.siren } : { entity_id: c.siren, duration: SIREN_TIMES }, `${c.name} szirénája`);
      S[c.siren] = on ? 0 : Date.now() + SIREN_ACTIVE_MS;
      if (!on) setTimeout(() => { if (root.isConnected) this.syncExtras(root, c); }, SIREN_ACTIVE_MS + 100);
      arm();
    }
    this.syncExtras(root, c);
    return true;
  }

  // a csoport gombjainak állapota: reflektor be / ki, sziréna szól; a csukott gomb is jelzi, ha valamelyik megy
  syncExtras(root, c) {
    const cx = root?.querySelector(".cx");
    if (!cx) return;
    const h = this._host.hass(), ls = c.light && h.states[c.light]?.state, ss = c.siren && h.states[c.siren]?.state;
    const lOn = ls === "on", sOn = (this._sirenUntil[c.siren] || 0) > Date.now();
    const lgt = /** @type {any} */ (cx.querySelector("[data-lgt]")), srn = /** @type {any} */ (cx.querySelector("[data-srn]"));
    if (lgt) { lgt.classList.toggle("on", lOn); lgt.disabled = !ls || ls === "unavailable"; }
    if (srn) { srn.classList.toggle("on", sOn); srn.disabled = !ss || ss === "unavailable"; }
    cx.querySelector("[data-cx]").classList.toggle("act", lOn || sOn);
    cx.querySelector("[data-cx]").classList.toggle("on", cx.classList.contains("on"));
  }

  bindControls(root, card, setHs, evRoot = root) { return bindCamControls(root, card, setHs, evRoot); }
}
