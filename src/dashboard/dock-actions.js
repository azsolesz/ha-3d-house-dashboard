// A dokk és a Több panel műveletei: az összes redőny fel / le és a „Lámpák ki” (visszavonással, utólagos ellenőrzéssel).
import { calm, animate } from "../common/animations.js";
import { coverMotion } from "../common/cover-motion.js";
import { FLOORS, ROOMS, moodOf, multiwaySwitchKey } from "../common/data.js";
import { callService } from "../common/ha-compat.js";
import { mergeRoom } from "../common/helpers.js";

// Önálló rész: a saját állapota a lámpalista gyorstára és a „Lámpák ki” utólagos ellenőrzésének időzítője; a kerettel a host felületen át
// beszél (house-dashboard.js _dock). Nyilvános: moveCovers, countLightsOn, lightsOff, resetCache, dispose.
/**
 * @typedef {{ hass: () => any, config: () => any, frame: () => any, isConnected: () => boolean,
 *   call: (domain: string, service: string, data: object, what?: string) => any, showToast: (text: string, undo?: () => any, label?: string) => void }} DockActionsHost
 */
export class DockActions {
  /** @param {DockActionsHost} host */
  constructor(host) { this._host = host; this._idsCache = null; this._idsEntities = null; this._idsKey = null; this._verifyTimer = null; }
  // új beállításnál (house-dashboard.js setConfig) a lámpalista újraszámolódik
  resetCache() { this._idsCache = null; }
  // a keret leválásakor az utólagos ellenőrzés leáll
  dispose() { clearInterval(this._verifyTimer); this._verifyTimer = null; }

  // összes redőny: fel / le (mozgás közben a túloldali gomb = stop, a menetirány gombja nem csinál semmit); visszavonás: az előző pozíciók
  moveCovers(dir) {
    const h = this._host.hass(), e = this._host.config().covers, st = h?.states[e];
    if (!st) return;
    if (st.state === "opening" || st.state === "closing") {
      if (st.state !== (dir === "open" ? "opening" : "closing")) { coverMotion().stop(st.attributes.entity_id || []); this._host.call("cover", "stop_cover", { entity_id: e }, "Összes redőny"); } // a 3D modell is mozog
      return;
    }
    const members = st.attributes.entity_id || [];
    const prev = members.map((m) => [m, h.states[m]?.attributes.current_position]).filter(([, p]) => typeof p === "number");
    // hibakezeléssel: ha a HA hibát ad, a buborék „Összes redőny: a parancs nem sikerült”-re vált
    this._host.call("cover", dir === "open" ? "open_cover" : "close_cover", { entity_id: e }, "Összes redőny");
    this._host.showToast(dir === "open" ? "Összes redőny fel" : "Összes redőny le", prev.length ? () => {
      for (const [m, p] of prev) this._host.call("cover", "set_cover_position", { entity_id: m, position: p });
    } : null);
  }

  // minden lámpa ki; visszavonás: ami előtte égett (a 3D kártya lámpái és hangulatfényei) a ház összes lámpája (rétegek +
  // szobák); a kapcsolóhoz tartozó light-csoport is (egyszer számolva, lásd countLightsOn)
  _ids() {
    const h = this._host.hass();
    // a gyorsítótár a hass.entities példányához kötött (ha a regiszter később jön meg, vagy átnevezés történik, újraszámol)
    const gk = [].concat(this._host.config().lights_off || []).map((g) => h.states[g]?.attributes?.entity_id?.length ?? -1).join(",");
    if (this._idsCache && this._idsEntities === h.entities && this._idsKey === gk) return this._idsCache;
    const ids = new Set();
    for (const f of Object.keys(FLOORS)) for (const l of FLOORS[f].layers) if (l.kind === "light") ids.add(l.file);
    for (const f of Object.keys(ROOMS)) for (const r of ROOMS[f]) for (const l of mergeRoom(r, (this._host.config().card.rooms || {})[r.id]).lights || []) ids.add(l.e);
    // A „Lámpák ki” csoportjainak (lights_off) tagjai is: a jelvény pontosan azt számolja, amit a gomb lekapcsol (pl. a pár
    // 3D-ben nem szereplő oldala, a 3D-ben nem szereplő kapcsolók esti fénye), és a Visszavonás mindet visszaállítja.
    for (const g of [].concat(this._host.config().lights_off || [])) for (const m of h.states[g]?.attributes?.entity_id || []) ids.add(m);
    // a kapcsolók esti fényei is (Visszavonásnál ezek is visszaállnak); az eszközből (moodOf) azonosítja őket, nem a
    // névből
    for (const e of [...ids]) {
      const m = moodOf(h, e);
      if (m && h.states[m]) ids.add(m);
    }
    this._idsEntities = h.entities; this._idsKey = gk;
    return (this._idsCache = [...ids]);
  }

  // jelvényhez: égő lámpák és esti fények száma (amit a „Lámpák ki” lekapcsolna); a váltókapcsoló-pár két tagja egy lámpa (VALTO). Az
  // egycsatornás kapcsolónál a lámpa számít, nem az esti fénye (a light.* párt nem a kapcsoló csoportjának kell venni) – pl. az égő
  // hálószoba lámpa 1-nek számít akkor is, ha az esti fénye nem ég.
  countLightsOn() {
    const h = this._host.hass();
    return new Set(this._ids().filter((e) => h.states[e]?.state === "on").map(multiwaySwitchKey)).size;
  }

  lightsOff() {
    const h = this._host.hass();
    if (!h) return;
    const was = this._ids().filter((e) => h.states[e]?.state === "on");
    // az ikon „kattan” (a Több panel gombjának ikonja a körben van: [data-off] .mi > ha-icon)
    if (!calm()) {
      animate(this._host.frame().querySelector("[data-off] > ha-icon, [data-off] > .mi > ha-icon"), [{ transform: "none" }, { transform: "scale(.72) rotate(-12deg)", offset: .3 },
        { transform: "scale(1.18) rotate(6deg)", offset: .65 }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(.3,.7,.3,1)" });
    }
    // a csoportok tagjai, amelyek most égnek vagy nem elérhetők – ezeket ellenőrizzük utána (_lightsOffVerify)
    const mem = (e) => h.states[e]?.attributes?.entity_id || [e];
    const chk = [...new Set([].concat(this._host.config().lights_off || []).flatMap(mem))].filter((e) => ["on", "unavailable"].includes(h.states[e]?.state));
    this._host.call("homeassistant", "turn_off", { entity_id: this._host.config().lights_off }, "Lámpák ki"); // hibakezeléssel
    this._verify(chk);
    this._host.showToast(was.length ? `${new Set(was.map(multiwaySwitchKey)).size} lámpa lekapcsolva` : "Minden lámpa lekapcsolva",
      was.length ? () => { this._verify(null); this._host.call("homeassistant", "turn_on", { entity_id: was }, "Visszavonás"); } : null);
  }

  // A tömeges lekapcsolás ellenőrzése. A 28 Sonoff (eWeLink) kapcsolónak egyszerre küldött parancsok egy része elveszhet (az
  // eszköz rövid időre elérhetetlen lesz, és égve jön vissza). 60 mp-ig 2 mp-enként nézzük a tagokat: amelyik közben egyszer sem
  // volt „off”, és most ég, legfeljebb 4-szer újra lekapcsoljuk (8 mp szünetekkel), csak azokat. Ami a végén is ég: üzenet
  // jelenik meg. ids = null: leállítás (Visszavonás).
  _verify(ids) {
    clearInterval(this._verifyTimer);
    this._verifyTimer = null;
    if (!ids?.length) return;
    const pend = new Set(ids), t0 = Date.now();
    let tries = 0, last = t0;
    this._verifyTimer = setInterval(() => {
      const h = this._host.hass();
      if (!h || !this._host.isConnected()) { clearInterval(this._verifyTimer); this._verifyTimer = null; return; }
      for (const e of [...pend]) if (h.states[e]?.state === "off") pend.delete(e);
      const on = [...pend].filter((e) => h.states[e]?.state === "on"), now = Date.now();
      if (on.length && tries < 4 && now - last >= 8000) {
        tries++; last = now;
        callService(h, "homeassistant", "turn_off", { entity_id: on }); // csendben (a végén az üzenet sorolja, mi nem kapcsolt le)
      }
      if (!pend.size || now - t0 > 60000) {
        clearInterval(this._verifyTimer); this._verifyTimer = null;
        if (on.length) this._host.showToast(`Nem kapcsolt le: ${on.map((e) => (h.states[e]?.attributes.friendly_name || e).replace(/ kapcsoló( \d)?$/i, "")).join(", ")}`);
      }
    }, 2000);
  }
}
