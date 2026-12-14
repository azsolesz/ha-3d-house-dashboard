// Világítás (house-3d-view): a szoba lámpacsempéi és a kapcsolók hangulatfénye, hosszú nyomás a szobajelölőn: a szoba minden lámpája le.
// Önálló rész, saját állapot nélkül; a host (house-view.js _lights): hass, szolgáltatáshívás, buborék a keretnek, a csempe rajzolója
// (room-popup.js). Nyilvános: longPress, moodLight, pickMood, html.
import { moodOf, escapeHtml } from "../common/data.js";
import { moodHasEffects, moodEffect, moodEffectLabel, moodMenu, moodCall } from "../common/domain/mood.js";
import { openMenu } from "../common/menu.js";

/**
 * @typedef {Pick<import("./kits.js").BaseKit, "hass" | "callService"> & { toast: (detail: object) => void,
 *   tileHtml: (cls: string, icon: string, name: string, sub: string, attrs?: string, ring?: string, tail?: string) => string }} LightsHost
 */
export class Lights {
  /** @param {LightsHost} host */
  constructor(host) { this._host = host; }

  // hosszú nyomás a szobajelölőn: 1 mp után a szoba összes lámpája + hangulatfénye le; 10 px-nél nagyobb elmozdulás megszakítja
  longPress(ev, m, r) {
    // új mozdulat: az előző hosszú nyomás kattintás-elnyelése törlődik (ha utána nem jött kattintás, pl. érintésnél, a következő koppintás így nem
    // vész el)
    m._swallowClick = false;
    if (ev.button > 0) return;
    const x0 = ev.clientX, y0 = ev.clientY;
    const end = () => {
      clearTimeout(m._holdTimer);
      m.classList.remove("hold");
      for (const t of ["pointerup", "pointercancel", "pointerleave"]) m.removeEventListener(t, end);
      m.removeEventListener("pointermove", mv);
    };
    const mv = (e) => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 10) end(); };
    for (const t of ["pointerup", "pointercancel", "pointerleave"]) m.addEventListener(t, end);
    m.addEventListener("pointermove", mv);
    clearTimeout(m._holdTimer);
    m.classList.add("hold");
    // a felengedéskor érkező kattintást a jelölő elnyeli (stage.js), időkorlát nélkül – különben 1,8 mp-nél tovább nyomva a
    // lámpák lekapcsolása mellett a szoba ablaka is kinyílna
    m._holdTimer = setTimeout(() => { end(); m._swallowClick = true; navigator.vibrate?.(30); this._roomOff(r); }, 1000);
  }

  _roomOff(r) {
    const H = this._host, h = H.hass(), ids = new Set();
    for (const l of r.lights || []) { ids.add(l.e); const md = this.moodLight(l.e); if (md) ids.add(md); }
    const on = [...ids].filter((e) => h.states[e]?.state === "on");
    if (on.length) H.callService("homeassistant", "turn_off", { entity_id: on }, `${r.name} lámpái`); // hibakezeléssel
    // a toastot a keret (house-dashboard-impl) mutatja; önállóan használt kártyán nincs, ott csak kapcsol
    H.toast({ text: on.length ? `${r.name}: ${on.length} lámpa lekapcsolva` : `${r.name}: nem ég lámpa`,
      undo: on.length ? () => H.callService("homeassistant", "turn_on", { entity_id: on }, `${r.name} lámpái`) : null });
  }

  // a Sonoff kapcsolók esti fénye: a kapcsoló eszközének light.* entitása (kétgombosnál a két gomb közös) – common/data.js: moodOf
  moodLight(sw) {
    const h = this._host.hass(), id = moodOf(h, sw);
    return id && h.states[id] ? id : null;
  }

  // az esti fény módja – a csempe végén lévő gomb a közös lenyíló listát nyitja (Ki + a módok, common/domain/mood.js); a
  // választott mód be is kapcsolja a fényt (a Sonoff így működik)
  pickMood(anchor, r) {
    const H = this._host, md = anchor.dataset.mdsel, s = H.hass().states[md];
    if (!moodHasEffects(s)) return;
    const { opts, cur } = moodMenu(s);
    openMenu(anchor, opts, cur, (v) => { const [d, sv, data] = moodCall(md, v); H.callService(d, sv, data, `${r.name} – esti fény`); });
  }

  html(r) {
    const h = this._host.hass(), st = (e) => h.states[e];
    return (r.lights || []).map((l) => {
      const s = st(l.e), on = s?.state === "on", un = !s || s.state === "unavailable";
      const name = escapeHtml(l.name || s?.attributes.friendly_name || l.e);
      // hangulatfény (a kapcsoló esti háttérfénye): vékony gyűrű az ikon köre körül – ég: narancs, nem ég: halványszürke; hosszan nyomva kapcsol
      const md = this.moodLight(l.e), ms = md && st(md)?.state;
      const mood = md && ms !== "unavailable"
        ? ` data-mood="${md}" title="Hosszan nyomva: esti fény ${ms === "on" ? "ki" : "be"}"` : "";
      // szabályozható lámpánál a „Be” helyett a fényerő (%), a csempe alján fényerőcsíkkal (a szélessége: --v); ha az esti fény ég, az
      // állapotsorban is (a gyűrű színével): lámpa ki → „Esti fény”, lámpa be → „Be · Esti fény”
      const br = on && typeof s.attributes.brightness === "number" ? Math.max(1, Math.round(s.attributes.brightness / 2.55)) : null;
      // ha a mód ismert, az „Esti fény” helyén a mód neve (lámpa ki → „Buli”, lámpa be → „Be · Buli”); a borostyán szín jelzi, hogy az esti
      // fényé – a keskeny csempén az „Esti fény · Buli” nem fért ki
      const fx = mood && moodEffect(st(md)), fxt = fx ? escapeHtml(moodEffectLabel(fx)) : "";
      const amb = mood && ms === "on" ? `<span class="amb-t">${fxt || "Esti fény"}</span>` : "", base = on ? (br != null ? `${br}%` : "Be") : "Ki";
      // a mód választója: kis kör a csempe végén (csak ha a kapcsoló esti fényének vannak módjai)
      const pick = mood && moodHasEffects(st(md))
        ? `<button class="mdsel${ms === "on" ? " on" : ""}" data-mdsel="${md}" aria-label="Esti fény módja" title="Esti fény módja"><ha-icon icon="mdi:creation-outline"></ha-icon></button>` : "";
      return this._host.tileHtml(`l${un ? " un" : on ? " on" : ""}${mood ? " md" : ""}`, on ? "mdi:lightbulb-on" : "mdi:lightbulb-outline", name,
        un ? "Nem elérhető" : amb ? (on ? `${base} · ${amb}` : amb) : base, (un ? "" : `data-tog="${l.e}"`) + mood, mood ? (ms === "on" ? "amb" : "amb-off") : "",
        (br != null ? `<span class="lvl"><i style="--v:${(br / 100).toFixed(2)}"></i></span>` : "") + pick);
    }).join("");
  }
}
