// house-dashboard-impl – az eszközablak megnyitása közvetlen címmel: …/fooldal?eszkoz=<a csempe entitása>, pl. a mosógép / szárítógép
// „Kész a mosás” telefonos értesítéséből (automations.yaml). A nézet az eszköz szobájának szintjére vált, és megnyitja a szoba eszközablakát (house-view/device-popup.js). Ugyanaz a cím csak
// egyszer nyit (a paraméter a címben maradhat); ha a keret, a hass vagy a szint még nincs kész, fél mp-enként újrapróbál (legfeljebb 20 mp) –
// mint a kameranapló címe (camera-link.js).
import { ROOMS } from "../common/data.js";
import { mergeRoom } from "../common/helpers.js";
import { VIEW_FLOOR } from "./views.js";

// Önálló rész: a saját állapota a már megnyitott cím és az újrapróbálás időzítője; a kerettel a host felületen beszél
// (house-dashboard.js _deviceLink). Nyilvános: apply, dispose.
/** @typedef {{ hass: () => any, frame: () => any, config: () => any, floors: () => any, view: () => string, setView: (v: string) => void, armIdleReturn: () => void }} DeviceLinkHost */
export class DeviceLink {
  /** @param {DeviceLinkHost} host */
  constructor(host) { this._host = host; this._key = null; this._timer = null; }
  dispose() { clearTimeout(this._timer); }

  apply(tries = 0) {
    const e = new URLSearchParams(location.search).get("eszkoz");
    if (!e) { this._key = null; return; }
    if (this._key === e) return;
    clearTimeout(this._timer);
    if (!this._host.hass() || !this._host.frame() || !this._host.floors()?.[this._host.view()]?.el?.ready) {
      if (tries < 40) this._timer = setTimeout(() => this.apply(tries + 1), 500);
      return;
    }
    this._key = e;
    const rooms = this._host.config().card?.rooms || {};
    for (const [view, floor] of Object.entries(VIEW_FLOOR)) {
      const r = (ROOMS[floor] || []).map((r0) => mergeRoom(r0, rooms[r0.id])).find((x) => (x.extras || []).some((d) => d.e === e && d.dev));
      if (!r) continue;
      if (this._host.view() !== view) this._host.setView(view);
      const v = this._host.floors()[view]?.el;
      if (!v) return;
      v.openPopup(`dev:${r.id}|${e}`);
      this._host.armIdleReturn(); // érintésnek számít: ne váltson vissza az alapnézetre
      return;
    }
  }
}
