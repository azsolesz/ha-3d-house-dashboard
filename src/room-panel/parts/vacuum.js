// Szobapanel – a porszívó oldal parancsai.
// A HouseRoomPanelView metódusai szó szerint ide költöztek; a room-panel.js fűzi vissza (common/mixins.js: applyMixins).
import * as fx from "../../common/animations.js";

export class RoomPanelVacuumMixin {
  // porszívó: Takarítás (a szoba, ha van azonosítója; különben teljes) / Folytatás, Szünet, Haza
  _vac(what, b) {
    const v = this._c.vacuum, s = this._hass?.states[v.entity]?.state;
    if (what === "pause") { this._call("vacuum", "pause", { entity_id: v.entity }, b); return; }
    if (what === "home") { this._call("vacuum", "return_to_base", { entity_id: v.entity }, b); this._toast(`${v.name} hazamegy`); return; }
    if (s !== "paused" && v.segment != null && v.segment_script) { const [d, sv] = v.segment_script.split("."); this._call(d, sv, { segments: [v.segment] }, b); this._toast(`${v.name} indul: ${this._c.name || "a szoba"} takarítása`); }
    else { this._call("vacuum", "start", { entity_id: v.entity }, b); this._toast(s === "paused" ? `${v.name} folytatja` : `${v.name} indul: teljes takarítás`); }
    fx.confirmFx(b);
  }
}
