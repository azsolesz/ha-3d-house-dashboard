// house-dashboard-impl – a kameranapló megnyitása kívülről: a browser_mod ablakokból (pl. az értesítési központ „Csengettek
// amíg nem voltatok itthon” sora) egy fire-dom-event a kaputelefon naplóját nyitja, rögtön az adott felvétellel.
// A kártya tap_action-je
//   { action: fire-dom-event, house_camera_log: { camera: kaputelefon, sensor: sensor.missed_rings, ack: input_button.missed_rings_ack } }
//   camera: a Frigate-kamera neve (CAMS[].frigate); event: a Frigate-esemény azonosítója, VAGY sensor: egy szenzor, amelynek „lista” attribútumának
//   utolsó elemében van az id (a sablonból nem adható át változó adat); ack: megnyitás után megnyomott gomb (a lista ürítése).
// A browser_mod ablak bezárul, a nézet szükség esetén a kamera szintjére vált, a napló az esemény időszakát mutatja, és kiválasztja a felvételt.
import { CAMS, logRange, ymd } from "../common/data.js";
import { VIEW_FLOOR } from "./views.js";

// Önálló rész: a saját állapota a figyelő, a már megnyitott cím és az újrapróbálás időzítője; a kerettel a host felületen át beszél
// (house-dashboard.js _camLink). Nyilvános: init, drop, apply.
/**
 * @typedef {{ hass: () => any, frame: () => any, floors: () => any, view: () => string, setView: (v: string) => void, armIdleReturn: () => void,
 *   call: (domain: string, service: string, data: object) => any }} CameraLinkHost
 */
export class CameraLink {
  /** @param {CameraLinkHost} host */
  constructor(host) { this._host = host; this._onLink = null; this._key = null; this._timer = null; }

  init() {
    if (this._onLink) return;
    this._onLink = (e) => { const d = e.detail?.house_camera_log; if (d) this._open(d); };
    addEventListener("ll-custom", this._onLink);
  }

  drop() {
    clearTimeout(this._timer);
    if (this._onLink) removeEventListener("ll-custom", this._onLink);
    this._onLink = null;
  }

  // Közvetlen cím a telefonos kamera-értesítésekből (Kapucsengő / Riasztás / Személy – felvétel): /dashboard-main/fooldal?naplo=kaputelefon&esemeny=<id> Ugyanaz
  // a cím csak egyszer nyit (a paraméter a címben maradhat); ha a keret, a hass vagy a szint még nincs kész, fél mp-enként újrapróbál (legfeljebb 20 mp).
  apply(tries = 0) {
    const q = new URLSearchParams(location.search), cam = q.get("naplo"), ev = q.get("esemeny") || "";
    if (!cam) { this._key = null; return; }
    const key = `${cam}|${ev}`;
    if (this._key === key) return;
    clearTimeout(this._timer);
    if (!this._host.hass() || !this._host.frame() || !this._host.floors()?.[this._host.view()]?.el?.ready) {
      if (tries < 40) this._timer = setTimeout(() => this.apply(tries + 1), 500);
      return;
    }
    this._key = key;
    this._open({ camera: cam, event: ev || null });
  }

  _open(d) {
    const h = this._host.hass();
    if (!h || !this._host.frame() || !d.camera) return;
    let id = d.event || null;
    if (!id && d.sensor) { const l = h.states[d.sensor]?.attributes.lista; id = Array.isArray(l) && l.length ? l[l.length - 1]?.id || null : null; }
    // a browser_mod ablak bezárása ezen a böngészőn (a browser_mod a fire-dom-event-et a document.body-n figyeli)
    document.body.dispatchEvent(new CustomEvent("ll-custom", { detail: { browser_mod: { service: "browser_mod.close_popup", data: {} } }, bubbles: true, composed: true }));
    // az esemény időszaka: a Frigate-azonosító eleje a kezdés ideje (unix mp)
    const ts = id ? parseFloat(id) : 0, inR = (k) => { const [a, b] = logRange(k); return ts >= a && ts <= b + 60; };
    const range = !ts ? null : inR("ejjel") ? "ejjel" : inR("ma") ? "ma" : `d:${ymd(new Date(ts * 1000))}`;
    // a kamera szintje: ha a mostani nézetben nincs ilyen kamera, a Földszint
    const has = (v) => (CAMS[VIEW_FLOOR[v]] || []).some((c) => c.frigate === d.camera);
    if (!has(this._host.view())) this._host.setView("f3");
    const v = this._host.floors()[this._host.view()]?.el, c = (CAMS[VIEW_FLOOR[this._host.view()]] || []).find((x) => x.frigate === d.camera);
    if (!v || !c) return;
    v.openCameraLog(c.id, id ? { id, range, at: Date.now() } : null);
    this._host.armIdleReturn(); // érintésnek számít: ne váltson vissza az alapnézetre
    if (d.ack) this._host.call("input_button", "press", { entity_id: d.ack }); // a közös, hibakezelő hívás (interaction.js)
  }
}
